import { LangTagLogic } from './lang-tag-logic';

/**
 * Rules for loading large playlists, Android `LoadLogic.kt` (1.4.8 `f4a0360`): memory estimate,
 * language preselection, the remembered load job and download completeness.
 *
 * Not ported: resuming an interrupted download (`resumeHeaders`, `resumeAction`, `PartInfo`), as
 * webOS parses while downloading and starts again from zero (PARITY); `retriesSequentially`
 * comes with the Xtream source (T-021).
 */

const UNKNOWN = LangTagLogic.UNKNOWN;

/** Share of the JS heap the playlist may use at most (rest: UI, images, player, metadata). */
const SHARE = 0.4;
/**
 * JS heap per byte of the list. Android measured 0.65 (283,000 titles, 230 MB, compact episodes);
 * the 55UR80 needs 1.67 to 2.26 for parsed lists, so webOS uses the worst measured value
 * (maintainer, T-020; docs/PARITY.md).
 */
const FACTOR = 2.3;

const RUNNING = 'run';
const FAILED = 'fail';
/** From this many interrupted attempts on, loading is no longer continued automatically. */
const MAX_AUTO = 3;

/** A playlist being added, stored before the download so a crash or power loss loses nothing. */
export interface Pending {
  url: string;
  state: string;
  attempts: number;
  msg: string | null;
}

// Java `URLEncoder`/`URLDecoder` (form encoding), so the stored text matches Android.
const formEncode = (s: string) =>
  encodeURIComponent(s)
    .replace(/[!'()~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, '+');
const formDecode = (s: string) => decodeURIComponent(s.replace(/\+/g, ' '));

/** "key=value" per line, values encoded; null values left out. */
function kv(pairs: [string, string | null][]): string {
  return pairs
    .filter((p): p is [string, string] => p[1] !== null)
    .map(([k, v]) => k + '=' + formEncode(v))
    .join('\n');
}

function unkv(s: string | null): Map<string, string> | null {
  if (s === null || s.trim() === '') return null;
  try {
    const out = new Map<string, string>();
    for (const l of s.split('\n')) {
      const i = l.indexOf('=');
      if (i > 0) out.set(l.slice(0, i), formDecode(l.slice(i + 1)));
    }
    return out;
  } catch {
    return null;
  }
}

/** Kotlin `toIntOrNull`. */
const intOrNull = (s: string | undefined): number | null =>
  s !== undefined && /^[+-]?\d{1,10}$/.test(s) && Math.abs(Number(s)) <= 0x7fffffff
    ? Number(s)
    : null;

function estimate(bytes: ReadonlyMap<string, number>, hidden: ReadonlySet<string>): number {
  let sum = 0;
  for (const [k, v] of bytes) if (!hidden.has(k)) sum += v;
  return sum;
}

const minus = (a: Iterable<string>, b: ReadonlySet<string>) =>
  new Set([...a].filter((x) => !b.has(x)));

export const LoadLogic = {
  SHARE,
  FACTOR,
  RUNNING,
  FAILED,
  MAX_AUTO,

  /** How many bytes of playlist fit in memory. */
  budget(maxHeap: number): number {
    return Math.trunc((maxHeap * SHARE) / FACTOR);
  },

  /** Bytes of the list in the shown languages. */
  estimate,

  /** Does the selection fit? Without data (old caches): yes. */
  fits(bytes: ReadonlyMap<string, number>, hidden: ReadonlySet<string>, budget: number): boolean {
    return bytes.size === 0 || estimate(bytes, hidden) <= budget;
  },

  /**
   * Preselection for very large lists: the app's language, plus "no tag" if both fit. If the app
   * language is missing, the largest language that fits alone. Result = shown languages.
   */
  preselect(
    counts: ReadonlyMap<string, number>,
    bytes: ReadonlyMap<string, number>,
    appLang: string,
    budget: number,
  ): Set<string> {
    const all = [...counts.keys()];
    const fitsShown = (s: ReadonlySet<string>) => estimate(bytes, minus(all, s)) <= budget;
    if (counts.has(appLang)) {
      const withUnknown = new Set([appLang, UNKNOWN].filter((x) => counts.has(x)));
      return withUnknown.size > 1 && fitsShown(withUnknown) ? withUnknown : new Set([appLang]);
    }
    let best: [string, number] | null = null;
    for (const e of counts) {
      if (e[0] !== UNKNOWN && fitsShown(new Set([e[0]])) && (best === null || e[1] > best[1]))
        best = e;
    }
    return best ? new Set([best[0]]) : new Set();
  },

  /** Device language (ISO) → abbreviation of the language filters. */
  langCodeOf(system: string): string {
    const l = system.toLowerCase();
    if (['bs', 'hr', 'sr', 'sl', 'mk', 'sh', 'cnr'].includes(l)) return 'yu';
    if (['no', 'nn', 'nb'].includes(l)) return 'nb';
    if (l === 'iw' || l === 'he') return 'he';
    if (l === 'fil' || l === 'tl') return 'tl';
    if (l === 'sk' || l === 'cs') return 'cs';
    return l;
  },

  /**
   * Preselection of the language question: the device language if the list has titles in it,
   * otherwise English; untagged titles and the adult bucket always when present.
   */
  systemPreselect(counts: ReadonlyMap<string, number>, systemLang: string): Set<string> {
    const c = LoadLogic.langCodeOf(systemLang);
    const out = new Set<string>();
    if ((counts.get(c) ?? 0) > 0) out.add(c);
    else if ((counts.get('en') ?? 0) > 0) out.add('en');
    for (const a of [UNKNOWN, LangTagLogic.ADULT]) if ((counts.get(a) ?? 0) > 0) out.add(a);
    return out;
  },

  // ---------------------------------------------------------------- remembered load job

  /** Ended in the middle of loading last time (crash, power loss, app closed). */
  interrupted(p: Pending): boolean {
    return p.state === RUNNING;
  },

  autoResume(p: Pending): boolean {
    return p.state === RUNNING && p.attempts < MAX_AUTO;
  },

  encodePending(p: Pending): string {
    return kv([
      ['url', p.url],
      ['s', p.state],
      ['a', String(p.attempts)],
      ['m', p.msg],
    ]);
  },

  decodePending(s: string | null): Pending | null {
    const o = unkv(s);
    const url = o?.get('url');
    if (!o || url === undefined || url.trim() === '') return null;
    return {
      url,
      state: o.get('s') ?? RUNNING,
      attempts: intOrNull(o.get('a')) ?? 1,
      msg: o.get('m') ?? null,
    };
  },

  /** New attempt: started by hand counts from 1, continued automatically keeps counting. */
  started(prev: Pending | null, url: string, resumed: boolean): Pending {
    const attempts = resumed && prev?.url === url ? prev.attempts + 1 : 1;
    return { url, state: RUNNING, attempts, msg: null };
  },

  /** Xtream access from a get.php address (to prefill the form), otherwise null. */
  xtreamParts(url: string): [string, string, string] | null {
    const m = /^(https?:\/\/[^/?#]+)\/get\.php\?(.*)$/.exec(url.trim());
    if (!m) return null;
    const q = new Map<string, string>();
    try {
      for (const p of m[2]!.split('&')) {
        const i = p.indexOf('=');
        if (i > 0) q.set(p.slice(0, i), formDecode(p.slice(i + 1)));
      }
    } catch {
      return null;
    }
    const user = q.get('username');
    const pass = q.get('password');
    return user === undefined || pass === undefined ? null : [m[1]!, user, pass];
  },

  // ---------------------------------------------------------------- completeness of a download

  /**
   * End of a list whose size the server did not send: does it look cut off? Cut = the last line
   * is a tag, or the text does not end with a line break and the last line is no address.
   */
  tailLooksCut(tail: string): boolean {
    const lines = tail.split('\n').map((l) => l.replace(/^[\r \t]+|[\r \t]+$/g, ''));
    let last: string | undefined;
    for (let i = lines.length - 1; i >= 0 && last === undefined; i--)
      if (lines[i] !== '') last = lines[i];
    if (last === undefined) return false;
    if (last.startsWith('#')) return !last.startsWith('#EXTM3U');
    const endsWithBreak = tail.endsWith('\n') || tail.endsWith('\r');
    return !endsWithBreak && !last.includes('://');
  },

  /** Category of an #EXTINF line (value of group-title), null if there is none. */
  groupTitle(line: string): string | null {
    const at = line.indexOf('group-title="');
    if (at < 0) return null;
    const from = at + 13;
    const end = line.indexOf('"', from);
    return end < 0 ? null : line.slice(from, end);
  },

  /** Category names compared without case and surrounding spaces. */
  normGroup(name: string): string {
    return name.replace(/"/g, "'").trim().toLowerCase();
  },

  /**
   * Xtream: are most of the provider's live categories missing from the list? Less than half
   * found counts as missing; with fewer than 5 categories nothing is decided.
   */
  missingCategories(api: Iterable<string>, found: ReadonlySet<string>): boolean {
    const names = new Set([...api].map((n) => LoadLogic.normGroup(n)).filter((n) => n !== ''));
    if (names.size < 5) return false;
    let hit = 0;
    for (const n of names) if (found.has(n)) hit++;
    return hit * 2 < names.size;
  },
};

const QUOTES_AFTER = 5 * 60_000;
const SARCASM_AFTER = 10 * 60_000;
const HINT_AFTER = 15 * 60_000;
/** How long a saying stays on screen. */
const ROTATE = 15_000;

/**
 * Entertainment during very long loading (deliberately English on Android too): quotes from
 * 5 minutes, sarcasm from 10, the language selection hint from 15. Android `LoadFun`.
 */
export const LoadFun = {
  QUOTES_AFTER,
  SARCASM_AFTER,
  HINT_AFTER,
  ROTATE,
  QUOTES: [
    ["Rome wasn't built in a day.", 'Proverb'],
    ['Adopt the pace of nature: her secret is patience.', 'Ralph Waldo Emerson'],
    ['The two most powerful warriors are patience and time.', 'Leo Tolstoy'],
    ['He that can have patience can have what he will.', 'Benjamin Franklin'],
    ['It does not matter how slowly you go as long as you do not stop.', 'Confucius'],
    ['Slow and steady wins the race.', 'Aesop'],
    ['Patience and fortitude conquer all things.', 'Ralph Waldo Emerson'],
    ['Have patience. All things are difficult before they become easy.', 'Saadi'],
    ['All good things come to those who wait.', 'Proverb'],
  ] as [string, string][],
  SARCASM: [
    'Seriously, how many titles do they have?',
    'Still loading. Your provider apparently owns every movie ever made.',
    'At this point the playlist needs its own zip code.',
    'Somewhere a server is sweating. Probably yours.',
    'You could have watched a whole episode by now. Just saying.',
    'Your provider called. They want to know why you need all of this.',
    "This isn't a playlist anymore. It's a lifestyle.",
    'Grab a snack. Actually, grab two.',
    'Have you tried turning your patience off and on again?',
    'Counting titles… we ran out of fingers a while ago.',
  ],

  /** 0 = nothing, 1 = quotes, 2 = sarcasm, 3 = also the language selection hint. */
  stage(elapsedMs: number): number {
    if (elapsedMs >= HINT_AFTER) return 3;
    if (elapsedMs >= SARCASM_AFTER) return 2;
    if (elapsedMs >= QUOTES_AFTER) return 1;
    return 0;
  },

  /** The saying for this moment (text, author or null), changing every [ROTATE] ms; null before 5 minutes. */
  line(elapsedMs: number): [string, string | null] | null {
    const s = LoadFun.stage(elapsedMs);
    if (s === 0) return null;
    if (s === 1)
      return LoadFun.QUOTES[
        Math.floor((elapsedMs - QUOTES_AFTER) / ROTATE) % LoadFun.QUOTES.length
      ]!;
    return [
      LoadFun.SARCASM[Math.floor((elapsedMs - SARCASM_AFTER) / ROTATE) % LoadFun.SARCASM.length]!,
      null,
    ];
  },
};
