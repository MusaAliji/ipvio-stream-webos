/**
 * Rules around playback, port of Android `PlaybackLogic.kt` (1.4.8 `f4a0360`):
 * which variant among several qualities, when to fall back to a smaller one,
 * subtitle automation, broken links, skip-segment plausibility.
 */

type Quality = string | null | undefined;

export const QualityLogic = {
  /** Setting "Quality with several sources" (Android wording; each source is a variant). */
  AUTO: 0,
  HIGHEST: 1,
  MAX_FHD: 2,
  MAX_HD: 3,

  /** Rank of a variant: 4K = 4, FHD = 3, HD = 2, otherwise (SD/unknown) = 1. */
  rank(q: Quality): number {
    if (q === '4K') return 4;
    if (q === 'FHD' || q === '2K') return 3;
    return q === 'HD' ? 2 : 1;
  },

  /** What this device handles well: 4K only with a 4K screen and a 4K (HEVC) hardware decoder. `learnedCap` 0 = none. */
  deviceMax(displayHeight: number, hevc4k: boolean, learnedCap: number): number {
    const disp =
      displayHeight <= 0
        ? 3 // unknown: Full HD
        : displayHeight >= 2000
          ? 4
          : displayHeight >= 1000
            ? 3
            : displayHeight >= 700
              ? 2
              : 1;
    let m = disp >= 4 && !hevc4k ? 3 : disp;
    if (learnedCap >= 1 && learnedCap <= 3) m = Math.min(m, learnedCap);
    return m;
  },

  /** Highest rank the automatic mode chooses. */
  cap(pref: number, deviceMax: number): number {
    if (pref === QualityLogic.HIGHEST) return 4;
    if (pref === QualityLogic.MAX_FHD) return 3;
    if (pref === QualityLogic.MAX_HD) return 2;
    return deviceMax;
  },

  /** Best up to the limit first, descending; variants above the limit last, smallest of them first. */
  order(qs: Quality[], cap: number): number[] {
    const key = (i: number): [number, number] => {
      const r = QualityLogic.rank(qs[i]);
      return r <= cap ? [0, -r] : [1, r];
    };
    // Index as last key: Chromium 53's sort is not stable, Kotlin's sortedWith is.
    return qs
      .map((_, i) => i)
      .sort((a, b) => {
        const [a0, a1] = key(a);
        const [b0, b1] = key(b);
        return a0 - b0 || a1 - b1 || a - b;
      });
  },

  /**
   * Fallback variant: not yet tried, never a larger quality. Stutter (`sameFirst`
   * false): next smaller, else an equally good one. Error (`sameFirst` true):
   * equally good first, else the next smaller. null = none left.
   */
  fallback(qs: Quality[], current: number, tried: Set<number>, sameFirst = false): number | null {
    const cr = QualityLogic.rank(qs[current]);
    let lower: number | null = null;
    let same: number | null = null;
    qs.forEach((q, i) => {
      if (tried.has(i) || i === current) return;
      const r = QualityLogic.rank(q);
      if (r < cr && (lower === null || r > QualityLogic.rank(qs[lower]))) lower = i;
      if (r === cr && same === null) same = i;
    });
    return sameFirst ? (same ?? lower) : (lower ?? same);
  },
};

/** Stutter: several rebuffering pauses shortly after one another (not caused by seeking). */
export const StallLogic = {
  WINDOW: 120_000,
  COUNT: 3,

  /** New list of pause times (only those within the window). */
  add(stalls: number[], now: number): number[] {
    return [...stalls.filter((t) => now - t < StallLogic.WINDOW), now];
  },

  /** Fall back to a smaller variant? */
  tooMany(stalls: number[], now: number): boolean {
    return stalls.filter((t) => now - t < StallLogic.WINDOW).length >= StallLogic.COUNT;
  },
};

const ISO3: Record<string, string> = {
  ger: 'de', deu: 'de', eng: 'en', tur: 'tr', hrv: 'hr', scr: 'hr', srp: 'sr', scc: 'sr',
  bos: 'bs', fre: 'fr', fra: 'fr', spa: 'es', ita: 'it', jpn: 'ja', kor: 'ko', por: 'pt',
  rus: 'ru', pol: 'pl', ara: 'ar', dut: 'nl', nld: 'nl', chi: 'zh', zho: 'zh', hin: 'hi',
  gre: 'el', ell: 'el', alb: 'sq', sqi: 'sq', rum: 'ro', ron: 'ro', hun: 'hu', cze: 'cs', ces: 'cs',
}; // prettier-ignore

const LABEL_LANG: Record<string, string> = {
  deutsch: 'de', german: 'de', ger: 'de', deu: 'de', de: 'de',
  english: 'en', englisch: 'en', eng: 'en', en: 'en',
  japanese: 'ja', japanisch: 'ja', jpn: 'ja', jap: 'ja', ja: 'ja',
  french: 'fr', 'französisch': 'fr', franzosisch: 'fr', fra: 'fr', fre: 'fr', fr: 'fr',
  spanish: 'es', spanisch: 'es', spa: 'es', es: 'es',
  italian: 'it', italienisch: 'it', ita: 'it', it: 'it',
  turkish: 'tr', 'türkisch': 'tr', turkisch: 'tr', tur: 'tr', tr: 'tr',
  korean: 'ko', koreanisch: 'ko', kor: 'ko', ko: 'ko',
  russian: 'ru', russisch: 'ru', rus: 'ru', ru: 'ru',
  croatian: 'hr', kroatisch: 'hr', hrv: 'hr', hr: 'hr',
  serbian: 'sr', serbisch: 'sr', srp: 'sr', sr: 'sr',
  bosnian: 'bs', bosnisch: 'bs', bos: 'bs', bs: 'bs',
  polish: 'pl', polnisch: 'pl', pol: 'pl', pl: 'pl',
  arabic: 'ar', arabisch: 'ar', ara: 'ar', ar: 'ar',
}; // prettier-ignore

const own = (m: Record<string, string>, k: string): string | undefined =>
  Object.prototype.hasOwnProperty.call(m, k) ? m[k] : undefined;

/** Subtitle automation and language codes. */
export const TrackLogic = {
  SUB_OFF: 0,
  SUB_ALWAYS: 1,
  /** Only if the audio is not in a language the person understands. */
  SUB_FOREIGN: 2,

  /** "ger", "de-DE", "DE" → "de". Unknown/"und" → null. */
  norm(code: string | null | undefined): string | null {
    if (code == null) return null;
    const c = code.trim().toLowerCase().split('-')[0]!.split('_')[0]!;
    if (c === '' || c === 'und' || c === 'mul' || c === 'zxx') return null;
    return own(ISO3, c) ?? c;
  },

  /** Language of a track: from the code, for "und"/empty from the label ("Deutsch 5.1", "German AC3"). */
  guess(language: string | null | undefined, label: string | null | undefined): string | null {
    const n = TrackLogic.norm(language);
    if (n !== null) return n;
    if (label == null) return null;
    for (const w of label.toLowerCase().split(/[^a-zäöüß]+/)) {
      const l = own(LABEL_LANG, w);
      if (l !== undefined) return l;
    }
    return null;
  },

  /** Preferred audio languages: remembered choice for this title, then first and second language. */
  audioPrefs(primary: string, secondary: string, remembered: string | null): string[] {
    const all = [TrackLogic.norm(remembered), TrackLogic.norm(primary), TrackLogic.norm(secondary)];
    return all.filter((l, i): l is string => l !== null && all.indexOf(l) === i);
  },

  /** Should subtitles be on? `audio` = language of the chosen audio track. */
  subsWanted(mode: number, audio: string | null, subLang: string, primaryAudio: string): boolean {
    if (mode === TrackLogic.SUB_OFF) return false;
    if (mode === TrackLogic.SUB_ALWAYS) return true;
    const a = TrackLogic.norm(audio);
    // Language unknown: better show nothing
    return a !== null && a !== TrackLogic.norm(subLang) && a !== TrackLogic.norm(primaryAudio);
  },

  /** Remembered track choice per title: "audio|subtitle", subtitle "-" = off. */
  encode(audio: string | null, text: string | null): string {
    return (audio ?? '') + '|' + (text ?? '-');
  },

  decode(s: string | null | undefined): [string | null, string | null] | null {
    if (s == null || s.trim() === '' || !s.includes('|')) return null;
    const i = s.indexOf('|');
    const a = s.slice(0, i);
    const t = s.slice(i + 1);
    return [a.trim() === '' ? null : a, t === '-' || t.trim() === '' ? null : t];
  },
};

const INT = /^[+-]?\d+$/;

/** Broken links: when an address counts as broken. */
export const DeadLinkLogic = {
  /** Broken at once on "no longer exists" (404/410), otherwise after two failed attempts. */
  dead(fails: number, permanent: boolean): boolean {
    return permanent || fails >= 2;
  },

  /** Does this error count against the address? Not for access/limit/server problems, decoder problems or offline. */
  counts(status: number, decoderProblem: boolean, online: boolean): boolean {
    if (!online || decoderProblem) return false;
    if ([401, 403, 429, 458, 509].includes(status)) return false;
    return !(status >= 500 && status <= 599);
  },

  permanent(status: number): boolean {
    return status === 404 || status === 410;
  },

  /** "fails|time|permanent" */
  encode(fails: number, ts: number, perm: boolean): string {
    return `${fails}|${ts}|${perm ? 1 : 0}`;
  },

  decode(s: string | null | undefined): [number, number, boolean] | null {
    const p = s?.split('|');
    if (p?.length !== 3 || !INT.test(p[0]!)) return null;
    return [Number(p[0]), INT.test(p[1]!) ? Number(p[1]) : 0, p[2] === '1'];
  },
};

/**
 * Plausibility of TheIntroDB skip times. Returns the cleaned [start, end] in ms
 * or null. `start`/`end` null = missing; `dur` 0 = unknown.
 */
export const SegLogic = {
  INTRO: 0,
  RECAP: 1,
  CREDITS: 2,

  clean(
    kind: number,
    start: number | null,
    end: number | null,
    dur: number,
  ): [number, number] | null {
    // Android uses Long.MAX_VALUE / 4 as "no end"; any huge finite value behaves the same.
    const d = dur > 0 ? dur : Number.MAX_SAFE_INTEGER;
    if (kind === SegLogic.INTRO || kind === SegLogic.RECAP) {
      // Intro/recap need an end (otherwise the button would reach the end of the episode)
      if (end === null) return null;
      const s = start ?? 0;
      const len = end - s;
      if (len < 5_000 || len > (kind === SegLogic.INTRO ? 180_000 : 240_000)) return null;
      if (end > d + 5_000) return null;
      // Intro at most in the first half, recap in the first third
      if (dur > 0 && s > dur * (kind === SegLogic.INTRO ? 0.5 : 0.35)) return null;
      return [s, Math.min(end, d)];
    }
    if (kind === SegLogic.CREDITS) {
      if (start === null) return null;
      const e = end ?? d;
      if (e - start < 5_000) return null;
      // Credits only in the last quarter
      if (dur > 0 && (start < dur * 0.75 || start >= dur)) return null;
      return [start, Math.min(e, d)];
    }
    return null;
  },
};
