/**
 * Pure colour and scaling maths, ported from the Android `ThemeMath.kt`
 * (1.4.8, `f4a0360`). No DOM, no webOS APIs, so Vitest covers it on its own
 * (CLAUDE.md section 2.3). Colours are a `0xRRGGBB` number, as on Android.
 *
 * The Android object uses Kotlin `Double` for luminance and contrast and
 * `Float` for the HSV maths; JavaScript numbers are doubles throughout, which
 * matches the `Double` paths exactly and only differs from the `Float` paths
 * by sub-integer amounts that the final rounding to a colour channel absorbs.
 */

/** Relative luminance according to WCAG 2.x (0 = black, 1 = white). */
export function luminance(rgb: number): number {
  const ch = (v: number): number => {
    const c = v / 255.0;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * ch((rgb >> 16) & 0xff) + 0.7152 * ch((rgb >> 8) & 0xff) + 0.0722 * ch(rgb & 0xff);
}

/** Contrast ratio of two colours (1 = equal, 21 = black on white). */
export function contrast(a: number, b: number): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** HSV (h 0..360, s and v 0..1) to `0xRRGGBB`. */
export function hsv(h: number, s: number, v: number): number {
  const hh = (((h % 360) + 360) % 360) / 60;
  const i = Math.trunc(hh);
  const f = hh - i;
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const t = v * (1 - s * (1 - f));
  let r: number;
  let g: number;
  let b: number;
  switch (i) {
    case 0:
      [r, g, b] = [v, t, p];
      break;
    case 1:
      [r, g, b] = [q, v, p];
      break;
    case 2:
      [r, g, b] = [p, v, t];
      break;
    case 3:
      [r, g, b] = [p, q, v];
      break;
    case 4:
      [r, g, b] = [t, p, v];
      break;
    default:
      [r, g, b] = [v, p, q];
  }
  const c = (x: number): number => clamp(Math.trunc(x * 255 + 0.5), 0, 255);
  return (c(r) << 16) | (c(g) << 8) | c(b);
}

/**
 * From a freely chosen hue two accent colours are formed that ALWAYS stay
 * readable: a surface (white text on it, contrast >= 4.5) and a highlight (on
 * the dark background, contrast >= 4.5).
 */
export function accentFromHue(hue: number, bg = 0x07080c): [number, number] {
  let v = 0.92;
  let fill = hsv(hue, 0.62, v);
  while (contrast(0xffffff, fill) < 4.5 && v > 0.2) {
    v -= 0.02;
    fill = hsv(hue, 0.62, v);
  }
  const hh = hue + 150;
  let w = 0.8;
  let hi = hsv(hh, 0.7, w);
  while (contrast(hi, bg) < 4.5 && w < 1) {
    w = Math.min(w + 0.02, 1);
    hi = hsv(hh, 0.7, w);
  }
  let sat = 0.7;
  while (contrast(hi, bg) < 4.5 && sat > 0) {
    sat = Math.max(sat - 0.05, 0);
    hi = hsv(hh, sat, 1);
  }
  return [fill, hi];
}

/** `0xRRGGBB` -> `[h 0..360, s 0..1, v 0..1]`. */
export function rgbToHsv(rgb: number): [number, number, number] {
  const r = ((rgb >> 16) & 0xff) / 255;
  const g = ((rgb >> 8) & 0xff) / 255;
  const b = (rgb & 0xff) / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h: number;
  if (d === 0) h = 0;
  else if (mx === r) h = 60 * (((g - b) / d) % 6);
  else if (mx === g) h = 60 * ((b - r) / d + 2);
  else h = 60 * ((r - g) / d + 4);
  return [(h + 360) % 360, mx === 0 ? 0 : d / mx, mx];
}

/**
 * From a freely chosen colour the surface (white text on it, contrast >= 4.5)
 * and highlight (on a dark ground, contrast >= 4.5) are derived; the hue is
 * preserved.
 */
export function accentFromRgb(rgb: number, bg = 0x07080c): [number, number] {
  const [h, s, v0] = rgbToHsv(rgb);
  let v = Math.max(v0, 0.25);
  let fill = hsv(h, s, v);
  while (contrast(0xffffff, fill) < 4.5 && v > 0.05) {
    v -= 0.02;
    fill = hsv(h, s, v);
  }
  let w = Math.max(v0, 0.8);
  const hs = Math.min(s, 0.75);
  let hi = hsv(h, hs, w);
  while (contrast(hi, bg) < 4.5 && w < 1) {
    w = Math.min(w + 0.02, 1);
    hi = hsv(h, hs, w);
  }
  let sat = hs;
  while (contrast(hi, bg) < 4.5 && sat > 0) {
    sat = Math.max(sat - 0.05, 0);
    hi = hsv(h, sat, 1);
  }
  return [fill, hi];
}

/** Dark text for very light accent colours (e.g. neon green): company navy. */
export const INK = 0x0b0f19;

/**
 * Text colour on an accent surface: white as long as it is well readable
 * (contrast >= 4), otherwise the better readable of white and dark navy.
 */
export function onAccent(fill: number): number {
  const w = contrast(0xffffff, fill);
  if (w >= 4.0) return 0xffffff;
  return contrast(INK, fill) > w ? INK : 0xffffff;
}

/** `"#2F6FE0"`, `"2f6fe0"` or `"26E"` -> `0xRRGGBB`, otherwise null. */
export function parseHex(text: string): number | null {
  let t = text.trim().replace(/^#/, '');
  if (t.length === 3)
    t = t
      .split('')
      .map((ch) => ch + ch)
      .join('');
  // Like Kotlin `toIntOrNull(16)`: a sign counts towards the 6 characters.
  if (!/^[+-]?[0-9a-f]+$/i.test(t) || t.length !== 6) return null;
  return parseInt(t, 16);
}

export function hexOf(rgb: number): string {
  return '#' + ((rgb & 0xffffff) >>> 0).toString(16).toUpperCase().padStart(6, '0');
}

/** Scaling on focus by animation level (0 = off, 1 = subtle, 2 = normal). */
export function focusScale(target: number, motion: number): number {
  switch (motion) {
    case 0:
      return 1;
    case 1:
      return 1 + (target - 1) * 0.4;
    default:
      return target;
  }
}

/**
 * Factor for the whole UI ("Display size"). Auto: very wide screens (e.g.
 * 1280 dp) are brought up to the 960 dp design width so nothing looks too
 * small; narrow screens are scaled down to fit.
 */
export function uiFactor(mode: number, screenWidthDp: number, screenHeightDp = 100_000): number {
  switch (mode) {
    case 1:
      return 0.85;
    case 2:
      return 1;
    case 3:
      return 1.15;
    case 4:
      return 1.3;
    default:
      return screenWidthDp > 1000
        ? clamp(screenWidthDp / 960, 1, 2)
        : clamp(Math.min(screenWidthDp / 960, screenHeightDp / 540, 1), 0.72, 1);
  }
}
