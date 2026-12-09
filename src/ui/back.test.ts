import { describe, expect, it } from 'vitest';
import { BackStack } from './back';

describe('BackStack (Compose BackHandler order)', () => {
  it('the enabled handler composed last wins', () => {
    const ran: string[] = [];
    const s = new BackStack();
    s.set(1, true, () => ran.push('screen'));
    s.set(2, true, () => ran.push('dialog'));
    expect(s.handle()).toBe(true);
    expect(ran).toEqual(['dialog']);
  });

  it('a disabled handler is skipped, and keeps its place when enabled again', () => {
    const ran: string[] = [];
    const s = new BackStack();
    s.set(1, true, () => ran.push('screen'));
    s.set(2, false, () => ran.push('dialog'));
    s.handle();
    s.set(2, true, () => ran.push('dialog'));
    s.handle();
    expect(ran).toEqual(['screen', 'dialog']);
  });

  it('with no enabled handler Back is not handled (the app quits, like Android)', () => {
    const s = new BackStack();
    s.set(1, false, () => {});
    expect(s.handle()).toBe(false);
    s.delete(1);
    expect(s.handle()).toBe(false);
  });
});
