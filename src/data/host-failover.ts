import { HostFailoverLogic } from '../logic/host-failover-logic';
import type { HttpHead, HttpRequest, HttpSink, HttpTransfer } from '../platform/http';
import type { KeyValueStore } from '../platform/storage';
import { openPrefs } from './prefs';

/**
 * Backup servers at run time, Android `HostFailover` (1.4.8 `f4a0360`): remembers per group
 * the server that answered last (only until the app restarts; then the main server is tried
 * first again), and each server's state (reachable / not reachable since …), saved in `ipvio`
 * `xt_host_health` so the UI can show dead addresses after a restart.
 *
 * Hooks in at two places: [withFailover] around the provider HTTP layer (playlist, API, TV
 * guide, catch-up) and the player (`src/player/player.ts`, one server per stream load).
 */

/** State of a server: [ok] = answered last time; [at] = since when this state holds. */
export interface Health {
  ok: boolean;
  at: number;
}

const HEALTH_KEY = 'xt_host_health';
/** Answers that make the next server worth a try: login refused or address not found. */
const FAILOVER_CODES = [401, 403, 404];
const USED_BACKUP = 'Backup server used because the first one did not answer';

let groups: readonly (readonly string[])[] = [];
let active = new Map<string, number>();
let healths = new Map<string, Health>();
let store: KeyValueStore | null = null;
const listeners = new Set<() => void>();

/** Loads the saved server state and saves future changes. Call once at start. */
export function initHostFailover(s: KeyValueStore): void {
  store = s;
  active = new Map();
  healths = new Map();
  try {
    const o = JSON.parse(openPrefs(s, 'ipvio', 0).getString(HEALTH_KEY) ?? '{}') as Record<
      string,
      [number, number]
    >;
    for (const [k, a] of Object.entries(o)) healths.set(k, { ok: a[0] === 1, at: a[1] });
  } catch {
    /* broken saved state: start without, like Android's runCatching */
  }
  listeners.forEach((f) => f());
}

/**
 * Replaces the groups: one entry per Xtream playlist, including playlists without backups, so
 * their requests are never sent to servers entered for another playlist (`pickGroup`).
 */
export function setGroups(g: readonly (readonly string[])[]): void {
  groups = g.filter((x) => x.length > 0);
}

const groupOf = (url: string) => HostFailoverLogic.pickGroup(url, groups);

/** URLs to try for [url], the last working server of its group first. */
export function candidates(url: string): string[] {
  const g = groupOf(url);
  if (g === null) return [url];
  return HostFailoverLogic.candidates(url, g, active.get(g[0]!.toLowerCase()) ?? 0);
}

export function markWorking(url: string): void {
  const g = groupOf(url);
  if (g === null) return;
  const i = HostFailoverLogic.baseIndex(url, g);
  if (i >= 0) active.set(g[0]!.toLowerCase(), i);
  setHealth(url, true);
}

export function markFailed(url: string): void {
  setHealth(url, false);
}

/** State of a server address; null while the app has never used it. */
export function health(base: string): Health | null {
  return healths.get(base.replace(/\/+$/, '').toLowerCase()) ?? null;
}

/** Called on every change of a server's state (Android `healthVersion`); returns the unsubscribe. */
export function onHealth(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

function setHealth(url: string, ok: boolean): void {
  const g = groupOf(url);
  if (g === null) return;
  const i = HostFailoverLogic.baseIndex(url, g);
  if (i < 0) return;
  const k = g[i]!.toLowerCase();
  // Only a change counts: during an outage the first failure time stays ("not reachable since …")
  if (healths.get(k)?.ok === ok) return;
  healths.set(k, { ok, at: Date.now() });
  listeners.forEach((f) => f());
  if (!store) return;
  const o: Record<string, [number, number]> = {};
  healths.forEach((h, key) => (o[key] = [h.ok ? 1 : 0, h.at]));
  openPrefs(store, 'ipvio', 0).edit().putString(HEALTH_KEY, JSON.stringify(o)).apply();
}

/** The server refused (5xx, 401, 403, 404) and another one is left: the answer is not passed on. */
class Refused extends Error {}

type Stream = (req: HttpRequest, sink: HttpSink) => HttpTransfer;

/**
 * Android `HostFailover.Interceptor` around [inner] (the TLS fallback, as on Android): on a
 * connection error, 5xx, 401, 403 or 404 before the answer's body, the next server of the
 * group is tried. If none works, the last refusal is passed on, else the last error.
 */
export function withFailover(
  inner: Stream,
  report: (message: string) => void = (m) => console.warn(m),
): Stream {
  return (req, sink) => {
    const urls = candidates(req.url);
    if (urls.length < 2) return inner(req, sink);
    let cancelled = false;
    let current: HttpTransfer | null = null;

    const run = async (): Promise<HttpHead> => {
      let last: unknown = new Error('No server reachable');
      let refusal: HttpHead | null = null;
      for (let i = 0; i < urls.length; i++) {
        const u = urls[i]!;
        const isLast = i === urls.length - 1;
        let passed = false;
        current = inner(
          { ...req, url: u },
          {
            ...sink,
            onHead: (h) => {
              if (h.status >= 500 || FAILOVER_CODES.includes(h.status)) {
                markFailed(u);
                if (!isLast) {
                  refusal = h;
                  throw new Refused();
                }
              } else {
                markWorking(u);
                if (i > 0) report(USED_BACKUP);
              }
              passed = true;
              sink.onHead?.(h);
            },
          },
        );
        try {
          return await current.done;
        } catch (e) {
          if (passed || cancelled) throw e;
          if (!(e instanceof Refused)) {
            markFailed(u);
            last = e;
          }
        }
      }
      if (refusal === null) throw last;
      // shortcut: the refusal's body is gone (the request was stopped at its head); only the store reads it, by status.
      const h: HttpHead = refusal;
      sink.onHead?.(h);
      return h;
    };

    return {
      done: run(),
      cancel: () => {
        cancelled = true;
        current?.cancel();
      },
    };
  };
}
