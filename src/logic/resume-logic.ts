/**
 * "Continue watching": when an episode or movie counts as watched, and the
 * progress per episode in compact text form. Port of Android `ResumeLogic`
 * (`EpisodeLogic.kt`, 1.4.8 `f4a0360`).
 */

/** Progress of an episode in seconds (Android `ResumeLogic.EpPos`). */
export interface EpPos {
  pos: number;
  dur: number;
}

const TWO_32 = 4294967296;

/** Kotlin `String.toIntOrNull()`: optional sign, digits, within Int. */
export function toIntOrNull(s: string): number | null {
  if (!/^[+-]?\d+$/.test(s)) return null;
  const n = Number(s);
  return n >= -2147483648 && n <= 2147483647 ? n : null;
}

export const ResumeLogic = {
  /** Only from 30 seconds on is a resume point worthwhile. */
  MIN_POS: 30_000,

  /** Watched: from 92 % or in the last 90 seconds (credits), provided at least half has played. */
  finished(posMs: number, durMs: number): boolean {
    return (
      durMs > 0 &&
      (posMs >= durMs * 0.92 || (durMs - posMs <= 90_000 && posMs >= Math.trunc(durMs / 2)))
    );
  },

  /**
   * Should the state be remembered? From 30 seconds or when watched to the end always. Shorter only
   * if there is already an entry for the same series and it concerns ANOTHER episode: whoever moves
   * on from episode 40 to 41 and 42 should land at 42 when coming back, not at 40.
   */
  shouldSave(
    hasOld: boolean,
    oldSeason: number,
    oldEp: number,
    season: number,
    ep: number,
    posMs: number,
    finished: boolean,
  ): boolean {
    if (finished || posMs > ResumeLogic.MIN_POS) return true;
    if (!hasOld) return false;
    return (season > 0 || ep > 0) && (oldSeason !== season || oldEp !== ep);
  },

  /** `EpPos.done`. */
  done(p: EpPos): boolean {
    return ResumeLogic.finished(p.pos * 1000, p.dur * 1000);
  },

  /** `EpPos.fraction`. */
  fraction(p: EpPos): number {
    return p.dur > 0 ? Math.min(Math.max(p.pos / p.dur, 0), 1) : 0;
  },

  /** Map key of an episode, the value of Android's Long `(season shl 32) or ep`. */
  key(season: number, ep: number): number {
    return season * TWO_32 + (ep >>> 0);
  },

  /** "s:e:pos:dur;…" (seconds). */
  encode(m: Map<number, EpPos>): string {
    const out: string[] = [];
    m.forEach((v, k) => {
      const s = Math.floor(k / TWO_32);
      out.push(`${s}:${(k - s * TWO_32) | 0}:${v.pos}:${v.dur}`);
    });
    return out.join(';');
  },

  /** Parses [encode]; broken parts are skipped. Keeps the stored order. */
  decode(s: string | null | undefined): Map<number, EpPos> {
    const out = new Map<number, EpPos>();
    if (!s || !s.trim()) return out;
    for (const part of s.split(';')) {
      const p = part.split(':');
      if (p.length !== 4) continue;
      const se = toIntOrNull(p[0]!);
      const e = toIntOrNull(p[1]!);
      if (se === null || e === null) continue;
      out.set(ResumeLogic.key(se, e), {
        pos: toIntOrNull(p[2]!) ?? 0,
        dur: toIntOrNull(p[3]!) ?? 0,
      });
    }
    return out;
  },

  /** Season and episode from "Title S1E3" (old entries without their own fields). */
  seasonEp(title: string): [number, number] | null {
    const m = /[Ss](\d{1,3})\s*[Ee](\d{1,4})\s*$/.exec(title);
    return m ? [Number(m[1]), Number(m[2])] : null;
  },
};
