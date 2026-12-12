/**
 * The player behind a player screen: picks the engine for a stream
 * (`select.ts`), keeps at most one engine and one `<video>` alive, and applies
 * Android's error and reconnect rules (`PlayerScreen.kt`, ported in
 * `src/logic/retry-logic.ts`): retry after a fatal error, the buffering
 * watchdog, reconnecting a live stream the server ended, and reloading when the
 * network comes back. A reconnect is a fresh engine on a fresh `<video>`
 * (Android `prepare()`), at the old position for VOD and catch-up, at the live
 * edge for live.
 *
 * Backup servers (Android `HostFailover.DataSourceWrapper`): a stream opens on the last working
 * server of its Xtream group; a server that does not answer or reports 5xx moves the stream to the
 * next one at once, without a retry message. The engines fetch segments themselves, so the switch
 * is per stream load, not per request (docs/PARITY.md).
 *
 * Not here: messages (T-014, T-041), audio-track fallback on a decoder error
 * (T-043), switching to another variant, dead links and stutter (T-046).
 */
import { PlaybackErrorCodes } from '../logic/player-logic';
import { RetryLogic, type RetryReason, type WatchState, type Watchdog } from '../logic/retry-logic';
import { onOnline } from '../platform/network';
import type {
  EngineError,
  EngineEvent,
  EngineFactory,
  EngineKind,
  LoadRequest,
  PlayerEngine,
} from './engine';
import { loadEngine } from './engines';
import { engineFor } from './select';

export type PlayerState = 'loading' | 'buffering' | 'ready' | 'ended' | 'failed';

export type { RetryReason };

export interface PlayerCallbacks {
  onState?(s: PlayerState): void;
  /** A reconnect starts: attempt `n` of `max` (null = no limit shown; "online" passes 0). */
  onRetry?(reason: RetryReason, n: number, max: number | null): void;
  /** Gave up: the caller switches to another variant or shows `playbackErrorText`. */
  onFail?(e: EngineError): void;
}

/** Backup servers of a stream: `src/data/host-failover.ts` with the TLS fallback's `playUrl`. */
export interface StreamHosts {
  /** Addresses to try, the last working server first. */
  candidates(url: string): string[];
  markWorking(url: string): void;
  markFailed(url: string): void;
  /** The address the engine opens for a candidate. */
  open(url: string): string;
}

export interface PlayerDeps {
  loadEngine(kind: EngineKind): Promise<EngineFactory>;
  onOnline(cb: () => void): () => void;
  /** Default: no backup servers, the address as it is. */
  hosts?: StreamHosts;
}

const NO_HOSTS: StreamHosts = {
  candidates: (u) => [u],
  markWorking: () => {},
  markFailed: () => {},
  open: (u) => u,
};

/**
 * Android `serverDown`: no answer, or a server error (5xx). A 4xx means the server is alive.
 * The TV's own `<video>` gives no status and reports an unreachable server as "not supported"
 * (MediaError 4, 55UR80), so every native error counts (maintainer decision 2026-12-12).
 */
const serverDown = (e: EngineError, kind: EngineKind): boolean =>
  kind === 'native' ||
  e.status >= 500 ||
  (e.status === 0 &&
    (e.code === PlaybackErrorCodes.IO_NETWORK_CONNECTION_FAILED ||
      e.code === PlaybackErrorCodes.IO_NETWORK_CONNECTION_TIMEOUT));

export interface Player {
  /** Plays `url`; `startSec` = resume position (0 = start or live edge). */
  load(url: string, live: boolean, startSec?: number): Promise<void>;
  /** The engine playing now, for controls and tracks. Changes on every reconnect. */
  current(): PlayerEngine | null;
  release(): void;
}

export function createPlayer(
  stage: HTMLElement,
  cb: PlayerCallbacks = {},
  deps: PlayerDeps = { loadEngine, onOnline },
): Player {
  let gen = 0;
  let engine: PlayerEngine | null = null;
  let factory: EngineFactory | null = null;
  let req: LoadRequest | null = null;
  let last: 'buffering' | 'ready' | 'other' = 'other';
  let errored = false;
  let retries = 0;
  let liveEnds = 0;
  let watchdog: Watchdog = RetryLogic.WATCHDOG_IDLE;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  const hosts = deps.hosts ?? NO_HOSTS;
  /** The stream's address as loaded, and the servers to try for it. */
  let origin = '';
  let servers: string[] = [];
  let at = 0;

  const drop = (): void => {
    clearTimeout(retryTimer);
    engine?.release();
    engine = null;
  };

  const start = (): void => {
    if (!factory || !req) return;
    drop();
    errored = false;
    last = 'other';
    cb.onState?.('loading');
    const mine = factory(stage, req, (e) => {
      if (engine === mine) onEvent(e);
    });
    engine = mine;
  };

  /** Fresh engine for the same stream: old position for VOD and catch-up, live edge for live. */
  const reconnect = (): void => {
    if (!req) return;
    // Position is 0 until metadata loads: keep the resume position then.
    const pos = engine?.position() ?? 0;
    req = { ...req, startSec: req.live ? 0 : pos > 0 ? pos : req.startSec };
    start();
  };

  /** Plays on server [i] of [servers] from the next (re)connect on. */
  const useServer = (i: number): void => {
    at = i;
    if (req) req = { ...req, url: hosts.open(servers[i]!) };
  };

  const later = (ms: number): void => {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(reconnect, ms);
  };

  const onEvent = (e: EngineEvent): void => {
    const live = req!.live;
    switch (e.type) {
      case 'buffering':
        errored = false;
        last = 'buffering';
        cb.onState?.('buffering');
        return;
      case 'ready':
        errored = false;
        last = 'ready';
        retries = 0;
        hosts.markWorking(servers[at]!);
        cb.onState?.('ready');
        return;
      case 'ended':
        last = 'other';
        if (RetryLogic.reconnectOnEnd(live, liveEnds)) {
          liveEnds++;
          cb.onRetry?.('ended', liveEnds, null);
          later(RetryLogic.LIVE_END_DELAY_MS);
        } else cb.onState?.('ended');
        return;
      case 'error': {
        errored = true;
        last = 'other';
        if (serverDown(e.error, engineFor(origin))) {
          hosts.markFailed(servers[at]!);
          if (at < servers.length - 1) {
            useServer(at + 1);
            reconnect();
            return;
          }
        }
        const delay = RetryLogic.errorRetryDelayMs(live, retries, e.error.status, e.error.code);
        if (delay === null) {
          cb.onState?.('failed');
          cb.onFail?.(e.error);
          return;
        }
        retries++;
        cb.onRetry?.('error', retries, RetryLogic.shownMax(live));
        // Every retry tries the servers again, the last working one first.
        servers = hosts.candidates(origin);
        useServer(0);
        later(delay);
      }
    }
  };

  const tick = setInterval(() => {
    if (!engine || !req) return;
    const state: WatchState = errored
      ? 'other'
      : last === 'buffering' && !engine.paused()
        ? 'buffering'
        : last === 'ready'
          ? 'ready'
          : 'other';
    const r = RetryLogic.watchdogTick(watchdog, Date.now(), state, req.live);
    watchdog = r.next;
    if (r.reconnect) {
      cb.onRetry?.('stuck', watchdog.tries, req.live ? null : RetryLogic.WATCHDOG_VOD_TRIES);
      reconnect();
    }
  }, RetryLogic.WATCHDOG_TICK_MS);

  // Network back (Wi-Fi drop, router restart): a stream hanging in an error reloads at once.
  const offOnline = deps.onOnline(() => {
    if (!errored || !req) return;
    retries = 0;
    cb.onRetry?.('online', 0, null);
    reconnect();
  });

  return {
    async load(url, live, startSec = 0) {
      const mine = ++gen;
      drop();
      req = null;
      retries = 0;
      liveEnds = 0;
      let f: EngineFactory;
      try {
        f = await deps.loadEngine(engineFor(url));
      } catch (err) {
        if (mine !== gen) return;
        cb.onState?.('failed');
        cb.onFail?.({
          code: 0,
          status: 0,
          message: err instanceof Error ? err.message : String(err),
        });
        return;
      }
      if (mine !== gen) return; // overtaken by a newer load or release: never take a decoder
      factory = f;
      origin = url;
      servers = hosts.candidates(url);
      at = 0;
      req = { url: hosts.open(servers[0]!), live, startSec };
      start();
    },
    current: () => engine,
    release() {
      gen++;
      drop();
      req = null;
      clearInterval(tick);
      offOnline();
    },
  };
}
