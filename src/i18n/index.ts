/**
 * App-facing i18n wiring. Loads the resolved dictionary of a language on first
 * use and registers it with the pure `i18n-core`, then translates and applies
 * the reading direction. German (index 0) needs no dictionary: it is the key.
 *
 * The screens call `translate(germanText, index)`; the active language index
 * comes from the settings once they are ported (Android `Lang.index`), and a
 * `tr(germanText)` shorthand like Android `Lang.tr` comes with them.
 */

import { CODES, type LangCode } from './codes';
import { isRegistered, register } from './i18n-core';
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
  return index;
}
