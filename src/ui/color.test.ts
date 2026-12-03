import { describe, expect, it } from 'vitest';
import { WHITE, lerp, opaque, toCss, withAlpha } from './color';

describe('opaque', () => {
  it('adds full alpha to an RGB colour', () => {
    expect(opaque(0x4ade80)).toBe(0xff4ade80 >>> 0);
    expect(opaque(0x000000)).toBe(0xff000000 >>> 0);
  });
});

describe('withAlpha', () => {
  it('replaces the alpha channel', () => {
    expect(toCss(withAlpha(opaque(0x0b0f19), 0.8))).toBe('rgba(11, 15, 25, 0.8)');
    expect(toCss(withAlpha(opaque(0x0b0f19), 0.94))).toBe('rgba(11, 15, 25, 0.9412)');
  });
});

describe('lerp', () => {
  it('blends per channel in sRGB', () => {
    expect(lerp(0xff000000, WHITE, 0)).toBe(0xff000000 >>> 0);
    expect(lerp(0xff000000, WHITE, 1)).toBe(WHITE);
    expect(toCss(lerp(0xff000000, WHITE, 0.5))).toBe('rgb(128, 128, 128)');
    // Card = surf (IPVIO Navy #151B2A) lerp white 0.03.
    expect(toCss(lerp(opaque(0x151b2a), WHITE, 0.03))).toBe('rgb(28, 34, 48)');
  });
});

describe('toCss', () => {
  it('emits Chromium-53-safe colours', () => {
    expect(toCss(opaque(0x4ade80))).toBe('rgb(74, 222, 128)');
    expect(toCss(0x33ffffff)).toBe('rgba(255, 255, 255, 0.2)');
    expect(toCss(0xaa000000)).toBe('rgba(0, 0, 0, 0.6667)');
    // No 4- or 8-digit hex, no space-separated form (the CSS lint bans them).
    expect(toCss(0x80112233)).toMatch(/^rgba\(\d+, \d+, \d+, [\d.]+\)$/);
  });
});
