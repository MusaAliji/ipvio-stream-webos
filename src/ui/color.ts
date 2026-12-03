/**
 * Colour helpers for the design tokens. Colours are 32-bit `0xAARRGGBB`
 * numbers (as Android's `Color` packs them). Opaque `0xRRGGBB` values from the
 * theme state get a full alpha with [opaque].
 */

export const alphaOf = (argb: number): number => (argb >>> 24) & 0xff;
export const redOf = (argb: number): number => (argb >> 16) & 0xff;
export const greenOf = (argb: number): number => (argb >> 8) & 0xff;
export const blueOf = (argb: number): number => argb & 0xff;

/** A `0xRRGGBB` colour as opaque `0xAARRGGBB`. */
export const opaque = (rgb: number): number => (0xff000000 | (rgb & 0xffffff)) >>> 0;

/** The same colour at a new alpha (0..1), like Compose `Color.copy(alpha)`. */
export const withAlpha = (argb: number, alpha: number): number =>
  (((Math.round(Math.min(1, Math.max(0, alpha)) * 255) & 0xff) << 24) | (argb & 0xffffff)) >>> 0;

/**
 * Linear per-channel blend of two opaque `0xRRGGBB` colours, `t` in 0..1.
 * Compose's `lerp` interpolates in Oklab; for the near-identical surface tints
 * that use it here (`t` = 0.03 / 0.08) the two agree to within ~1 code point.
 */
export function lerp(a: number, b: number, t: number): number {
  const mix = (x: number, y: number): number => Math.round(x + (y - x) * t) & 0xff;
  const r = mix((a >> 16) & 0xff, (b >> 16) & 0xff);
  const g = mix((a >> 8) & 0xff, (b >> 8) & 0xff);
  const bl = mix(a & 0xff, b & 0xff);
  return (0xff000000 | (r << 16) | (g << 8) | bl) >>> 0;
}

/** `0xAARRGGBB` -> a Chromium-53-safe CSS colour (`rgb()` or `rgba()`). */
export function toCss(argb: number): string {
  const a = alphaOf(argb);
  const r = redOf(argb);
  const g = greenOf(argb);
  const b = blueOf(argb);
  if (a === 0xff) return `rgb(${r}, ${g}, ${b})`;
  // Trim to 4 decimals, drop a trailing dot/zeros, keep a leading digit.
  const alpha = Number((a / 255).toFixed(4)).toString();
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const WHITE = 0xffffffff;
export const BLACK = 0xff000000;
