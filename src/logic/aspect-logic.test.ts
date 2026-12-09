import { describe, expect, it } from 'vitest';
import { AspectLogic } from './aspect-logic';

// Ported from Android `AspectLogicTest.kt` (1.4.8 `f4a0360`), issue 10: fit / crop / stretch on 1920 × 1080.

describe('AspectLogic.box', () => {
  it('4:3: fit has side bars, crop fills the width', () => {
    expect(AspectLogic.box(0, 4 / 3, 1920, 1080)).toEqual([1440, 1080]);
    expect(AspectLogic.box(1, 4 / 3, 1920, 1080)).toEqual([1920, 1440]);
    expect(AspectLogic.box(2, 4 / 3, 1920, 1080)).toEqual([1920, 1080]);
  });

  it('cinema: fit has top bars, crop fills the height', () => {
    expect(AspectLogic.box(0, 2.4, 1920, 1080)).toEqual([1920, 800]);
    expect(AspectLogic.box(1, 2.4, 1920, 1080)).toEqual([2592, 1080]);
  });

  it('unknown ratio fills the screen', () => {
    expect(AspectLogic.box(1, 0, 1920, 1080)).toEqual([1920, 1080]);
  });
});

describe('AspectLogic.area (PlayerScreen.kt video layout)', () => {
  it('zoom enlarges the screen area, the video fits inside', () => {
    expect(AspectLogic.area(3, 4 / 3, 1920, 1080)).toEqual({ w: 2208, h: 1242, fit: 'contain' });
    expect(AspectLogic.area(4, 0, 1920, 1080)).toEqual({ w: 2553, h: 1436, fit: 'contain' });
  });

  it('4:3 is a full-height 4:3 area, the video stretched into it', () => {
    expect(AspectLogic.area(5, 16 / 9, 1920, 1080)).toEqual({ w: 1440, h: 1080, fit: 'fill' });
  });

  it('fit, crop, stretch size the area once the ratio is known', () => {
    expect(AspectLogic.area(1, 2.4, 1920, 1080)).toEqual({ w: 2592, h: 1080, fit: 'fill' });
  });

  it('before the ratio is known the video element fits, zooms or fills the screen', () => {
    expect(AspectLogic.area(0, 0, 1920, 1080)).toEqual({ w: 1920, h: 1080, fit: 'contain' });
    expect(AspectLogic.area(1, 0, 1920, 1080)).toEqual({ w: 1920, h: 1080, fit: 'cover' });
    expect(AspectLogic.area(2, 0, 1920, 1080)).toEqual({ w: 1920, h: 1080, fit: 'fill' });
  });
});

describe('AspectLogic.sameShape', () => {
  it('true only for (almost) the screen shape', () => {
    expect(AspectLogic.sameShape(16 / 9, 16 / 9)).toBe(true);
    expect(AspectLogic.sameShape(4 / 3, 16 / 9)).toBe(false);
    expect(AspectLogic.sameShape(0, 16 / 9)).toBe(false);
  });
});
