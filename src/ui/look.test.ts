import { beforeEach, describe, expect, it } from 'vitest';
import {
  ACCENTS,
  BGS,
  BRAND_GREEN,
  BRAND_GREEN_HI,
  BRAND_NAVY,
  DESIGNS,
  Look,
  SWATCHES,
} from './look';
import { INK, accentFromRgb } from './theme-math';

beforeEach(() => Look.reset());

describe('presets', () => {
  it('has the Android preset counts', () => {
    expect(ACCENTS).toHaveLength(12);
    expect(BGS).toHaveLength(10);
    expect(DESIGNS).toHaveLength(7);
    expect(SWATCHES).toHaveLength(20);
  });

  it('keeps IPVIO first', () => {
    expect(ACCENTS[0]).toEqual({ name: 'IPVIO', fill: BRAND_GREEN, highlight: BRAND_GREEN_HI });
    expect(BGS[0]!.bg).toBe(BRAND_NAVY);
    expect(Look.CUSTOM).toBe(ACCENTS.length);
  });
});

describe('default design', () => {
  it('is IPVIO green on navy with navy ink', () => {
    expect(Look.accent1).toBe(BRAND_GREEN);
    expect(Look.accent2).toBe(BRAND_GREEN_HI);
    expect(Look.bg).toBe(BRAND_NAVY);
    expect(Look.onAccent).toBe(INK);
    expect(Look.uiScale).toBe(1);
  });
});

describe('switching the background', () => {
  it('reads surfaces from the chosen preset', () => {
    Look.bgIdx = 2; // OLED-Schwarz
    expect(Look.bg).toBe(0x000000);
    expect(Look.surf).toBe(0x0b0c10);
    expect(Look.surf2).toBe(0x15171e);
  });

  it('clamps an out-of-range index', () => {
    Look.bgIdx = 999;
    expect(Look.bg).toBe(BGS[BGS.length - 1]!.bg);
  });
});

describe('custom colours', () => {
  it('uses the custom fill and an automatic highlight', () => {
    Look.accentIdx = Look.CUSTOM;
    Look.custom = 0x2f6fe0;
    Look.custom2 = -1;
    expect(Look.fillRgb()).toBe(0x2f6fe0);
    expect(Look.highRgb()).toBe(accentFromRgb(0x2f6fe0, Look.bgRgb())[1]);
  });

  it('honours an explicit custom highlight', () => {
    Look.accentIdx = Look.CUSTOM;
    Look.custom2 = 0x123456;
    expect(Look.highRgb()).toBe(0x123456);
  });
});

describe('palette() preview', () => {
  it('returns the default design without touching state', () => {
    const p = Look.palette();
    expect(p).toEqual({
      bg: BRAND_NAVY,
      surf: 0x151b2a,
      surf2: 0x1f2739,
      fill: BRAND_GREEN,
      high: BRAND_GREEN_HI,
      onFill: INK,
    });
    expect(Look.accentIdx).toBe(0); // unchanged
  });

  it('previews a ready design by its indices', () => {
    const vampir = DESIGNS[1]!;
    const p = Look.palette(vampir.accent, Look.custom, Look.custom2, vampir.bg);
    expect(p.fill).toBe(ACCENTS[vampir.accent]!.fill);
    expect(p.bg).toBe(BGS[vampir.bg]!.bg);
  });
});

describe('reset', () => {
  it('restores the IPVIO defaults', () => {
    Look.accentIdx = 5;
    Look.bgIdx = 3;
    Look.uiScale = 4;
    Look.reset();
    expect(Look.accentIdx).toBe(0);
    expect(Look.bgIdx).toBe(0);
    expect(Look.uiScale).toBe(1);
    expect(Look.custom).toBe(BRAND_GREEN);
    expect(Look.custom2).toBe(-1);
  });
});
