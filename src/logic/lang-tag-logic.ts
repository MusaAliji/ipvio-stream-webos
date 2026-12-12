import type { Kind } from './models';
import { ParentalLogic } from './parental-logic';

/**
 * Language of an entry from the provider's tags, Android `LangTagLogic.kt` (1.4.8 `f4a0360`).
 * Providers mark the audio language in the category or the name ("DE | Action", "|TR| Filmler",
 * "Netflix [GER]", "DE: Das Erste HD"); for 100,000+ titles the tag is the only way.
 */

const UNKNOWN = '?';
/** Own "language" for adult categories. */
const ADULT = 'xxx';
/** Content mode of a playlist (T-023) travels with the hidden languages as two pseudo codes. */
const NO_LIVE = '~live';
const NO_VOD = '~vod';

/** Abbreviation → language. Ambiguous ones (IN, AL, NO, CA, SE, BE, MY) left out: "beIN Sports", "Al Jazeera" … */
// prettier-ignore
const CODES: Record<string, string> = {
  DE: 'de', GER: 'de', DEU: 'de', AT: 'de', CH: 'de',
  EN: 'en', ENG: 'en', UK: 'en', GB: 'en', US: 'en', USA: 'en',
  TR: 'tr', TUR: 'tr',
  AR: 'ar', ARA: 'ar', ARB: 'ar',
  FR: 'fr', FRA: 'fr', FRE: 'fr',
  ES: 'es', ESP: 'es', SPA: 'es', LAT: 'es', MX: 'es',
  IT: 'it', ITA: 'it',
  NL: 'nl', NED: 'nl', DUT: 'nl',
  PL: 'pl', POL: 'pl',
  PT: 'pt', POR: 'pt', BR: 'pt',
  RU: 'ru', RUS: 'ru',
  HIN: 'hi',
  JP: 'ja', JPN: 'ja', JAP: 'ja',
  KR: 'ko', KOR: 'ko',
  CN: 'zh', CHN: 'zh', ZH: 'zh',
  ALB: 'sq',
  EXYU: 'yu', YU: 'yu', HR: 'yu', RS: 'yu', SRB: 'yu', BA: 'yu', BIH: 'yu', SI: 'yu', MK: 'yu',
  GR: 'el', GRE: 'el',
  RO: 'ro', ROM: 'ro',
  HU: 'hu', HUN: 'hu',
  CZ: 'cs', SK: 'cs',
  SWE: 'sv', DK: 'da', DAN: 'da', NOR: 'nb', FI: 'fi', FIN: 'fi',
  IR: 'fa', PER: 'fa',
  KURD: 'ku',
  IL: 'he', HEB: 'he',
  UA: 'uk', UKR: 'uk',
  BG: 'bg', BUL: 'bg',
  AFG: 'fa', PK: 'ur', URD: 'ur',
  VN: 'vi', TH: 'th', PH: 'tl',
};

/** Whole words → language. */
// prettier-ignore
const WORDS: Record<string, string> = {
  GERMAN: 'de', GERMANY: 'de', DEUTSCH: 'de', DEUTSCHE: 'de', DEUTSCHLAND: 'de', ALLEMAGNE: 'de',
  ENGLISH: 'en',
  TURK: 'tr', TURKISH: 'tr', TURKIYE: 'tr', TÜRK: 'tr', TÜRKIYE: 'tr', TÜRKİYE: 'tr', TÜRKÇE: 'tr',
  ARABIC: 'ar', ARAB: 'ar',
  FRANCE: 'fr', FRENCH: 'fr', FRANÇAIS: 'fr', FRANCAIS: 'fr',
  SPAIN: 'es', SPANISH: 'es', ESPAÑA: 'es', ESPANA: 'es', LATINO: 'es', ESPAÑOL: 'es',
  ITALIA: 'it', ITALY: 'it', ITALIAN: 'it', ITALIANO: 'it',
  POLSKA: 'pl', POLAND: 'pl', POLISH: 'pl',
  PORTUGAL: 'pt', BRASIL: 'pt', BRAZIL: 'pt',
  RUSSIA: 'ru', RUSSIAN: 'ru',
  INDIA: 'hi', HINDI: 'hi', INDIAN: 'hi',
  JAPAN: 'ja', JAPANESE: 'ja',
  KOREA: 'ko', KOREAN: 'ko',
  CHINA: 'zh', CHINESE: 'zh',
  NETHERLANDS: 'nl', NEDERLAND: 'nl', DUTCH: 'nl',
  ALBANIA: 'sq', SHQIP: 'sq', SHQIPTARE: 'sq',
  BALKAN: 'yu',
  GREECE: 'el', GREEK: 'el',
  ROMANIA: 'ro', ROMANIAN: 'ro',
  KURDISH: 'ku', KURDI: 'ku', KURDISTAN: 'ku',
  PERSIAN: 'fa', IRAN: 'fa', AFGHAN: 'fa',
  UKRAINE: 'uk', BULGARIA: 'bg', HUNGARY: 'hu',
  SWEDEN: 'sv', DENMARK: 'da', NORWAY: 'nb', FINLAND: 'fi',
  PAKISTAN: 'ur', VIETNAM: 'vi', THAILAND: 'th', PHILIPPINES: 'tl',
};

/** Display names in the language itself, so everyone recognises their language at once. */
// prettier-ignore
const NAMES: ReadonlyMap<string, string> = new Map([
  ['de', 'Deutsch'], ['en', 'English'], ['tr', 'Türkçe'], ['ar', 'العربية'], ['fr', 'Français'],
  ['es', 'Español'], ['it', 'Italiano'], ['nl', 'Nederlands'], ['pl', 'Polski'], ['pt', 'Português'],
  ['ru', 'Русский'], ['hi', 'हिन्दी'], ['ja', '日本語'], ['ko', '한국어'], ['zh', '中文'], ['sq', 'Shqip'],
  ['yu', 'Ex-YU / Balkan'], ['el', 'Ελληνικά'], ['ro', 'Română'], ['hu', 'Magyar'], ['cs', 'Čeština'],
  ['sv', 'Svenska'], ['da', 'Dansk'], ['nb', 'Norsk'], ['fi', 'Suomi'], ['fa', 'فارسی'], ['ku', 'Kurdî'],
  ['he', 'עברית'], ['uk', 'Українська'], ['bg', 'Български'], ['ur', 'اردو'], ['vi', 'Tiếng Việt'],
  ['th', 'ไทย'], ['tl', 'Filipino'], [ADULT, '18+'],
]);

const has = (o: Record<string, string>, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const code = (k: string): string | undefined => (has(CODES, k) ? CODES[k] : undefined);

const SPLIT = /[^\p{L}0-9]+/u;
// Tag at the start ("DE | Title", "[DE] Title", "DE: Title", "DE - Title") or at the end ("Title [DE]", "Title (GER)")
const TAG_START = /^\W*([A-Za-z]{2,4})\s*([|:\]]|[-–]\s)/;
const TAG_END = /[[(|]\s*([A-Za-z]{2,4})\s*[\])|]?\s*$/;
/** Abbreviations that are also English words ("IT – Welcome to Derry"): valid only with | : or brackets. */
const WORDLIKE = new Set(['IT', 'US', 'AT', 'UK', 'DE', 'ES']);
const DASH_TAG = /^\s*([A-Za-z]{2,4})\s*[-–]\s+/;

export const LangTagLogic = {
  UNKNOWN,
  ADULT,
  NO_LIVE,
  NO_VOD,
  PSEUDO: new Set([NO_LIVE, NO_VOD]) as ReadonlySet<string>,
  NAMES,

  /** Is an entry of this language and kind left out? */
  hides(hidden: ReadonlySet<string>, lang: string, kind: Kind): boolean {
    return hidden.has(lang) || hidden.has(kind === 'LIVE' ? NO_LIVE : NO_VOD);
  },

  name(c: string): string {
    return NAMES.get(c) ?? c.toUpperCase();
  },

  /** Language from a text or null: the first two words, the last word, then known language words. */
  detect(text: string): string | null {
    if (text.trim() === '') return null;
    const t = text
      .toUpperCase()
      .split(SPLIT)
      .filter((w) => w !== '');
    if (t.length === 0) return null;
    for (const w of t.slice(0, 2)) {
      const c = code(w);
      if (c) return c;
    }
    if (t.length > 1) {
      const c = code(t[t.length - 1]!);
      if (c) return c;
    }
    for (const w of t) if (has(WORDS, w)) return WORDS[w]!;
    return null;
  },

  /** Removes a dash tag at the start ("EN - Title" → "Title") so title and TMDB search are clean. */
  stripDashTag(name: string): string {
    const m = DASH_TAG.exec(name);
    if (!m) return name;
    const c = m[1]!.toUpperCase();
    return has(CODES, c) && !WORDLIKE.has(c) ? name.slice(m[0].length) : name;
  },

  /** Language from an explicit tag in the (uncleaned) movie or series title, otherwise null. */
  detectTagged(name: string): string | null {
    const s = TAG_START.exec(name);
    if (s) {
      const c = s[1]!.toUpperCase();
      const sep = s[2]!.trim();
      const dash = sep === '-' || sep === '–';
      if (!(dash && WORDLIKE.has(c)) && code(c)) return code(c)!;
    }
    const e = TAG_END.exec(name);
    if (e) {
      const c = code(e[1]!.toUpperCase());
      if (c) return c;
    }
    return null;
  },

  /**
   * Language of an entry: from the category first (reliable); for live channels otherwise from the
   * name, for movies and series only from an explicit tag in the original name.
   */
  of(group: string, title: string, live: boolean): string {
    if (ParentalLogic.isAdult(group, '')) return ADULT;
    return (
      LangTagLogic.detect(group) ??
      (live ? LangTagLogic.detect(title) : LangTagLogic.detectTagged(title)) ??
      UNKNOWN
    );
  },

  /** Hidden languages as stored text, and back. */
  encode(hidden: Iterable<string>): string {
    return [...hidden].sort().join(',');
  },
  decode(s: string | null): Set<string> {
    return new Set(
      (s ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter((x) => x !== ''),
    );
  },
};
