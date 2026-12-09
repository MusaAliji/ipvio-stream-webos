import { describe, expect, it } from 'vitest';
import {
  INK,
  accentFromHue,
  accentFromRgb,
  contrast,
  focusScale,
  hexOf,
  hsv,
  luminance,
  onAccent,
  parseHex,
  rgbToHsv,
  uiFactor,
} from './theme-math';

// Oracle values computed from the WCAG formula in ThemeMath.kt (1.4.8).
describe('luminance and contrast', () => {
  it('matches the Kotlin WCAG luminance', () => {
    expect(luminance(0xffffff)).toBeCloseTo(1, 12);
    expect(luminance(0x000000)).toBeCloseTo(0, 12);
    expect(luminance(0x4ade80)).toBeCloseTo(0.5525691083297639, 12);
    expect(luminance(0x0b0f19)).toBeCloseTo(0.00482982252331829, 12);
  });

  it('matches the Kotlin contrast ratios', () => {
    expect(contrast(0x000000, 0xffffff)).toBeCloseTo(21, 12);
    expect(contrast(0xffffff, 0xffffff)).toBeCloseTo(1, 12);
    // The contrasts quoted in Ui.kt for IPVIO Navy.
    expect(contrast(0x0b0f19, 0xf4f6fb)).toBeCloseTo(17.71110340490464, 12);
    expect(contrast(0x0b0f19, 0xa0a6b8)).toBeCloseTo(7.880147907946757, 12);
    expect(contrast(0xffffff, 0x4ade80)).toBeCloseTo(1.7425387154519936, 12);
    expect(contrast(0x0b0f19, 0x4ade80)).toBeCloseTo(10.989805923108733, 12);
  });

  it('is symmetric', () => {
    expect(contrast(0x2f6fe0, 0x0b0f19)).toBeCloseTo(contrast(0x0b0f19, 0x2f6fe0), 12);
  });
});

describe('hsv and rgbToHsv', () => {
  it('produces the primary colours', () => {
    expect(hsv(0, 1, 1)).toBe(0xff0000);
    expect(hsv(120, 1, 1)).toBe(0x00ff00);
    expect(hsv(240, 1, 1)).toBe(0x0000ff);
    expect(hsv(0, 0, 1)).toBe(0xffffff);
    expect(hsv(0, 0, 0)).toBe(0x000000);
  });

  it('wraps the hue', () => {
    expect(hsv(360, 1, 1)).toBe(hsv(0, 1, 1));
    expect(hsv(-120, 1, 1)).toBe(hsv(240, 1, 1));
  });

  it('round-trips a colour through rgbToHsv and hsv', () => {
    for (const rgb of [0x4ade80, 0x2f6fe0, 0x7c5cff, 0xff6b6b, 0x808080]) {
      const [h, s, v] = rgbToHsv(rgb);
      expect(hsv(h, s, v)).toBe(rgb);
    }
  });
});

describe('accent derivation', () => {
  it('keeps white text readable on the surface (>= 4.5:1)', () => {
    for (const hue of [0, 60, 120, 210, 300]) {
      const [fill] = accentFromHue(hue);
      expect(contrast(0xffffff, fill)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the highlight readable on the dark ground (>= 4.5:1)', () => {
    const bg = 0x07080c;
    for (const rgb of [0x2f6fe0, 0x4ade80, 0xc72f8f, 0x9a6414]) {
      const [, hi] = accentFromRgb(rgb, bg);
      expect(contrast(hi, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('onAccent', () => {
  it('puts navy on light accents and white on dark ones', () => {
    // IPVIO green is light: white fails, so navy ink is used.
    expect(onAccent(0x4ade80)).toBe(INK);
    expect(onAccent(0x86efac)).toBe(INK);
    // A dark accent keeps white text.
    expect(onAccent(0x2f6fe0)).toBe(0xffffff);
    expect(onAccent(0x0a7f58)).toBe(0xffffff);
  });
});

describe('parseHex and hexOf', () => {
  it('parses the accepted forms', () => {
    expect(parseHex('#2F6FE0')).toBe(0x2f6fe0);
    expect(parseHex('2f6fe0')).toBe(0x2f6fe0);
    expect(parseHex('  #4ade80 ')).toBe(0x4ade80);
    expect(parseHex('26E')).toBe(0x2266ee);
    // Kotlin toIntOrNull(16) takes a sign within the 6 characters.
    expect(parseHex('-12345')).toBe(-0x12345);
    expect(parseHex('+12345')).toBe(0x12345);
  });

  it('rejects malformed input', () => {
    expect(parseHex('')).toBeNull();
    expect(parseHex('#12')).toBeNull();
    expect(parseHex('1g6fe0')).toBeNull();
    expect(parseHex('12345')).toBeNull();
  });

  it('formats back to an upper-case 6-digit hex', () => {
    expect(hexOf(0x4ade80)).toBe('#4ADE80');
    expect(hexOf(0x0b0f19)).toBe('#0B0F19');
    expect(hexOf(0x000000)).toBe('#000000');
  });
});

describe('focusScale', () => {
  it('follows the animation level', () => {
    expect(focusScale(1.07, 0)).toBe(1);
    expect(focusScale(1.07, 1)).toBeCloseTo(1.028, 12);
    expect(focusScale(1.07, 2)).toBe(1.07);
  });
});

describe('uiFactor', () => {
  it('returns the fixed factors for the display-size presets', () => {
    expect(uiFactor(1, 960, 540)).toBe(0.85);
    expect(uiFactor(2, 960, 540)).toBe(1);
    expect(uiFactor(3, 960, 540)).toBe(1.15);
    expect(uiFactor(4, 960, 540)).toBe(1.3);
  });

  it('auto-scales by the screen size', () => {
    // The 960 dp reference layout: no change.
    expect(uiFactor(0, 960, 540)).toBe(1);
    // A very wide screen is scaled up to fill the design width.
    expect(uiFactor(0, 1280)).toBeCloseTo(1280 / 960, 12);
    // A narrow phone in landscape is scaled down, floored at 0.72.
    expect(uiFactor(0, 640, 360)).toBe(0.72);
  });
});
