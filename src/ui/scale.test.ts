import { describe, expect, it } from 'vitest';
import {
  DENSITY,
  DESIGN_WIDTH,
  SCREEN_WIDTH,
  dp,
  dpx,
  displayFactor,
  fitInset,
  kFor,
  sp,
  spx,
  textFactor,
  typeSize,
} from './scale';

describe('k scaling (DesignK.kt)', () => {
  it('matches the Android k for each display size', () => {
    // Default display size (85 %) is the 0.68 baked into DesignK.kt.
    expect(kFor(1)).toBeCloseTo(0.6811892428865395, 12);
    expect(kFor(1)).toBeCloseTo(0.68, 2);
    expect(kFor(2)).toBeCloseTo(0.5790108564535585, 12);
    // Larger display size => wider effective dp => smaller k.
    expect(kFor(3)).toBeLessThan(kFor(2));
    expect(kFor(4)).toBeLessThan(kFor(3));
  });

  it('exposes the reference density and width constants', () => {
    expect(DENSITY).toBe(2);
    expect(DESIGN_WIDTH).toBe(1658);
    expect(SCREEN_WIDTH).toBe(1920);
  });
});

describe('"Adjust screen" inset (General.fitX / fitY)', () => {
  it('truncates the per-side inset to whole pixels and clamps to 0..10 %', () => {
    expect(fitInset(0, SCREEN_WIDTH)).toBe(0);
    expect(fitInset(1, SCREEN_WIDTH)).toBe(19); // 19.2
    expect(fitInset(5, 1080)).toBe(54);
    expect(fitInset(99, SCREEN_WIDTH)).toBe(192);
  });

  it('shrinks k and the design-pixel grid to the inner width', () => {
    // 5 % per side: 1920 - 2 * 96 = 1728 px wide.
    expect(kFor(1, 5)).toBeCloseTo(1728 / (DENSITY * 0.85) / DESIGN_WIDTH, 12);
    expect(dpx(DESIGN_WIDTH, 5)).toBe(1728);
    expect(kFor(1, 0)).toBe(kFor(1));
  });
});

describe('dp (chrome) scales with display size', () => {
  it('converts dp to px at the reference density', () => {
    // PageX = 48 dp; default display size 85 % => 48 * 2 * 0.85.
    expect(dp(48, 1)).toBeCloseTo(81.6, 10);
    expect(dp(48, 2)).toBe(96);
    expect(dp(3, 2)).toBe(6); // FocusBorder at 100 %.
  });
});

describe('dpx (design pixels) is independent of display size', () => {
  it('maps the full design width to the full screen width', () => {
    expect(dpx(DESIGN_WIDTH)).toBe(SCREEN_WIDTH);
  });

  it('gives the same px whatever the display size', () => {
    expect(dpx(92)).toBeCloseTo(106.53799758745477, 10);
    expect(dpx(250)).toBeCloseTo(289.50542822677926, 10);
    // dpx takes no scale argument: the display size cancels out (see scale.ts).
    expect(dpx(200)).toBe((200 * SCREEN_WIDTH) / DESIGN_WIDTH);
  });
});

describe('typeSize keeps small text legible', () => {
  it('floors tiny sizes but follows the design for large ones', () => {
    const k = kFor(1);
    // 54 design px is large: follows the design (v * k).
    expect(typeSize(54, k)).toBeCloseTo(54 * k, 12);
    // 10 design px is small: floored at 85 % (8.5), which beats v * k.
    expect(typeSize(10, k)).toBe(8.5);
    // Below ~15 design px the 13 sp cap applies.
    expect(typeSize(40, k)).toBe(13 > 40 * k ? 13 : 40 * k);
  });
});

describe('spx and sp (text sizes)', () => {
  it('large text tracks the design regardless of display size', () => {
    expect(spx(54, 1, 1)).toBeCloseTo(62.53317249698433, 10);
    // Display size does not move large design text.
    expect(spx(54, 1, 1)).toBeCloseTo(spx(54, 2, 1), 10);
  });

  it('small text keeps a floor that grows with display size', () => {
    expect(spx(10, 1, 1)).toBeCloseTo(14.45, 10);
    expect(spx(10, 2, 1)).toBeGreaterThan(spx(10, 1, 1));
  });

  it('text size multiplies both spx and fixed sp', () => {
    expect(sp(16, 1, 1)).toBeCloseTo(27.2, 10);
    expect(sp(16, 2, 1)).toBe(32);
    expect(sp(16, 2, 3)).toBeCloseTo(32 * 1.3, 10);
  });
});

describe('the scale factors', () => {
  it('returns the Android text factors', () => {
    expect(textFactor(0)).toBe(0.9);
    expect(textFactor(1)).toBe(1);
    expect(textFactor(2)).toBe(1.15);
    expect(textFactor(3)).toBe(1.3);
    expect(textFactor(99)).toBe(1.3); // clamped
  });

  it('returns the display factors', () => {
    expect(displayFactor(1)).toBe(0.85);
    expect(displayFactor(0)).toBe(1); // auto on the 960 dp reference
  });
});
