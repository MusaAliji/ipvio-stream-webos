/**
 * The 12 UI languages, ported from Android `I18nCore.CODES` / `NATIVE`
 * (1.4.8, commit f4a0360). The position in {@link CODES} is the language index
 * used everywhere (0 = German, the key language). Shared by the runtime
 * `i18n-core` and the `scripts/dict-to-json` converter, so both agree.
 */

/** Language codes in Android order; the index is the language id. */
export const CODES = [
  'de',
  'en',
  'tr',
  'bs',
  'hr',
  'sr',
  'es',
  'fr',
  'it',
  'nl',
  'ar',
  'pl',
] as const;

export type LangCode = (typeof CODES)[number];

/** Endonyms, same order as {@link CODES}. */
export const NATIVE = [
  'Deutsch',
  'English',
  'Türkçe',
  'Bosanski',
  'Hrvatski',
  'Srpski',
  'Español',
  'Français',
  'Italiano',
  'Nederlands',
  'العربية',
  'Polski',
] as const;

/** Codes whose layout is right-to-left. */
export const RTL_CODES: readonly LangCode[] = ['ar'];
