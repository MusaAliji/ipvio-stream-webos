import { describe, expect, it } from 'vitest';
import { LONG_OK_MS, LongOk } from './long-ok';

describe('LongOk', () => {
  it('uses the Android threshold of 350 ms', () => {
    expect(LONG_OK_MS).toBe(350);
  });

  it('a release before 350 ms is a short OK', () => {
    const ok = new LongOk();
    ok.press(1000);
    expect(ok.release(1349)).toBe('short');
  });

  it('a release after 350 ms is a long OK', () => {
    const ok = new LongOk();
    ok.press(1000);
    expect(ok.release(1350)).toBe('long');
  });

  it('a release without a press on this element does nothing', () => {
    const ok = new LongOk();
    expect(ok.release(1000)).toBeNull();
  });

  it('each release ends the press', () => {
    const ok = new LongOk();
    ok.press(0);
    ok.release(10);
    expect(ok.release(1000)).toBeNull();
  });

  it('a new press restarts the timer', () => {
    const ok = new LongOk();
    ok.press(0);
    ok.press(900);
    expect(ok.release(1000)).toBe('short');
  });
});
