/**
 * Luna bus calls from the web app. webOS injects `PalmServiceBridge` into web
 * apps; LG's webOSTV.js `webOS.service.request` is a thin wrapper over it.
 */

interface Bridge {
  onservicecallback: ((msg: string) => void) | null;
  call(uri: string, params: string): void;
}

export type LunaResponse = Record<string, unknown>;

/** Service id of the JS service in the same `.ipk` (never changed, CLAUDE.md section 5). */
const SERVICE = 'com.ipvio.stream.webos.service';

// Held until the answer arrives, so a bridge is not collected with its call in flight.
const pending = new Set<Bridge>();

/** One call (no subscription). Rejects off the TV and when the answer has `returnValue: false`. */
// shortcut: no timeout, a call the bus never answers stays pending; add one when fallback requests build on this (T-017).
export function lunaCall(uri: string, params: object = {}): Promise<LunaResponse> {
  const Ctor = (globalThis as { PalmServiceBridge?: new () => Bridge }).PalmServiceBridge;
  if (!Ctor) return Promise.reject(new Error('Luna bus not available'));
  return new Promise((resolve, reject) => {
    const bridge = new Ctor();
    pending.add(bridge);
    bridge.onservicecallback = (msg) => {
      pending.delete(bridge);
      let res: LunaResponse;
      try {
        res = JSON.parse(msg) as LunaResponse;
      } catch {
        reject(new Error(`Bad Luna answer from ${uri}`));
        return;
      }
      if (res.returnValue === false) {
        reject(
          new Error(String(res.errorText ?? `Luna error ${String(res.errorCode)} from ${uri}`)),
        );
      } else resolve(res);
    };
    bridge.call(uri, JSON.stringify(params));
  });
}

/** Calls [method] of the app's own JS service; webOS starts the service on demand. */
export function serviceCall(method: string, params: object = {}): Promise<LunaResponse> {
  return lunaCall(`luna://${SERVICE}/${method}`, params);
}
