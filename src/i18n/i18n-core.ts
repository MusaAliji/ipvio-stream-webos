/**
 * Translation core, ported from Android `I18nCore` (1.4.8, commit f4a0360).
 * Pure TypeScript: no DOM and no webOS APIs, so Vitest covers it.
 *
 * The German UI text is the key (ADR 0005). Unlike Android, the
 * per-language fallbacks (hr/sr → bs, every other empty → en) are already
 * baked into the generated `src/i18n/<code>.json` by `scripts/dict-to-json`,
 * so a registered dictionary is complete and the lookup here is the same for
 * every language.
 *
 * Lookup, in order: exact match; surrounding spaces and arrows (‹ ›) peeled off
 * and the core translated; placeholder patterns ({0} any text, {#0} a number),
 * longest first; composites joined by `·`; and `Name: Value`. A number is kept
 * as typed; any other placeholder value is itself translated. German (index 0)
 * and an empty string are returned unchanged. A text with no translation is
 * returned as the German original, as on Android, and (unlike Android) logged.
 * Results are memoised per language, as Android's `memo`.
 */

import { CODES, RTL_CODES, type LangCode } from './codes';

const PLACEHOLDER = /\{(#?)(\d)\}/g;
// Leading/trailing spaces and arrow characters are not part of the translated core.
const DECO = /^([‹›\s]*)([\s\S]*?)([\s‹›]*)$/;
const DOT = /\s*·\s*/g;
const MAX_DEPTH = 4;
// Android clears its memo past this size.
const MEMO_MAX = 6000;

interface Pattern {
  readonly re: RegExp;
  readonly value: string;
  /** Per capture group, whether its placeholder was numeric ({#0}). */
  readonly numeric: readonly boolean[];
}

interface Compiled {
  readonly exact: Map<string, string>;
  readonly patterns: readonly Pattern[];
  /** Translated results (misses included), so a text is looked up once. */
  readonly memo: Map<string, string>;
}

const dictionaries = new Map<LangCode, Compiled>();

/** Escapes a literal so it can sit inside a regular expression. */
function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Turns one German key (with placeholders) into a matcher for the whole string. */
function compilePattern(key: string, value: string): Pattern {
  // PLACEHOLDER is a shared global regex; reset its lastIndex so matchAll starts
  // at the beginning (compile() runs .test() first, which leaves lastIndex set).
  PLACEHOLDER.lastIndex = 0;
  let body = '';
  let last = 0;
  const numeric: boolean[] = [];
  for (const m of key.matchAll(PLACEHOLDER)) {
    body += escapeRegExp(key.slice(last, m.index));
    // [\s\S] instead of the `s` flag, which Chromium 53 lacks (Android: DOT_MATCHES_ALL).
    body += m[1] === '#' ? '([\\d.,:]+)' : '([\\s\\S]+?)';
    numeric.push(m[1] === '#');
    last = m.index + m[0].length;
  }
  body += escapeRegExp(key.slice(last));
  return { re: new RegExp(`^(?:${body})$`), value, numeric };
}

/** Compiles a resolved dictionary into an exact map and a pattern list. */
function compile(dict: Record<string, string>): Compiled {
  const exact = new Map<string, string>();
  const patterns: Pattern[] = [];
  for (const [key, value] of Object.entries(dict)) {
    PLACEHOLDER.lastIndex = 0;
    if (PLACEHOLDER.test(key)) patterns.push(compilePattern(key, value));
    else exact.set(key, value);
  }
  // Longest pattern first, so the most specific row wins (Android sorts the same way).
  patterns.sort((a, b) => b.re.source.length - a.re.source.length);
  return { exact, patterns, memo: new Map() };
}

/** Registers (or replaces) the resolved dictionary for a language code. */
export function register(code: LangCode, dict: Record<string, string>): void {
  dictionaries.set(code, compile(dict));
}

/** True once a dictionary has been registered for the code. */
export function isRegistered(code: LangCode): boolean {
  return dictionaries.has(code);
}

function lookup(text: string, dict: Compiled, depth: number): string | null {
  if (depth > MAX_DEPTH) return null;

  const exact = dict.exact.get(text);
  if (exact !== undefined) return exact;

  const deco = DECO.exec(text);
  if (deco) {
    const [, pre, core, suf] = deco as unknown as [string, string, string, string];
    if (core !== '' && (pre !== '' || suf !== '') && core !== text) {
      const inner = lookup(core, dict, depth + 1);
      if (inner !== null) return pre + inner + suf;
    }
  }

  for (const p of dict.patterns) {
    const m = p.re.exec(text);
    if (!m || m[0] !== text) continue;
    let out = p.value;
    for (let i = 0; i < m.length - 1; i++) {
      const group = m[i + 1] ?? '';
      const value = p.numeric[i] ? group : (lookup(group, dict, depth + 1) ?? group);
      out = out.split(`{${i}}`).join(value).split(`{#${i}}`).join(value);
    }
    return out;
  }

  // Composite "A · B · C": translate each part, keep the separators.
  const seps = [...text.matchAll(DOT)];
  if (seps.length > 0) {
    const segments: string[] = [];
    let last = 0;
    for (const m of seps) {
      segments.push(text.slice(last, m.index));
      last = m.index + m[0].length;
    }
    segments.push(text.slice(last));
    let any = false;
    const translated = segments.map((segment) => {
      const r = lookup(segment, dict, depth + 1);
      if (r !== null) {
        any = true;
        return r;
      }
      return segment;
    });
    if (any) {
      let out = translated[0]!;
      for (let i = 0; i < seps.length; i++) out += seps[i]![0] + translated[i + 1]!;
      return out;
    }
  }

  // "Name: Value": translate either side independently.
  const colon = text.indexOf(': ');
  if (colon > 0) {
    const left = lookup(text.slice(0, colon), dict, depth + 1);
    const right = lookup(text.slice(colon + 2), dict, depth + 1);
    if (left !== null || right !== null) {
      return (left ?? text.slice(0, colon)) + ': ' + (right ?? text.slice(colon + 2));
    }
  }

  return null;
}

/**
 * Translates [text] into the language at [index] in {@link CODES}. German
 * (index 0), an empty string and an out-of-range index return [text]
 * unchanged. A text with no row is returned as the German original and logged
 * when first looked up (the memo then answers repeats).
 */
export function translate(text: string, index: number): string {
  if (index <= 0 || index >= CODES.length || text === '') return text;
  const code = CODES[index]!;
  const dict = dictionaries.get(code);
  if (!dict) return text;
  const cached = dict.memo.get(text);
  if (cached !== undefined) return cached;
  let out = lookup(text, dict, 0);
  if (out === null) {
    // shortcut: logged again after a memo clear (past MEMO_MAX texts); keep a separate set if that gets noisy.
    console.warn(`i18n: no ${code} translation for "${text}"`);
    out = text;
  }
  if (dict.memo.size > MEMO_MAX) dict.memo.clear();
  dict.memo.set(text, out);
  return out;
}

/** Language index for a device language code (e.g. "tr"); unknown → English. */
export function indexForSystem(code: string): number {
  const i = (CODES as readonly string[]).indexOf(code.toLowerCase());
  return i >= 0 ? i : 1;
}

/**
 * Language index for the language setting (Android `Lang.index`): a blank
 * setting uses the device language [system], an unknown code is German.
 */
export function indexForSetting(setting: string, system: string): number {
  if (setting.trim() === '') return indexForSystem(system);
  return Math.max(0, (CODES as readonly string[]).indexOf(setting));
}

/** True when the language at [index] is written right-to-left (Arabic). */
export function isRtl(index: number): boolean {
  const code = CODES[index];
  return code !== undefined && RTL_CODES.includes(code);
}

/** `"rtl"` for a right-to-left language, else `"ltr"`. */
export function direction(index: number): 'rtl' | 'ltr' {
  return isRtl(index) ? 'rtl' : 'ltr';
}
