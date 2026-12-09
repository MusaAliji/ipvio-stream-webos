/**
 * App-facing i18n wiring. Loads the resolved dictionary of a language on first
 * use and registers it with the pure `i18n-core`, then translates and applies
 * the reading direction. German (index 0) needs no dictionary: it is the key.
 *
 * Screens and components call `tr(germanText)` (Android `Lang.tr`), which
 * translates into the language last set by `setLanguage` (Android `Lang.index`).
 */

import { CODES, type LangCode } from './codes';
import { isRegistered, register, translate } from './i18n-core';
import { applyDirection } from './direction';

export { CODES, NATIVE, type LangCode } from './codes';
export { direction, indexForSetting, indexForSystem, isRtl, translate } from './i18n-core';
export { applyDirection } from './direction';

// Lazy loaders for the generated per-language dictionaries (no German file).
const loaders = import.meta.glob<{ default: Record<string, string> }>('./*.json');

/**
 * Ensures the dictionary for the language at [index] is registered. Does
 * nothing for German or an index already loaded. Returns once ready.
 */
export async function loadLanguage(index: number): Promise<void> {
  if (index <= 0 || index >= CODES.length) return;
  const code = CODES[index] as LangCode;
  if (isRegistered(code)) return;
  const loader = loaders[`./${code}.json`];
  if (!loader) return;
  const module = await loader();
  register(code, module.default);
}

/**
 * Loads the language at [index], applies its reading direction to the document
 * and returns the index, so the caller can translate afterwards.
 */
export async function setLanguage(index: number): Promise<number> {
  await loadLanguage(index);
  applyDirection(index);
  current = index;
  return index;
}

let current = 0;

/** Android `Lang.tr`: the German key in the UI language (German until `setLanguage`). */
export const tr = (text: string): string => translate(text, current);

/** Android `Lang.code()`: code of the UI language. */
export const langCode = (): LangCode => CODES[current] as LangCode;
