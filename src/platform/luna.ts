/**
 * Luna bus calls from the web app. webOS injects `PalmServiceBridge` into web
 * apps; LG's webOSTV.js `webOS.service.request` is a thin wrapper over it.
 */

interface Bridge {
  onservicecallback: ((msg: string) => void) | null;
  call(uri: string, params: string): void;
  cancel(): void;
}

export type LunaResponse = Record<string, unknown>;

/** Service id of the JS service in the same `.ipk` (never changed, CLAUDE.md section 5). */
const SERVICE = 'com.ipvio.stream.webos.service';

// Held until the answer arrives, so a bridge is not collected with its call in flight.
const pending = new Set<Bridge>();

/** A call the bus does not answer in this time fails (a cold service start takes 1–1.6 s on the 55UR80). */
const CALL_TIMEOUT_MS = 30_000;

function bridgeCtor(): (new () => Bridge) | undefined {
  return (globalThis as { PalmServiceBridge?: new () => Bridge }).PalmServiceBridge;
}

/** Whether the Luna bus exists: true on the TV, false in a desktop browser. */
export function hasLuna(): boolean {
  return bridgeCtor() !== undefined;
}

/** Parses one answer; an error answer or bad JSON becomes an Error. */
function parse(uri: string, msg: string): LunaResponse | Error {
  let res: LunaResponse;
  try {
    res = JSON.parse(msg) as LunaResponse;
  } catch {
    return new Error(`Bad Luna answer from ${uri}`);
  }
  return res.returnValue === false
    ? new Error(String(res.errorText ?? `Luna error ${String(res.errorCode)} from ${uri}`))
    : res;
}

/** One call (no subscription). Rejects off the TV, on `returnValue: false` with `errorText`, and after 30 s. */
export function lunaCall(uri: string, params: object = {}): Promise<LunaResponse> {
  const Ctor = bridgeCtor();
  if (!Ctor) return Promise.reject(new Error('Luna bus not available'));
  return new Promise((resolve, reject) => {
    const bridge = new Ctor();
    pending.add(bridge);
    const timer = setTimeout(() => {
      pending.delete(bridge);
      bridge.cancel();
      reject(new Error(`No answer from ${uri}`));
    }, CALL_TIMEOUT_MS);
    bridge.onservicecallback = (msg) => {
      clearTimeout(timer);
      pending.delete(bridge);
      const res = parse(uri, msg);
      if (res instanceof Error) reject(res);
      else resolve(res);
    };
    bridge.call(uri, JSON.stringify(params));
  });
}

/**
 * A subscription: [onAnswer] gets every answer until the returned cancel function is
 * called. An error answer goes to [onError] once and ends the subscription. Off the TV
 * [onError] gets "Luna bus not available" at once.
 */
export function lunaSubscribe(
  uri: string,
  params: object,
  onAnswer: (res: LunaResponse) => void,
  onError: (e: Error) => void,
): () => void {
  const Ctor = bridgeCtor();
  if (!Ctor) {
    onError(new Error('Luna bus not available'));
    return () => {};
  }
  const bridge = new Ctor();
  pending.add(bridge);
  const cancel = () => {
    if (!pending.delete(bridge)) return;
    bridge.onservicecallback = null;
    bridge.cancel();
  };
  bridge.onservicecallback = (msg) => {
    const res = parse(uri, msg);
    if (res instanceof Error) {
      cancel();
      onError(res);
    } else onAnswer(res);
  };
  bridge.call(uri, JSON.stringify({ ...params, subscribe: true }));
  return cancel;
}

/** Calls [method] of the app's own JS service; webOS starts the service on demand. */
export function serviceCall(method: string, params: object = {}): Promise<LunaResponse> {
  return lunaCall(`luna://${SERVICE}/${method}`, params);
}

/** A subscription to [method] of the app's own JS service (see [lunaSubscribe]). */
export function serviceSubscribe(
  method: string,
  params: object,
  onAnswer: (res: LunaResponse) => void,
  onError: (e: Error) => void,
): () => void {
  return lunaSubscribe(`luna://${SERVICE}/${method}`, params, onAnswer, onError);
}
