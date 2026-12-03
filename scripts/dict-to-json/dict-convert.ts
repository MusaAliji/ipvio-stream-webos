/**
 * Converts the Android `Dict*.kt` dictionaries into one resolved map per
 * language, the German text as key (ADR 0002 / ADR 0005). This is the pure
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

import { CODES } from '../../src/i18n/codes.ts';

export { CODES, NATIVE, RTL_CODES, type LangCode } from '../../src/i18n/codes.ts';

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
 * Two-column blocks per language index, in the registration order of
 * `Lang.register()`. A row is applied only if its German key is already known
 * from a main block and the translation is non-empty.
 */
export const COLUMN_ORDER: Readonly<Record<number, readonly string[]>> = {
  9: ['DictNl1', 'DictNl2', 'DictNl3', 'DictNl4', 'DictNl5', 'DictNl6', 'DictEnNl', 'DictNlW'],
  10: ['DictAr1', 'DictAr2', 'DictAr3', 'DictAr4', 'DictAr5', 'DictAr6', 'DictEnAr'],
  11: [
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

/** A line carries no data when it is blank, a `#` comment or has no separator. */
function isComment(line: string): boolean {
  return line.trim() === '' || line.startsWith('#');
}

/** First non-empty of the given cells, or `''` when all are empty. */
function firstNonEmpty(...values: (string | undefined)[]): string {
  for (const v of values) if (v) return v;
  return '';
}

/**
 * Value of a main-block row for language [li], mirroring `I18nCore.fill`:
 * en is column 1 (or the German key); hr/sr fall back to bs then en; every
 * other language falls back to en.
 */
function mainValue(cols: string[], li: number): string {
  const en = firstNonEmpty(cols[1], cols[0]);
  if (li === 1) return en;
  if (li === 4 || li === 5) return firstNonEmpty(cols[li], cols[3], en);
  return firstNonEmpty(cols[li], en);
}

/**
 * Builds the resolved dictionaries from the raw Kotlin blocks (keyed by val
 * name, e.g. `DictA`). Throws when a block named in the registration order is
 * missing, so a renamed or dropped Android file fails the conversion loudly.
 */
export function buildDictionaries(blocks: Record<string, string>): Dictionaries {
  const out: Dictionaries = {};
  for (let li = 1; li < CODES.length; li++) out[CODES[li]!] = {};

  const block = (name: string): string => {
    const b = blocks[name];
    if (b === undefined)
      throw new Error(`dict-to-json: block ${name} not found in the Android source`);
    return b;
  };

  // Main blocks: every language gets a value (its own, or the en/bs fallback).
  for (const name of MAIN_ORDER) {
    for (const line of lines(block(name))) {
      if (isComment(line) || !line.includes('¦')) continue;
      const cols = parts(line);
      const de = cols[0]!;
      if (de === '') continue;
      for (let li = 1; li < CODES.length; li++) out[CODES[li]!]![de] = mainValue(cols, li);
    }
  }

  // Two-column blocks override the English fallback for nl, ar and pl.
  for (const li of [9, 10, 11]) {
    const map = out[CODES[li]!]!;
    for (const name of COLUMN_ORDER[li]!) {
      for (const line of lines(block(name))) {
        if (isComment(line)) continue;
        const cols = parts(line);
        if (cols.length < 2 || cols[1] === '') continue;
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
