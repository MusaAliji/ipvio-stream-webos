import { describe, expect, it } from 'vitest';
import { digitOf, keyName } from './keys';

describe('keyName', () => {
  // Codes from LG's Magic Remote guide (webostv.developer.lge.com, guides/magic-remote).
  it.each([
    [37, 'Left'],
    [38, 'Up'],
    [39, 'Right'],
    [40, 'Down'],
    [13, 'OK'],
    [461, 'Back'],
    [403, 'Red'],
    [404, 'Green'],
    [405, 'Yellow'],
    [406, 'Blue'],
    [415, 'Play'],
    [19, 'Pause'],
    [413, 'Stop'],
    [412, 'Rewind'],
    [417, 'FastForward'],
  ])('names the documented code %i as %s', (code, name) => {
    expect(keyName(code)).toBe(name);
  });

  it('names channel up and down (PageUp/PageDown codes)', () => {
    expect(keyName(33)).toBe('ChannelUp');
    expect(keyName(34)).toBe('ChannelDown');
  });

  it('names the menu key', () => {
    expect(keyName(93)).toBe('Menu');
  });

  it('names digits by their value', () => {
    expect(keyName(48)).toBe('0');
    expect(keyName(57)).toBe('9');
  });

  it('returns null for an unknown code', () => {
    expect(keyName(1536)).toBeNull();
  });
});

describe('digitOf', () => {
  it('maps the top-row and numpad digits like Android digitOf', () => {
    expect(digitOf(48)).toBe(0);
    expect(digitOf(55)).toBe(7);
    expect(digitOf(96)).toBe(0);
    expect(digitOf(105)).toBe(9);
  });

  it('returns -1 for any other key', () => {
    expect(digitOf(47)).toBe(-1);
    expect(digitOf(58)).toBe(-1);
    expect(digitOf(13)).toBe(-1);
  });
});
