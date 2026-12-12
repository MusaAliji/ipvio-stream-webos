import { TlsFallbackLogic } from '../logic/tls-fallback-logic';
import { httpStream, type HttpRequest, type HttpSink, type HttpTransfer } from '../platform/http';
import type { KeyValueStore } from '../platform/storage';
import { openPrefs } from './prefs';

/**
 * Android `TlsFallback.kt` (issue 69): a provider whose certificate does not match its
 * address is offered "Connect without encryption" once per host; only after the user
 * agrees is the host remembered (`ipvio_tls` `agreed`, not per profile, not backed up)
 * and the same address used over http. Every other error is refused as before.
 *
 * The mismatch is recognised by the error text Node gives the JS service: on the TV a
 * failed `fetch` always ends in the service (T-017). Off the TV nothing is ever asked.
 */

const FILE = 'ipvio_tls';
const KEY = 'agreed';

let store: KeyValueStore | null = null;
let agreed: ReadonlySet<string> = new Set();
let pending: string | null = null;
let listener: ((host: string | null) => void) | null = null;

/** Loads the hosts the user agreed to. Call once at start; without it nothing is remembered. */
export function initTls(s: KeyValueStore): void {
  store = s;
  pending = null;
  agreed = openPrefs(s, FILE, 0).getStringSet(KEY, new Set());
}

function setPending(host: string | null): void {
  pending = host;
  listener?.(host);
}

/**
 * The consent dialog follows the host waiting for an answer (null = none), starting with
 * one already waiting (Android reads Compose state). One listener, like the toast host.
 */
export function onPendingAsk(fn: ((host: string | null) => void) | null): void {
  listener = fn;
  if (fn && pending !== null) fn(pending);
}

/** The user chose "Connect without encryption" for the pending host. */
export function agreePending(): void {
  const host = pending;
  if (host === null) return;
  agreed = new Set([...agreed, host]);
  setPending(null);
  if (store) openPrefs(store, FILE, 0).edit().putStringSet(KEY, agreed).apply();
}

/** The user cancelled. The host is asked again on the next attempt. */
export function dismissPending(): void {
  setPending(null);
}

// Node 16+ "does not match", Node 0.12 (webOS 4) "doesn't match".
const MISMATCH = /Hostname\/IP do(?:es not|esn't) match certificate's altnames/;

/** Is the error "certificate does not match the host name"? */
export function isHostMismatch(e: unknown): boolean {
  return e instanceof Error && MISMATCH.test(e.message);
}

/**
 * The address the player opens: http for an agreed host, else [url] (Android
 * `TapAwareDataSource`). shortcut: only the stream's own address; the engines load through
 * the browser, so a mismatch during playback is never seen and absolute https segment
 * addresses stay https (docs/PARITY.md).
 */
export function playUrl(url: string): string {
  return TlsFallbackLogic.preferred(url, agreed) ?? url;
}

/** The http address for a failed request if the user agreed for its host; otherwise null, and the host is queued for the dialog. */
function fallbackFor(url: string, e: unknown): string | null {
  if (!isHostMismatch(e)) return null;
  const decision = TlsFallbackLogic.decide(url, true, agreed);
  if (decision === 'USE_HTTP') return TlsFallbackLogic.downgrade(url);
  if (decision === 'ASK_CONSENT') setPending(TlsFallbackLogic.httpsHost(url));
  return null;
}

/**
 * [httpStream] for requests to the provider (playlist, Xtream/Stalker login, live buffer),
 * Android's `TlsFallback.interceptor()`: an agreed host goes straight to http; a mismatch
 * before the answer head is retried over http if agreed, else asked about.
 */
export function providerStream(req: HttpRequest, sink: HttpSink): HttpTransfer {
  const preferred = TlsFallbackLogic.preferred(req.url, agreed);
  if (preferred !== null) return httpStream({ ...req, url: preferred }, sink);
  let answered = false;
  let cancelled = false;
  let current = httpStream(req, {
    ...sink,
    onHead: (h) => {
      answered = true;
      sink.onHead?.(h);
    },
  });
  const done = current.done.catch((e: unknown) => {
    const httpUrl = answered || cancelled ? null : fallbackFor(req.url, e);
    if (httpUrl === null) throw e;
    console.warn(
      'Certificate does not match the address: connecting without encryption (you agreed)',
    );
    current = httpStream({ ...req, url: httpUrl }, sink);
    return current.done;
  });
  return {
    done,
    cancel: () => {
      cancelled = true;
      current.cancel();
    },
  };
}
