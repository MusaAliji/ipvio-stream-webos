/**
 * Converts the Android `Dict*.kt` dictionaries into one resolved map per
 * language, the German text as key (ADR 0005). This is the pure
 * part of `scripts/dict-to-json`; the CLI in `convert.mjs` reads the Android
 * files from disk and writes the JSON under `src/i18n/`.
 *
 * It mirrors `I18nCore.load` / `fill` / `applyColumns` of Android 1.4.8
 * (commit f4a0360): main blocks hold up to nine columns
 * (de ¦ en ¦ tr ¦ bs ¦ hr ¦ sr ¦ es ¦ fr ¦ it); nl, ar and pl are added as
 * two-column blocks (German ¦ translation). Empty cells fall back:
 * hr/sr to bs, every other language to en. A German text that appears in more
 * than one block is resolved from its last occurrence, as on Android.
 *
 * Placeholders ({0} any text, {#0} a number) stay in the text; the runtime
 * `i18n-core` turns keys that carry them into patterns. German needs no map
 * (it is the key itself), so no `de.json` is produced.
 */

import { CODES, type LangCode } from '../../src/i18n/codes.ts';

// Column index of a main-block row = language index in CODES.
const EN = CODES.indexOf('en');
const BS = CODES.indexOf('bs');
const HR = CODES.indexOf('hr');
const SR = CODES.indexOf('sr');

/**
 * Main blocks in the registration order of Android `Lang.register()`. Each row
 * is `de ¦ en ¦ tr ¦ bs ¦ hr ¦ sr ¦ es ¦ fr ¦ it`; later blocks win on a
 * duplicate German key.
 */
export const MAIN_ORDER = [
  'DictW',
  'DictA',
  'DictB',
  'DictC',
  'DictD',
  'DictE',
  'DictF',
  'DictG',
  'DictH',
  'DictI',
  'DictJ',
  'DictK',
  'DictL',
  'DictM',
  'DictN',
  'DictO',
  'DictP',
  'DictEn1',
  'DictEn2',
  'DictEn3',
  'DictPm',
] as const;

/**
 * Two-column blocks per language, in the registration order of
 * `Lang.register()`. A row is applied only if its German key is already known
 * from a main block and the translation is non-empty.
 */
export const COLUMN_ORDER: Readonly<Partial<Record<LangCode, readonly string[]>>> = {
  nl: ['DictNl1', 'DictNl2', 'DictNl3', 'DictNl4', 'DictNl5', 'DictNl6', 'DictEnNl', 'DictNlW'],
  ar: ['DictAr1', 'DictAr2', 'DictAr3', 'DictAr4', 'DictAr5', 'DictAr6', 'DictEnAr'],
  pl: [
    'DictPlW',
    'DictPl1',
    'DictPl2',
    'DictPl3',
    'DictPl4',
    'DictPl5',
    'DictPl6',
    'DictPl7',
    'DictPl8',
    'DictEnPl',
  ],
};

/** One resolved map (German key → text) per language code, without German. */
export type Dictionaries = Record<string, Record<string, string>>;

/** Pulls every `val Name = """ … """` block out of a Kotlin source file. */
export function extractBlocks(source: string): Record<string, string> {
  const blocks: Record<string, string> = {};
  const re = /val\s+(\w+)\s*=\s*"""([\s\S]*?)"""/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) blocks[m[1]!] = m[2]!;
  return blocks;
}

/** Trims a cell and turns the literal `\n` into a real line break, as `I18nCore.parts`. */
function cell(value: string): string {
  return value.trim().replace(/\\n/g, '\n');
}

/** Splits a dictionary line into its trimmed columns. */
export function parts(line: string): string[] {
  return line.split('¦').map(cell);
}

/** Lines of a block, split on any newline style. */
function lines(block: string): string[] {
  return block.split(/\r\n|\r|\n/);
}

/** A row holds data unless it is blank, a `#` comment or has no `¦` (Android's filter). */
function isDataLine(line: string): boolean {
  return line.trim() !== '' && !line.startsWith('#') && line.includes('¦');
}

/** First non-empty of the given cells, or `''` when all are empty. */
function firstNonEmpty(...values: (string | undefined)[]): string {
  for (const v of values) if (v) return v;
  return '';
}

/**
 * Value of a main-block row for the language at [index], mirroring
 * `I18nCore.fill`: en is its column (or the German key); hr/sr fall back to bs
 * then en; every other language falls back to en.
 */
function mainValue(cols: string[], index: number): string {
  const en = firstNonEmpty(cols[EN], cols[0]);
  if (index === EN) return en;
  if (index === HR || index === SR) return firstNonEmpty(cols[index], cols[BS], en);
  return firstNonEmpty(cols[index], en);
}

/**
 * Builds the resolved dictionaries from the raw Kotlin blocks (keyed by val
 * name, e.g. `DictA`). Throws when a block named in the registration order is
 * missing, so a renamed or dropped Android file fails the conversion loudly.
 */
export function buildDictionaries(blocks: Record<string, string>): Dictionaries {
  const out: Dictionaries = {};
  for (const code of CODES.slice(1)) out[code] = {};

  const block = (name: string): string => {
    const b = blocks[name];
    if (b === undefined)
      throw new Error(`dict-to-json: block ${name} not found in the Android source`);
    return b;
  };

  // Main blocks: every language gets a value (its own, or the en/bs fallback).
  for (const name of MAIN_ORDER) {
    for (const line of lines(block(name))) {
      if (!isDataLine(line)) continue;
      const cols = parts(line);
      const de = cols[0]!;
      if (de === '') continue;
      for (let i = 1; i < CODES.length; i++) out[CODES[i]!]![de] = mainValue(cols, i);
    }
  }

  // Two-column blocks override the English fallback for nl, ar and pl.
  for (const [code, names] of Object.entries(COLUMN_ORDER)) {
    const map = out[code]!;
    for (const name of names) {
      for (const line of lines(block(name))) {
        if (!isDataLine(line)) continue;
        const cols = parts(line);
        if (cols[1] === '') continue;
        const de = cols[0]!;
        if (Object.prototype.hasOwnProperty.call(map, de)) map[de] = cols[1]!;
      }
    }
  }

  return out;
}

/** Placeholder digits of a text, e.g. `"{0} von {#1}"` → `["0", "1"]`. */
export function placeholderDigits(text: string): string[] {
  return [...text.matchAll(/\{#?(\d)\}/g)].map((m) => m[1]!);
}

/** Symbols are drawn as icons, so dictionary text holds no emoji or pictographs (I18nCoreTest). */
function isPictograph(code: number): boolean {
  return (
    (code >= 0x2190 && code <= 0x21ff && code !== 0x2192 && code !== 0x2191 && code !== 0x2193) ||
    (code >= 0x2300 && code <= 0x23ff) ||
    (code >= 0x2460 && code <= 0x27bf) ||
    (code >= 0x2b00 && code <= 0x2bff) ||
    (code >= 0xff01 && code <= 0xff0f) ||
    (code >= 0xd800 && code <= 0xdfff) // a surrogate half: anything outside the BMP
  );
}

/** True when two placeholder lists hold the same digits, ignoring order and repeats. */
function sameDigits(a: string[], b: string[]): boolean {
  const set = new Set(a);
  return new Set(b).size === set.size && b.every((d) => set.has(d));
}

/**
 * Checks the raw Android blocks, as the Android tests do on the Kotlin source:
 * `I18nCoreTest.noEmojisInDictionaries`, `DictConsistencyTest` (placeholders
 * numbered once and present in every filled column; every main and wishbox key
 * has a Polish row) and `DictEn1Test` (every row has German and English, German
 * keys unique; here for DictEn1–3). Returns one line per problem, none when clean.
 */
export function checkBlocks(blocks: Record<string, string>): string[] {
  const problems: string[] = [];
  const rows = (name: string): string[] => lines(blocks[name] ?? '').filter(isDataLine);

  // Only DictA–DictI, as Android: later blocks contain ▲ ▼ ▶.
  for (const name of MAIN_ORDER.slice(MAIN_ORDER.indexOf('DictA'), MAIN_ORDER.indexOf('DictJ'))) {
    const text = blocks[name] ?? '';
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (isPictograph(code)) problems.push(`${name}: pictograph U+${code.toString(16)}`);
    }
  }

  const all = [...MAIN_ORDER, ...Object.values(COLUMN_ORDER).flat()];
  for (const name of all) {
    for (const line of rows(name)) {
      const [de = '', ...translations] = line.split('¦');
      const want = placeholderDigits(de);
      if (new Set(want).size !== want.length)
        problems.push(`${name}: duplicate placeholder: ${de}`);
      for (const t of translations) {
        if (t.trim() !== '' && !sameDigits(want, placeholderDigits(t)))
          problems.push(`${name}: placeholder missing: ${de} | ${t}`);
      }
    }
  }

  // Android checks the main blocks before DictP plus the wishbox (DictW).
  const polishKeys = new Set(
    (COLUMN_ORDER.pl ?? []).flatMap((name) => rows(name).map((line) => parts(line)[0])),
  );
  for (const name of MAIN_ORDER.slice(0, MAIN_ORDER.indexOf('DictP'))) {
    for (const line of rows(name)) {
      const de = parts(line)[0]!;
      if (!polishKeys.has(de)) problems.push(`${name}: no Polish row: ${de}`);
    }
  }

  for (const name of ['DictEn1', 'DictEn2', 'DictEn3']) {
    const seen = new Set<string>();
    for (const line of lines(blocks[name] ?? '')) {
      if (line.trim() === '') continue;
      const cols = line.split('¦');
      if (cols.length < 2 || cols[0]!.trim() === '' || cols[1]!.trim() === '')
        problems.push(`${name}: row without German¦English: ${line}`);
      if (seen.has(cols[0]!)) problems.push(`${name}: duplicate key: ${cols[0]}`);
      seen.add(cols[0]!);
    }
  }

  return problems;
}
