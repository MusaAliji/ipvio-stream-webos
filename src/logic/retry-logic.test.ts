import { describe, expect, it } from 'vitest';
import { PlaybackErrorCodes } from './player-logic';
import { RetryLogic, type WatchState, type Watchdog } from './retry-logic';

// Expected values from Android `PlayerScreen.kt` (1.4.8 `f4a0360`):
// onPlayerError, the 5 s watchdog tick and STATE_ENDED. "live" = live and not catch-up.

describe('errorRetryDelayMs', () => {
  it('VOD: three retries, 1.5 s more each time', () => {
    expect([0, 1, 2, 3].map((n) => RetryLogic.errorRetryDelayMs(false, n, 0, 0))).toEqual([
      1500,
      3000,
      4500,
      null,
    ]);
  });

  it('live: 50 retries, pause capped at 15 s', () => {
    expect(RetryLogic.errorRetryDelayMs(true, 0, 0, 0)).toBe(1500);
    expect(RetryLogic.errorRetryDelayMs(true, 9, 0, 0)).toBe(15_000);
    expect(RetryLogic.errorRetryDelayMs(true, 49, 503, 0)).toBe(15_000);
    expect(RetryLogic.errorRetryDelayMs(true, 50, 0, 0)).toBeNull();
  });

  it('no retry for a permanent HTTP answer or a decoder error', () => {
    for (const s of [401, 403, 404, 410, 451])
      expect(RetryLogic.errorRetryDelayMs(true, 0, s, 0)).toBeNull();
    expect(RetryLogic.errorRetryDelayMs(true, 0, 429, 0)).toBe(1500);
    expect(RetryLogic.errorRetryDelayMs(true, 0, 0, PlaybackErrorCodes.DECODING_FAILED)).toBeNull();
    expect(
      RetryLogic.errorRetryDelayMs(true, 0, 0, PlaybackErrorCodes.PARSING_CONTAINER_MALFORMED),
    ).toBe(1500);
  });

  it('isDecoderError covers the four Media3 decoder codes', () => {
    // Values checked against Media3 1.8.0 PlaybackException.
    expect([4001, 4003, 4004, 4005].every(RetryLogic.isDecoderError)).toBe(true);
    expect([0, 2001, 3001, 4002, 4006].some(RetryLogic.isDecoderError)).toBe(false);
  });
});

describe('watchdog (5 s tick)', () => {
  const run = (live: boolean, ticks: { t: number; state: WatchState }[]): number[] => {
    let w: Watchdog = RetryLogic.WATCHDOG_IDLE;
    const fired: number[] = [];
    for (const { t, state } of ticks) {
      const r = RetryLogic.watchdogTick(w, t, state, live);
      w = r.next;
      if (r.reconnect) fired.push(t);
    }
    return fired;
  };
  const buffering = (from: number, to: number) =>
    Array.from({ length: (to - from) / 5000 + 1 }, (_, i) => ({
      t: from + i * 5000,
      state: 'buffering' as const,
    }));

  it('live reconnects after more than 15 s of buffering, without limit', () => {
    // first tick only notes the start; 15 s later is not "more than" 15 s
    expect(run(true, buffering(5000, 65_000))).toEqual([25_000, 45_000, 65_000]);
  });

  it('VOD reconnects after more than 30 s, at most twice', () => {
    expect(run(false, buffering(5000, 200_000))).toEqual([40_000, 75_000]);
  });

  it('ready restarts the count and resets the tries', () => {
    const ticks = [
      ...buffering(5000, 40_000),
      { t: 45_000, state: 'ready' as const },
      ...buffering(50_000, 200_000),
    ];
    expect(run(false, ticks)).toEqual([40_000, 85_000, 120_000]);
  });

  it('paused or errored restarts the count but keeps the tries', () => {
    const ticks = [
      ...buffering(5000, 75_000),
      { t: 80_000, state: 'other' as const },
      ...buffering(85_000, 200_000),
    ];
    expect(run(false, ticks)).toEqual([40_000, 75_000]);
  });
});

it('a live stream the server ended reconnects up to 30 times after 800 ms', () => {
  expect(RetryLogic.LIVE_END_DELAY_MS).toBe(800);
  expect(RetryLogic.reconnectOnEnd(true, 29)).toBe(true);
  expect(RetryLogic.reconnectOnEnd(true, 30)).toBe(false);
  expect(RetryLogic.reconnectOnEnd(false, 0)).toBe(false);
});

it('message per reconnect, as PlayerScreen.kt shows it (German key)', () => {
  expect(RetryLogic.message('error', 2, 3)).toBe('Verbindung unterbrochen – neuer Versuch (2/3)');
  expect(RetryLogic.message('error', 7, null)).toBe('Verbindung unterbrochen – neuer Versuch (7)');
  expect(RetryLogic.message('stuck', 1, 2)).toBe('Verbindung hängt – neuer Versuch (1/2)');
  expect(RetryLogic.message('stuck', 3, null)).toBe('Verbindung hängt – neuer Versuch (3)');
  expect(RetryLogic.message('ended', 4, null)).toBe('Stream beendet – verbinde neu …');
  expect(RetryLogic.message('online', 0, null)).toBe('Verbindung wieder da – lade neu …');
});
