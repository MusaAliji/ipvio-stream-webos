import { hasLuna, serviceCall, serviceSubscribe } from './luna';

/**
 * The app's one HTTP layer (ADR 0003, Android `Net.kt`): `fetch` first, the JS service
 * (`service/http.js`) when a request needs a header the browser drops (User-Agent,
 * Referer, Cookie) or when `fetch` fails, which is how a CORS block shows. Bodies are
 * streamed in chunks, never held whole.
 */

export interface HttpRequest {
  url: string;
  /** Default GET. */
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  /** No answer and no body bytes for this long fails the request. Default 15 s (Android `Net.base` read timeout). */
  timeoutMs?: number;
  // shortcut: no separate connect timeout, so a host that drops packets fails only after this; T-086 (#111) adds one.
}

export interface HttpHead {
  status: number;
  /** Lower-case names. Several values of one header (Set-Cookie from the service) are joined by newlines. */
  headers: Record<string, string>;
  /** Final address after redirects. */
  url: string;
  via: 'browser' | 'service';
}

export interface HttpSink {
  /** Called before the body; throwing here cancels the request with that error. */
  onHead?(head: HttpHead): void;
  /** Throwing here cancels the request with that error. */
  onChunk(bytes: Uint8Array): void;
  /** Bytes so far and the total, -1 if unknown (no Content-Length, or a gzip body). */
  onProgress?(read: number, total: number): void;
}

export interface HttpTransfer {
  /** Resolves with the head once the whole body went to the sink. */
  done: Promise<HttpHead>;
  /** Stops the transfer; `done` rejects with an `AbortError`. */
  cancel(): void;
}

const DEFAULT_TIMEOUT_MS = 15_000;
// Headers a browser drops silently; a request that sets one goes to the service.
const SERVICE_HEADERS = ['user-agent', 'referer', 'cookie'];

const toError = (e: unknown) => (e instanceof Error ? e : new Error(String(e)));

function needsService(headers: Record<string, string> = {}): boolean {
  return Object.keys(headers).some((k) => SERVICE_HEADERS.includes(k.toLowerCase()));
}

/** The shared end of both paths: one head, chunks, then the end or an error. */
class Transfer {
  done: Promise<HttpHead>;
  private resolve!: (h: HttpHead) => void;
  private reject!: (e: Error) => void;
  private head: HttpHead | null = null;
  private read = 0;
  private total = -1;
  private timer: ReturnType<typeof setTimeout> | undefined;
  settled = false;
  /** Releases what the current path holds (reader, subscription). */
  stop: () => void = () => {};

  constructor(
    private readonly sink: HttpSink,
    private readonly timeoutMs: number,
  ) {
    this.done = new Promise((res, rej) => {
      this.resolve = res;
      this.reject = rej;
    });
    this.arm();
  }

  /** Restarts the idle timer. */
  arm(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.fail(new Error('Timed out')), this.timeoutMs);
  }

  onHead(head: HttpHead): void {
    if (this.settled) return;
    this.arm();
    this.head = head;
    const len = Number(head.headers['content-length']);
    this.total = head.headers['content-encoding'] || !(len >= 0) ? -1 : len;
    try {
      this.sink.onHead?.(head);
    } catch (e) {
      this.fail(toError(e));
    }
  }

  onChunk(bytes: Uint8Array): void {
    if (this.settled) return;
    this.arm();
    this.read += bytes.length;
    try {
      this.sink.onChunk(bytes);
      this.sink.onProgress?.(this.read, this.total);
    } catch (e) {
      this.fail(toError(e));
    }
  }

  end(): void {
    if (this.settled) return;
    this.settled = true;
    clearTimeout(this.timer);
    this.stop();
    this.resolve(this.head!);
  }

  fail(e: Error): void {
    if (this.settled) return;
    this.settled = true;
    clearTimeout(this.timer);
    this.stop();
    this.reject(e);
  }
}

function browserHeaders(h: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  h.forEach((v, k) => (out[k] = v));
  return out;
}

/** Fetch path. Calls [fallback] instead when fetch fails before any answer. */
function viaBrowser(req: HttpRequest, t: Transfer, fallback: (e: Error) => void): void {
  // Chromium 53 has no AbortController: there a cancel before the answer waits for it, then drops the body.
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  t.stop = () => {
    ac?.abort();
    void reader?.cancel().catch(() => {});
  };
  fetch(req.url, {
    method: req.method ?? 'GET',
    headers: req.headers,
    body: req.body,
    credentials: 'omit',
    cache: 'no-store',
    signal: ac?.signal,
  }).then(
    async (res) => {
      t.onHead({
        status: res.status,
        headers: browserHeaders(res.headers),
        url: res.url || req.url,
        via: 'browser',
      });
      // Cancelled, timed out or refused by onHead: free the connection (Chromium 53 cannot abort).
      if (t.settled) return void res.body?.cancel().catch(() => {});
      if (!res.body) return t.end();
      reader = res.body.getReader();
      try {
        for (;;) {
          const r = await reader.read();
          if (t.settled) return;
          if (r.done) return t.end();
          t.onChunk(r.value);
        }
      } catch (e) {
        t.fail(toError(e));
      }
    },
    (e: Error) => {
      if (!t.settled) fallback(e);
    },
  );
}

function fromBase64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Service path: a subscription delivers the head, base64 chunks (each acknowledged) and the end. */
function viaService(req: HttpRequest, t: Transfer): void {
  let id: unknown;
  const params = {
    url: req.url,
    method: req.method,
    headers: req.headers,
    body: req.body,
    timeoutMs: req.timeoutMs,
  };
  t.stop = serviceSubscribe(
    'http',
    params,
    (res) => {
      if (typeof res.status === 'number') {
        id = res.id;
        t.onHead({
          status: res.status,
          headers: res.headers as Record<string, string>,
          url: String(res.url),
          via: 'service',
        });
      } else if (typeof res.data === 'string') {
        t.onChunk(fromBase64(res.data));
        // Acknowledged after the sink ran, so a busy app holds the service back.
        if (!t.settled) void serviceCall('httpAck', { id }).catch(() => {});
      } else if (res.end) t.end();
    },
    (e) => t.fail(e),
  );
}

/** Streams the body of [req] into [sink]. */
export function httpStream(req: HttpRequest, sink: HttpSink): HttpTransfer {
  const t = new Transfer(sink, req.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  // Off the TV (desktop development) there is no service: such headers are dropped by fetch.
  if (needsService(req.headers) && hasLuna()) viaService(req, t);
  else
    // shortcut: a CORS-blocked POST already reached the server, so the service sends it again; fine for the planned callers (OAuth polling, logins), limit the fallback if a POST ever changes data.
    viaBrowser(req, t, (e) => {
      if (!hasLuna()) return t.fail(e);
      t.arm();
      viaService(req, t);
    });
  return {
    done: t.done,
    cancel: () => {
      const e = new Error('Cancelled');
      e.name = 'AbortError';
      t.fail(e);
    },
  };
}

function charsetOf(contentType = ''): string {
  return /charset="?([^";]+)/i.exec(contentType)?.[1]?.trim() ?? 'utf-8';
}

function decode(bytes: Uint8Array, charset: string): string {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes); // unknown label: UTF-8, like Android `charsetOf`
  }
}

/** The whole body as text, in the charset of its Content-Type (UTF-8 by default). For small answers (APIs), not playlists. */
export async function httpText(req: HttpRequest): Promise<HttpHead & { text: string }> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const head = await httpStream(req, {
    onChunk: (b) => {
      parts.push(b);
      size += b.length;
    },
  }).done;
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return { ...head, text: decode(all, charsetOf(head.headers['content-type'])) };
}
