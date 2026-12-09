/**
 * Applies the reading direction of the chosen language to the document. With
 * `dir="rtl"` the browser flips text alignment and inline flow; Chromium 53 has
 * no logical CSS properties (`docs/CHROMIUM-53.md`), so mirroring the sidebar
 * side and paddings needs `[dir="rtl"]` rules in the screens that have them.
 * Ported from the Arabic RTL handling of Android 1.4.8 (commit f4a0360).
 *
 * This is the one place in `src/i18n` that touches the DOM; the rules live in
 * the pure `i18n-core`. The target defaults to `<html>` and can be passed in
 * for tests.
 */

import { CODES } from './codes';
import { direction } from './i18n-core';

/** The minimum of an element we set direction on (so tests need no real DOM). */
export interface DirectionTarget {
  dir: string;
  lang: string;
}

/**
 * Sets `dir` ("rtl" for Arabic, else "ltr") and `lang` on [target] for the
 * language at [index] in `CODES`.
 */
export function applyDirection(
  index: number,
  target: DirectionTarget = document.documentElement,
): void {
  target.dir = direction(index);
  target.lang = CODES[index] ?? CODES[1];
}
