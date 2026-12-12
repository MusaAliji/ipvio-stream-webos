import type { Item } from './models';
import { toIntOrNull } from './resume-logic';

/**
 * Film and series information from the provider's own Xtream API (player_api.php), used when no
 * TMDB key is set or TMDB does not know a title: Android `ProviderLogic.kt` (1.4.8 `f4a0360`).
 * `sameName` needs `MatchLogic` and comes with the metadata (T-029), as does the fetching
 * (`ProviderInfo.kt`).
 */

/** Account as it stands in the address (not decoded). */
export interface ProviderAcct {
  host: string;
  user: string;
  pass: string;
}

export interface ProviderInfo {
  plot: string | null;
  cover: string | null;
  backdrop: string | null;
  rating: number | null;
  genres: string[];
  year: string | null;
  runtime: number | null;
  trailer: string | null;
}

const MOVIE = /^(https?:\/\/[^/]+)\/movie\/([^/]+)\/([^/]+)\/(\d+)(?:\.\w+)?(?:\?.*)?$/;
const SERIES = /^(https?:\/\/[^/]+)\/series\/([^/]+)\/([^/]+)\/(\d+)(?:\.\w+)?(?:\?.*)?$/;
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const YT_URL = /(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/;
const YEAR = /(?:19|20)\d{2}/;
const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/** Kotlin `toDoubleOrNull` for the decimal texts providers send. */
const toDoubleOrNull = (s: string) => (DECIMAL.test(s) ? Number(s) : null);

export const ProviderLogic = {
  /** Account and film id from a film address, or null if it is not an Xtream film address. */
  movieRef(url: string): [ProviderAcct, string] | null {
    const m = MOVIE.exec(url);
    return m ? [{ host: m[1]!, user: m[2]!, pass: m[3]! }, m[4]!] : null;
  },

  /** Account of a series, from its first episode address (or the series address itself). */
  seriesAcct(i: Item): ProviderAcct | null {
    const m = SERIES.exec(i.episodes[0]?.url ?? i.url);
    return m ? { host: m[1]!, user: m[2]!, pass: m[3]! } : null;
  },

  supports(i: Item): boolean {
    if (i.kind === 'MOVIE') return ProviderLogic.movieRef(i.url) !== null;
    if (i.kind === 'SERIES') return ProviderLogic.seriesAcct(i) !== null;
    return false;
  },

  apiUrl(a: ProviderAcct, action: string, extra = ''): string {
    return `${a.host}/player_api.php?username=${a.user}&password=${a.pass}&action=${action}${extra}`;
  },

  /** Empty, "null" and "N/A" count as missing. */
  clean(s: string | null | undefined): string | null {
    const t = s?.trim();
    if (!t) return null;
    const l = t.toLowerCase();
    return l === 'null' || l === 'n/a' ? null : t;
  },

  /** Rating on a 0–10 scale from "rating" or, if that is empty or 0, "rating_5based". */
  ratingOf(rating: string | null | undefined, rating5: string | null | undefined): number | null {
    const num = (s: string | null | undefined) => {
      const c = ProviderLogic.clean(s);
      return c === null ? null : toDoubleOrNull(c.replace(/,/g, '.'));
    };
    const r = num(rating);
    if (r !== null && r > 0) return Math.min(r, 10);
    const r5 = num(rating5);
    return r5 !== null && r5 > 0 ? Math.min(r5 * 2, 10) : null;
  },

  /** Running time in minutes from seconds, "HH:MM:SS" or minutes. */
  minutes(
    secs: string | null | undefined,
    duration: string | null | undefined,
    runMin: string | null | undefined,
  ): number | null {
    const s = ProviderLogic.clean(secs);
    const sv = s === null ? null : toDoubleOrNull(s);
    if (sv !== null && sv > 0) return Math.max(1, Math.trunc(sv / 60));
    const d = ProviderLogic.clean(duration);
    if (d !== null) {
      const p = d
        .split(':')
        .map((x) => toIntOrNull(x.trim()))
        .filter((x): x is number => x !== null);
      // Like Android, "MM:SS" is read as hours and minutes too
      if (p.length === 3 || p.length === 2) {
        const m = p[0]! * 60 + p[1]!;
        if (m > 0) return m;
      }
    }
    const r = ProviderLogic.clean(runMin);
    const rv = r === null ? null : toIntOrNull(r);
    return rv !== null && rv > 0 ? rv : null;
  },

  genres(s: string | null | undefined): string[] {
    const c = ProviderLogic.clean(s);
    if (c === null) return [];
    const out = [...new Set(c.split(/[,/|]/).map((x) => x.trim()))].filter((x) => x !== '');
    return out.slice(0, 6);
  },

  /** YouTube video id from an id or a YouTube address, else null. */
  youtubeId(s: string | null | undefined): string | null {
    const t = ProviderLogic.clean(s);
    if (t === null) return null;
    if (YT_ID.test(t)) return t;
    return YT_URL.exec(t)?.[1] ?? null;
  },

  year(s: string | null | undefined): string | null {
    const c = ProviderLogic.clean(s);
    return c === null ? null : (YEAR.exec(c)?.[0] ?? null);
  },

  isEmpty(i: ProviderInfo): boolean {
    return (
      i.plot === null &&
      i.cover === null &&
      i.backdrop === null &&
      i.rating === null &&
      i.genres.length === 0 &&
      i.trailer === null
    );
  },

  /** [ProviderInfo] from the provider's text fields (keys as Xtream sends them). */
  infoOf(
    f: ReadonlyMap<string, string>,
    backdrop: string | null,
    coverKeys: string[],
  ): ProviderInfo {
    const c = (k: string) => ProviderLogic.clean(f.get(k));
    const cover = coverKeys.map(c).find((x) => x !== null) ?? null;
    const back = ProviderLogic.clean(backdrop);
    const y = ProviderLogic.year;
    return {
      plot: c('plot') ?? c('description'),
      cover: cover?.startsWith('http') ? cover : null,
      backdrop: back?.startsWith('http') ? back : null,
      rating: ProviderLogic.ratingOf(f.get('rating'), f.get('rating_5based')),
      genres: ProviderLogic.genres(f.get('genre')),
      year:
        y(f.get('releasedate')) ??
        y(f.get('releaseDate')) ??
        y(f.get('release_date')) ??
        y(f.get('year')),
      runtime: ProviderLogic.minutes(
        f.get('duration_secs'),
        f.get('duration'),
        f.get('episode_run_time'),
      ),
      trailer: ProviderLogic.youtubeId(f.get('youtube_trailer')),
    };
  },
};
