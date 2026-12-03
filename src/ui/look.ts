/**
 * Central design state, ported from the Android `Look.kt` (1.4.8, `f4a0360`).
 * Holds the chosen colours and scale; the tokens in `tokens.ts` and the CSS
 * variables in `theme.ts` read from here, so switching a theme changes the
 * whole app at once. Colours are `0xRRGGBB` numbers, as on Android.
 */

import { accentFromRgb, focusScale as focusScaleFor, onAccent as onAccentOf } from './theme-math';

/** A colour theme: name, surface (under white text) and highlight (on dark). */
export interface AccentPreset {
  name: string;
  fill: number;
  highlight: number;
}

/** Colours of a design: ground, two surfaces, colour 1, colour 2, text on 1. */
export interface LookPalette {
  bg: number;
  surf: number;
  surf2: number;
  fill: number;
  high: number;
  onFill: number;
}

/** Background theme: name, ground, surface, surface 2. */
export interface BgPreset {
  name: string;
  bg: number;
  surf: number;
  surf2: number;
}

/** A ready-made design: name and indices into ACCENTS and BGS. */
export interface ReadyDesign {
  name: string;
  accent: number;
  bg: number;
}

/** Default design: light green #4ADE80 (highlight #86EFAC) on navy #0B0F19. */
export const BRAND_GREEN = 0x4ade80;
export const BRAND_GREEN_HI = 0x86efac;
export const BRAND_NAVY = 0x0b0f19;

export const DEFAULT_ACCENT = 0;
export const DEFAULT_BG = 0;
/** Default: 85 % (index 1) - shows more content, elements stay easy to read. */
export const DEFAULT_SCALE = 1;

export const ACCENTS: readonly AccentPreset[] = [
  { name: 'IPVIO', fill: BRAND_GREEN, highlight: BRAND_GREEN_HI },
  { name: 'Violett & Türkis', fill: 0x7c5cff, highlight: 0x00d4c8 },
  { name: 'Ozean', fill: 0x2f6fe0, highlight: 0x5cd6ff },
  { name: 'Smaragd', fill: 0x0a7f58, highlight: 0x4ade80 },
  { name: 'Sonnenuntergang', fill: 0xd93f46, highlight: 0xffb454 },
  { name: 'Rosé', fill: 0xc72f8f, highlight: 0xff9ed2 },
  { name: 'Gold', fill: 0x9a6414, highlight: 0xffd166 },
  { name: 'Orange', fill: 0xc2410c, highlight: 0xffa64d },
  { name: 'Eisblau', fill: 0x0e7490, highlight: 0x67e8f9 },
  { name: 'Limette', fill: 0x4d7c0f, highlight: 0xbef264 },
  { name: 'Purpur', fill: 0x7e22ce, highlight: 0xe879f9 },
  { name: 'Schiefer', fill: 0x475569, highlight: 0xe2e8f0 },
];

/** Colour swatches for the custom colour (2 rows of 10). */
export const SWATCHES: readonly number[] = [
  0xe53935, 0xf4511e, 0xfb8c00, 0xffb300, 0xfdd835, 0x9ccc65, 0x4ade80, 0x00c98d, 0x00bfa5,
  0x26c6da, 0x29b6f6, 0x3d7bff, 0x5c6bff, 0x8e5cff, 0xb44cf0, 0xe040c0, 0xff4f8b, 0xff6f61,
  0xcfd8dc, 0x78909c,
];

export const BGS: readonly BgPreset[] = [
  { name: 'IPVIO Navy', bg: BRAND_NAVY, surf: 0x151b2a, surf2: 0x1f2739 },
  { name: 'Mitternacht', bg: 0x07080c, surf: 0x12141c, surf2: 0x1b1e2a },
  { name: 'OLED-Schwarz', bg: 0x000000, surf: 0x0b0c10, surf2: 0x15171e },
  { name: 'Graphit', bg: 0x121316, surf: 0x1c1e24, surf2: 0x272a32 },
  { name: 'Tiefblau', bg: 0x070b14, surf: 0x101828, surf2: 0x1a2540 },
  { name: 'Vampir', bg: 0x282a36, surf: 0x343746, surf2: 0x44475a },
  { name: 'Eisfach', bg: 0x2e3440, surf: 0x3b4252, surf2: 0x4c566a },
  { name: 'Tiefsee', bg: 0x06161f, surf: 0x0d2530, surf2: 0x143546 },
  { name: 'Waldboden', bg: 0x0c1510, surf: 0x16241b, surf2: 0x203428 },
  { name: 'Glut', bg: 0x1a110c, surf: 0x2a1b13, surf2: 0x3a2619 },
];

export const DESIGNS: readonly ReadyDesign[] = [
  { name: 'Nachteule', accent: 0, bg: 0 },
  { name: 'Vampir', accent: 10, bg: 5 },
  { name: 'Eisbär', accent: 8, bg: 6 },
  { name: 'Tiefsee', accent: 2, bg: 7 },
  { name: 'Waldschrat', accent: 3, bg: 8 },
  { name: 'Mitternachtssnack', accent: 6, bg: 2 },
  { name: 'Sonnenbrand', accent: 4, bg: 9 },
];

export const MOTION = ['Aus', 'Dezent', 'Normal'];
export const SCALES = ['Automatisch', '85 %', '100 %', '115 %', '130 %'];

const coerceIn = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * The live design state. A plain object, mirroring the Android `Look` object;
 * setting a field and re-reading a colour is how the whole UI re-themes.
 */
export const Look = {
  accentIdx: DEFAULT_ACCENT,
  /** Custom colour 1 (surfaces, buttons, bars). */
  custom: BRAND_GREEN,
  /** Custom colour 2 (highlight); -1 = automatic from colour 1. */
  custom2: -1,
  bgIdx: DEFAULT_BG,
  motion: 2,
  uiScale: DEFAULT_SCALE,

  /** Index after the presets = custom colour (freely chosen). */
  get CUSTOM(): number {
    return ACCENTS.length;
  },

  bgRgb(): number {
    return BGS[coerceIn(this.bgIdx, 0, BGS.length - 1)]!.bg;
  },

  /** Colour 1: the preset, or exactly the chosen custom colour. */
  fillRgb(): number {
    return this.accentIdx >= 0 && this.accentIdx < ACCENTS.length
      ? ACCENTS[this.accentIdx]!.fill
      : this.custom;
  },

  /** Colour 2 automatic: derived from colour 1 to read well on the background. */
  autoHighRgb(): number {
    return accentFromRgb(this.custom, this.bgRgb())[1];
  },

  /** Colour 2: the preset, the chosen custom colour 2, or automatic. */
  highRgb(): number {
    if (this.accentIdx >= 0 && this.accentIdx < ACCENTS.length)
      return ACCENTS[this.accentIdx]!.highlight;
    if (this.custom2 >= 0) return this.custom2;
    return this.autoHighRgb();
  },

  get bg(): number {
    return BGS[coerceIn(this.bgIdx, 0, BGS.length - 1)]!.bg;
  },
  get surf(): number {
    return BGS[coerceIn(this.bgIdx, 0, BGS.length - 1)]!.surf;
  },
  get surf2(): number {
    return BGS[coerceIn(this.bgIdx, 0, BGS.length - 1)]!.surf2;
  },
  get accent1(): number {
    return this.fillRgb();
  },
  get accent2(): number {
    return this.highRgb();
  },
  /** Text on colour-1 surfaces (white or navy, whichever is readable). */
  get onAccent(): number {
    return onAccentOf(this.fillRgb());
  },

  /**
   * Colours of a design (even one only chosen tentatively), for the settings
   * preview; changes nothing in the app.
   */
  palette(accent?: number, cust?: number, cust2?: number, bgI?: number): LookPalette {
    const acc = accent ?? this.accentIdx;
    const c1 = cust ?? this.custom;
    const c2 = cust2 ?? this.custom2;
    const b = BGS[coerceIn(bgI ?? this.bgIdx, 0, BGS.length - 1)]!;
    const fill = acc >= 0 && acc < ACCENTS.length ? ACCENTS[acc]!.fill : c1;
    let high: number;
    if (acc >= 0 && acc < ACCENTS.length) high = ACCENTS[acc]!.highlight;
    else if (c2 >= 0) high = c2;
    else high = accentFromRgb(c1, b.bg)[1];
    return { bg: b.bg, surf: b.surf, surf2: b.surf2, fill, high, onFill: onAccentOf(fill) };
  },

  reset(): void {
    this.accentIdx = DEFAULT_ACCENT;
    this.custom = BRAND_GREEN;
    this.custom2 = -1;
    this.bgIdx = DEFAULT_BG;
    this.motion = 2;
    this.uiScale = DEFAULT_SCALE;
  },
};

/** Focus enlargement, depending on the chosen animation level. */
export function focusScale(target: number): number {
  return focusScaleFor(target, Look.motion);
}
