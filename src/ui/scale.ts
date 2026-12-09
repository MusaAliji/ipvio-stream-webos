/**
 * Design scale, ported from the Android `DesignK.kt` (1.4.8, `f4a0360`) and
 * wired to the webOS pixel grid (ADR 0009).
 *
 * Android works in three units:
 *  - **design pixels**: the mock-ups are 1658 px wide; sizes given in design
 *    pixels keep the same proportion on every screen. `dpx` converts them.
 *  - **dp**: density-independent pixels for chrome (margins, radii, borders).
 *  - **sp**: dp for text, additionally scaled by the font-scale setting.
 *
 * On the TV the app is laid out in a fixed 1920x1080 CSS-pixel viewport
 * (`index.html`). The Android reference layout is 960 dp wide at that
 * resolution, so 1 dp = 1920 / 960 = 2 CSS px (the reference density). The two
 * user settings behave exactly as on Android:
 *  - **Display size** (`uiFactor`) scales the density, i.e. every dp (and sp)
 *    value, but NOT `dpx` values: `k` is recomputed from the scaled width, so
 *    the design-pixel grid keeps the same CSS size (see the cancellation in
 *    `dpx` below). This mirrors `MainActivity`, which recomputes `Design.k`
 *    under the scaled density.
 *  - **Text size** scales sp values only.
 */

import { uiFactor } from './theme-math';

/** Width of the Android mock-ups in design pixels. */
export const DESIGN_WIDTH = 1658;
/** The webOS viewport (`index.html`), in CSS pixels. */
export const SCREEN_WIDTH = 1920;
export const SCREEN_HEIGHT = 1080;
/** Reference density: 1920 px / 960 dp = 2 CSS px per dp (ADR 0009). */
export const DENSITY = 2;
/** Reference layout width/height in dp (the design is 960 x 540 dp). */
export const BASE_WIDTH_DP = SCREEN_WIDTH / DENSITY;
export const BASE_HEIGHT_DP = SCREEN_HEIGHT / DENSITY;

/** Display-size factor for the setting index (0 = auto .. 4 = 130 %). */
export function displayFactor(uiScale: number): number {
  return uiFactor(uiScale, BASE_WIDTH_DP, BASE_HEIGHT_DP);
}

/** Text-size factor for the setting index (General.TEXT_FACTORS). */
const TEXT_FACTORS = [0.9, 1, 1.15, 1.3] as const;
export function textFactor(textScaleIdx: number): number {
  return TEXT_FACTORS[Math.min(Math.max(textScaleIdx, 0), TEXT_FACTORS.length - 1)]!;
}

/**
 * "Adjust screen" inset in CSS px (General.fitX / fitY: percent of the screen
 * per side, 0..10). Android shrinks the main layout by it while no video plays
 * (`fitScreenInset`), truncating to whole pixels.
 */
export function fitInset(percent: number, size: number): number {
  return Math.floor((size * Math.min(Math.max(percent, 0), 10)) / 100);
}

/** Width of the main layout in CSS px after the "Adjust screen" side inset. */
const layoutWidth = (fitX: number): number => SCREEN_WIDTH - 2 * fitInset(fitX, SCREEN_WIDTH);

/**
 * `Design.k`: dp per design pixel, as Android computes it in `MainActivity`
 * from the scaled layout width (`maxWidth.value / 1658`, after the fit inset).
 * At the default display size (85 %) and no inset this is 0.68, the value
 * baked into `DesignK.kt`.
 */
export function kFor(uiScale: number, fitX = 0): number {
  return layoutWidth(fitX) / (DENSITY * displayFactor(uiScale)) / DESIGN_WIDTH;
}

/** Android dp -> CSS px at the given display size. */
export function dp(value: number, uiScale: number): number {
  return value * DENSITY * displayFactor(uiScale);
}

/**
 * Design pixels -> CSS px. Independent of the display size: `k` shrinks as the
 * density grows, so the two factors cancel and equal `value * width / 1658`,
 * where width is the layout width after the fit inset (1920 without one).
 */
export function dpx(value: number, fitX = 0): number {
  return (value * layoutWidth(fitX)) / DESIGN_WIDTH;
}

/**
 * Legibility from 3 m (Android round 17): small design sizes do not become
 * arbitrarily small. Below about 19 design pixels the text stays at least
 * 13 sp (or 85 % of the design value if smaller); large titles follow the
 * design exactly.
 */
export function typeSize(v: number, k: number): number {
  return Math.max(v * k, Math.min(v * 0.85, 13));
}

/** Design-pixel font size -> CSS px, with both settings applied. */
export function spx(v: number, uiScale: number, textScaleIdx: number, fitX = 0): number {
  return (
    typeSize(v, kFor(uiScale, fitX)) * DENSITY * displayFactor(uiScale) * textFactor(textScaleIdx)
  );
}

/** Fixed sp font size (e.g. `DS.TextBody`) -> CSS px, with both settings applied. */
export function sp(value: number, uiScale: number, textScaleIdx: number): number {
  return value * DENSITY * displayFactor(uiScale) * textFactor(textScaleIdx);
}
