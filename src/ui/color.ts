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

const toLinear = (c: number): number =>
  c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
const fromLinear = (c: number): number =>
  Math.min(1, Math.max(0, c >= 0.0031308 ? 1.055 * Math.pow(c, 1 / 2.4) - 0.055 : 12.92 * c));

/** `0xAARRGGBB` -> Oklab `[L, a, b]` (Ottosson's sRGB matrices). */
function toOklab(argb: number): [number, number, number] {
  const r = toLinear(redOf(argb) / 255);
  const g = toLinear(greenOf(argb) / 255);
  const b = toLinear(blueOf(argb) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/**
 * Blend of two `0xAARRGGBB` colours, `t` in 0..1, like Compose `lerp(Color,
 * Color, Float)`: colour in Oklab, alpha linearly.
 * shortcut: skips Compose's Float16 packing of the Oklab values, which can move
 * a channel by 1 at a rounding edge; port it if a device check shows a step.
 */
export function lerp(a: number, b: number, t: number): number {
  const [l1, a1, b1] = toOklab(a);
  const [l2, a2, b2] = toOklab(b);
  const L = l1 + (l2 - l1) * t;
  const A = a1 + (a2 - a1) * t;
  const B = b1 + (b2 - b1) * t;
  const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
  const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
  const s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
  const byte = (v: number): number => Math.floor(v * 255 + 0.5);
  const r = byte(fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s));
  const g = byte(fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s));
  const bl = byte(fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s));
  const alpha = byte(alphaOf(a) / 255 + (alphaOf(b) / 255 - alphaOf(a) / 255) * t);
  return ((alpha << 24) | (r << 16) | (g << 8) | bl) >>> 0;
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
