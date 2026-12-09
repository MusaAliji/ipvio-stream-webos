/**
 * Pure helpers of the Android card visuals (`Visuals.kt`, 1.4.8 `f4a0360`).
 */

/** Initials for the artwork placeholder: two letters of one word, or the first letters of two (Android `initialsOf`). */
export function initialsOf(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .split(' ')
    .filter((w) => w.trim() !== '');
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return (words[0]!.slice(0, 1) + words[1]!.slice(0, 1)).toUpperCase();
}
