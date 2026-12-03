/**
 * Design system tokens, ported from the Android `Ui.kt` (`Tok`, `DS`) and
 * `PlayerTheme.kt` (`PT`), 1.4.8 `f4a0360`. New UI uses only these values.
 *
 * Colours are `0xAARRGGBB` numbers (see `color.ts`). Measures are kept in
 * their Android unit - dp for chrome, design pixels for the sidebar, sp for
 * text - and converted to CSS pixels in `theme.ts`, where the display-size and
 * text-size settings apply.
 */

import { BLACK, WHITE, lerp, opaque, withAlpha } from './color';
import { Look } from './look';

/** Metadata grey; contrast >= 6:1 on all surfaces (Android round 17). */
export const Muted = 0xffa0a6b8;

/**
 * Colour tokens (Android round 17). Neutral text levels apply in every design;
 * surfaces derive from the chosen design (`Look`).
 */
export const Tok = {
  TextHi: 0xfff4f6fb,
  TextMid: 0xffd3d7e2,
  TextLow: 0xffa0a6b8,
  Line: 0x26ffffff,
  /** Shadow for raised (selected) cards. */
  Lift: 0xe6000000,
  /** Card/row at rest. */
  get Card(): number {
    return lerp(opaque(Look.surf), WHITE, 0.03);
  },
  get CardFocus(): number {
    return lerp(opaque(Look.surf2), WHITE, 0.08);
  },
  /** Glass over images (bars, pills); strong for cards with a lot of text. */
  get Glass(): number {
    return withAlpha(opaque(Look.bg), 0.8);
  },
  get GlassStrong(): number {
    return withAlpha(opaque(Look.bg), 0.94);
  },
};

/** Spacing, radii and borders, in Android dp. */
export const DS = {
  // Spacing (dp)
  SpaceXs: 4,
  /** Side margin of the content (TV-safe area). */
  PageX: 48,
  /** Top/bottom margin (Android TV overscan guideline). */
  PageY: 28,

  // Sidebar (design pixels)
  /** Collapsed sidebar (icons only). */
  SidebarCollapsed: 92,
  /** Expanded sidebar (with labels). */
  SidebarOpen: 250,

  // Corners (dp)
  RadiusXs: 8,
  RadiusS: 12,
  RadiusM: 16,
  RadiusL: 20,
  RadiusXl: 24,

  // Border (dp)
  Border: 2,
  FocusBorder: 3,

  // Font sizes (sp)
  TextCaption: 12,
  TextSmall: 14,
  TextBody: 16,
  TextLead: 18,

  // Layers above the background (white with opacity)
  Overlay1: 0x14ffffff,
  Overlay2: 0x22ffffff,
  Overlay3: 0x33ffffff,
  Overlay4: 0x40ffffff,
  Hairline: 0x1affffff,
  Scrim: 0xaa000000,

  // Text and signal colours
  TextSoft: 0xffd7dae5,
  Danger: 0xffff6b6b,
  Gold: 0xffffd166,

  // Focus for buttons
  FocusFill: WHITE,
  FocusInk: 0xff0b0f19,
} as const;

/** Surface of a row with focus (derived from the theme, fits every ground). */
export const rowFocus = (): number => lerp(opaque(Look.surf), WHITE, 0.08);

/** Colours of a button: focused white, otherwise accent (primary) or faint. */
export interface ButtonColors {
  bg: number;
  text: number;
}

export function buttonColors(focused: boolean, primary: boolean): ButtonColors {
  if (focused) return { bg: DS.FocusFill, text: DS.FocusInk };
  // Round 14: the main button is only slightly tinted; white marks selection.
  if (primary) return { bg: lerp(DS.Overlay3, opaque(Look.accent1), 0.32), text: WHITE };
  return { bg: DS.Overlay3, text: WHITE };
}

/**
 * Player design values (`PT`). Base colours (Bg/Surf/Accent1/Accent2/Muted)
 * come from the theme; the rest are fixed. Margins and sizes are in dp.
 */
export const PT = {
  // Colours
  T2: 0xffb8bdcc,
  Live: 0xffff3b5c,
  Gold: DS.Gold,
  /** Dark text on white focus. */
  Ink: 0xff0b0c12,
  InkSoft: 0xff3c4256,
  /** Menu surfaces. */
  PanelBg: 0xf2111320,
  PanelBorder: DS.Overlay1,
  /** Round buttons at rest. */
  BtnBg: 0x24ffffff,
  Track: DS.Overlay3,
  Buffered: 0x6bffffff,
  ScrimTop: 0xcc000000,
  ScrimBottom: 0xe6000000,

  // Margins (overscan-safe, dp)
  MarginX: 56,
  MarginY: 32,

  // Buttons (dp)
  BtnSize: 52,
  BtnPrimary: 64,
  BtnGap: 16,

  // Menus (dp)
  PanelRadius: 24,
  RowHeight: 52,
  RowGap: 4,
} as const;

export { BLACK, WHITE };
