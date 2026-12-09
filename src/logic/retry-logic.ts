/**
 * The player's retry rules, taken from Android `PlayerScreen.kt` (1.4.8
 * `f4a0360`): retry after a fatal error, the buffering watchdog, and
 * reconnecting a live stream the server ended. The retries inside an engine
 * (Android `IptvLoadErrorPolicy`) use `IptvRetryRules` and the `LOADER_*`
 * values. "live" here is Android's `cur.live && cur.archive == null`: a live
 * channel, not catch-up (catch-up plays with `live = false`).
 */
import { PlaybackErrorCodes as C, isPermanentHttp } from './player-logic';

/** Why the player reconnects: fatal error, stuck buffering, live stream ended, network back. */
export type RetryReason = 'error' | 'stuck' | 'ended' | 'online';

/** What the watchdog sees on a tick. 'buffering' only counts while meant to play and not in error. */
export type WatchState = 'buffering' | 'ready' | 'other';

/** Watchdog memory: when the current buffering began (0 = not buffering), reconnects so far. */
export interface Watchdog {
  since: number;
  tries: number;
}

// The four decoder codes Android's onPlayerError checks.
const DECODER: number[] = [
  C.DECODER_INIT_FAILED,
  C.DECODING_FAILED,
  C.DECODING_FORMAT_UNSUPPORTED,
  C.DECODING_FORMAT_EXCEEDS_CAPABILITIES,
];
/** Retries after a fatal error for VOD and catch-up (live: 50). */
const VOD_RETRIES = 3;

export const RetryLogic = {
  /** Loader retries inside an engine: attempts and the pause cap (Android: Media3 default, at most 5 s). */
  LOADER_MAX_DELAY_MS: 5000,
  /** Android `setConnectTimeoutMs(10_000)`. */
  CONNECT_TIMEOUT_MS: 10_000,

  isDecoderError: (code: number): boolean => DECODER.includes(code),

  /**
   * After a fatal error with `retries` retries so far: the pause before the
   * next one, or null to give up (then the caller switches to another variant
   * or shows the error). Live 50 times, otherwise 3; never for a permanent HTTP
   * answer or a decoder error.
   */
  errorRetryDelayMs(live: boolean, retries: number, status: number, code: number): number | null {
    if (
      retries >= (live ? 50 : VOD_RETRIES) ||
      isPermanentHttp(status) ||
      RetryLogic.isDecoderError(code)
    )
      return null;
    return Math.min(1500 * (retries + 1), 15_000);
  },

  /** Retry counter shown to the viewer: "(n/3)" for VOD and catch-up, "(n)" for live. */
  shownMax: (live: boolean): number | null => (live ? null : VOD_RETRIES),
  /** Watchdog reconnects for VOD and catch-up (live: no limit). */
  WATCHDOG_VOD_TRIES: 2,

  WATCHDOG_TICK_MS: 5000,
  WATCHDOG_IDLE: { since: 0, tries: 0 } as Watchdog,

  /**
   * One 5 s tick: buffering for more than 15 s (live) or 30 s reconnects,
   * without limit for live, twice otherwise. Ready resets the tries.
   */
  watchdogTick(
    w: Watchdog,
    now: number,
    state: WatchState,
    live: boolean,
  ): { next: Watchdog; reconnect: boolean } {
    if (state !== 'buffering')
      return { next: { since: 0, tries: state === 'ready' ? 0 : w.tries }, reconnect: false };
    if (w.since === 0) return { next: { ...w, since: now }, reconnect: false };
    if (
      now - w.since > (live ? 15_000 : 30_000) &&
      (live || w.tries < RetryLogic.WATCHDOG_VOD_TRIES)
    )
      return { next: { since: now, tries: w.tries + 1 }, reconnect: true };
    return { next: w, reconnect: false };
  },

  LIVE_END_DELAY_MS: 800,

  /** The server ended a live stream (common with IPTV): reconnect, but not endlessly. */
  reconnectOnEnd: (live: boolean, ends: number): boolean => live && ends < 30,

  /** The message for reconnect `n` of `max` (null = no limit shown), as a German key for `tr`. */
  message(reason: RetryReason, n: number, max: number | null): string {
    const count = max ? `${n}/${max}` : `${n}`;
    if (reason === 'error') return `Verbindung unterbrochen – neuer Versuch (${count})`;
    if (reason === 'stuck') return `Verbindung hängt – neuer Versuch (${count})`;
    if (reason === 'ended') return 'Stream beendet – verbinde neu …';
    return 'Verbindung wieder da – lade neu …';
  },
};
