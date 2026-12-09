/**
 * Font choice, ported from the Android `General.FONTS` (round 17). Two fonts
 * are bundled (Outfit, Inter; see `fonts.css` and `licenses/`); the rest are
 * the TV's own system fonts, as on Android. The saved setting stores the index
 * only, so the order must not change.
 */

/** Labels, in the order the settings show them (German keys, as on Android). */
export const FONTS = ['Outfit', 'Inter', 'System', 'Kompakt', 'Serif', 'Leicht', 'Monospace'];

/**
 * CSS font stack for a choice. Outfit and Inter are bundled; the others fall
 * back through the device's system fonts, matching the Android families
 * (`sans-serif-condensed`, `serif`, `sans-serif-light`, `monospace`).
 */
const STACKS: readonly string[] = [
  "'Outfit', sans-serif",
  "'Inter', sans-serif",
  'sans-serif',
  "'Roboto Condensed', 'Arial Narrow', sans-serif",
  'serif',
  "'Roboto Light', sans-serif",
  'monospace',
];

export function fontStack(fontIdx = 0): string {
  return STACKS[Math.min(Math.max(fontIdx, 0), STACKS.length - 1)]!;
}
