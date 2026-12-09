import { describe, expect, it } from 'vitest';
import { CATCHUP_DELAY_MS, REFRESH_DELAY_MS, refreshDelayMs } from './startup-logic';

// Ported from Android StartupLogicTest.kt.
describe('StartupLogic', () => {
  it('a silent refresh after the stored list waits', () => {
    expect(refreshDelayMs(true, false)).toBe(REFRESH_DELAY_MS);
  });

  it('a refresh without a stored list starts at once', () => {
    expect(refreshDelayMs(false, false)).toBe(0);
  });

  it('a refresh started by the user starts at once', () => {
    expect(refreshDelayMs(true, true)).toBe(0);
    expect(refreshDelayMs(false, true)).toBe(0);
  });

  it('delays stay short', () => {
    expect(REFRESH_DELAY_MS).toBeGreaterThanOrEqual(1000);
    expect(REFRESH_DELAY_MS).toBeLessThanOrEqual(10000);
    expect(CATCHUP_DELAY_MS).toBeGreaterThanOrEqual(1000);
    expect(CATCHUP_DELAY_MS).toBeLessThanOrEqual(10000);
  });
});
