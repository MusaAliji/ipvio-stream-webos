import { type CatchupInfo, CatchupLogic } from '../logic/catchup-logic';
import { LangTagLogic } from '../logic/lang-tag-logic';
import { LiveUrlLogic } from '../logic/live-url-logic';
import {
  type Episode,
  epTitle,
  item,
  type Item,
  type Kind,
  type ParsedPlaylist,
  type PlaylistScan,
  StringPool,
  type Variant,
} from '../logic/models';
import { QualityLogic } from '../logic/playback-logic';
import { TitleText } from '../logic/title-text';
import { seriesId, urlId } from './item-id';
import type { PlaylistParser } from './playlist-store';

/**
 * The M3U parser, Android `M3uParser` in `Models.kt` (1.4.8 `f4a0360`). It takes the list line
 * by line (from [LinePump] while it downloads), so the whole list is never one string. Hidden
 * languages are only counted, never built: a list with 800,000 entries needs only as much memory
 * as the chosen languages.
 *
 * Item ids are Android's (ADR 0004): Java `String.hashCode()` of the address for movies and
 * channels, `s_` + the cleaned lower-case name for series.
 *
 * Episodes are plain arrays, not Android's compact `EpisodeTable` (maintainer, T-020).
 */

/*
 * Android runs these on ICU, where `\s` is Unicode white space (JavaScript's `\s` is the same but
 * for U+FEFF and U+0085) and `\b` is a Unicode word boundary: a word character is
 * [WORD] (developer.android.com, `Pattern`). JavaScript's `\b` is ASCII only, so the words below
 * are searched without it and their neighbours checked with [WORD] ([bounded]). One class only:
 * Babel lowers `\p{…}` for Chromium 53 into a large character class.
 */
const WORD = /[\p{Alphabetic}\p{M}\p{Nd}\p{Pc}\p{Join_Control}]/u;
// Episode up to 4 digits: anime like One Piece have over 1,000 episodes
const SE = /^(.*?)[\s._-]*[Ss](\d{1,2})[\s._-]*[Ee](\d{1,4})/;
const YEAR = /[([]((?:19|20)\d{2})[)\]]/;
const PREFIX = /^\s*[A-Za-z]{2,3}\s*[|:]\s*/;
const LANG = /^\s*([A-Za-z]{2,3})\s*[|:]/;
const BRACKETS = /[([][^)\]]*[)\]]/g;
const TAGS = /4K|UHD|FHD|HD|HEVC|H265|1080p|720p|MULTI|GERMAN|DUAL/giu;
const SPACES = /\s{2,}/g;
const EDGES = /^[-|:. ]+|[-|:. ]+$/g;
const VOD_GROUP = /film|movie|vod|kino|cinema/iu;
const Q4K = /4K|UHD|2160p?/giu;
const QFHD = /FHD|1080[pi]?/giu;
const QHD = /HD|720p?/giu;
const OTHER = 'Sonstige';

/** No word character (Android's `\b`) right before [from] and at [end]; surrogate pairs count as one. */
function bounded(s: string, from: number, end: number): boolean {
  const low = from > 1 && s.charCodeAt(from - 1) >= 0xdc00 && s.charCodeAt(from - 1) <= 0xdfff;
  const before = from > 0 ? s.slice(low ? from - 2 : from - 1, from) : '';
  const after = end < s.length ? String.fromCodePoint(s.codePointAt(end)!) : '';
  return !WORD.test(before) && !WORD.test(after);
}

/** Android `\b(…)\b` with the global [re]: is there a match with word boundaries on both sides? */
function hasWord(re: RegExp, s: string): boolean {
  re.lastIndex = 0;
  for (let m = re.exec(s); m !== null; m = re.exec(s))
    if (bounded(s, m.index, m.index + m[0].length)) return true;
  return false;
}

/** Ends in .mp4, .mkv or .avi (any case), optionally followed by a query. */
function isVideoFile(url: string): boolean {
  for (let i = url.indexOf('.'); i >= 0; i = url.indexOf('.', i + 1)) {
    const end = i + 4;
    if (end <= url.length && (end === url.length || url[end] === '?')) {
      const ext = url.slice(i + 1, end).toLowerCase();
      if (ext === 'mp4' || ext === 'mkv' || ext === 'avi') return true;
    }
  }
  return false;
}

/** Cheap necessary condition for a quality word; most names have none, so the regexes rarely run. */
function mayHaveQuality(s: string): boolean {
  const n = s.length;
  for (let i = 0; i < n; i++) {
    const c = s[i];
    const d = s[i + 1];
    if (c === '4') {
      if (d === 'k' || d === 'K') return true;
    } else if (c === '2') {
      if (s.startsWith('2160', i)) return true;
    } else if (c === '7') {
      if (s.startsWith('720', i)) return true;
    } else if (c === '1') {
      if (s.startsWith('1080', i)) return true;
    } else if (c === 'U' || c === 'u') {
      const e = s[i + 2];
      if ((d === 'h' || d === 'H') && (e === 'd' || e === 'D')) return true;
    } else if (c === 'H' || c === 'h') {
      if (d === 'd' || d === 'D') return true;
    }
  }
  return false;
}

function quality(name: string, group: string): string | null {
  if (!mayHaveQuality(name) && !mayHaveQuality(group)) return null;
  const s = `${name} ${group}`;
  return hasWord(Q4K, s) ? '4K' : hasWord(QFHD, s) ? 'FHD' : hasWord(QHD, s) ? 'HD' : null;
}

/** The episode pattern needs an "S" directly followed by a digit; names without it skip the regex. */
function mayBeEpisode(name: string): boolean {
  for (let i = 0; i < name.length - 1; i++) {
    const c = name[i];
    if ((c === 'S' || c === 's') && name.charCodeAt(i + 1) >= 48 && name.charCodeAt(i + 1) <= 57)
      return true;
  }
  return false;
}

/** Value of `key="…"` (the first occurrence), plain text search: it runs several times per entry. */
function attr(line: string, key: string): string | null {
  const tag = `${key}="`;
  const at = line.indexOf(tag);
  if (at < 0) return null;
  const from = at + tag.length;
  const end = line.indexOf('"', from);
  return end < 0 ? null : line.slice(from, end);
}

const blankToNull = (s: string | null) => (s === null || s.trim() === '' ? null : s);

/** Kotlin `toLongOrNull` for the date a title was added (Unix seconds). */
const longOrZero = (s: string | null) => (s !== null && /^[+-]?\d{1,18}$/.test(s) ? Number(s) : 0);

function epgFromHeader(first: string | null): string[] {
  if (first === null) return [];
  const out: string[] = [];
  for (const k of ['url-tvg', 'x-tvg-url']) {
    const v = attr(first, k);
    if (v === null) continue;
    for (const u of v.split(',')) if (u.trim().startsWith('http')) out.push(u.trim());
  }
  return out;
}

function clean(raw: string): string {
  let t = LangTagLogic.stripDashTag(raw.replace(PREFIX, ''));
  if (t.includes('(') || t.includes('[')) t = t.replace(BRACKETS, '');
  t = t
    .replace(TAGS, (m: string, at: number, all: string) =>
      bounded(all, at, at + m.length) ? '' : m,
    )
    .replace(SPACES, ' ')
    .trim()
    .replace(EDGES, '');
  return t.trim() === '' ? raw.trim() : t;
}

function isSeparator(n: string): boolean {
  const t = n.trim();
  return (
    t === '' ||
    t.startsWith('***') ||
    t.startsWith('---') ||
    t.startsWith('===') ||
    t.startsWith('###') ||
    t.startsWith('___')
  );
}

/** An entry: the #EXTINF line is only split further on demand (logo, tvg-id). */
interface Entry {
  info: string;
  name: string;
  group: string;
  url: string;
}

/** What parsing an entry determines: kind, language, season/episode match; [size] counts towards [bytes]. */
interface Kinded {
  kind: Kind;
  lang: string;
  se: RegExpExecArray | null;
  size: number;
}

/**
 * Lines → entries, and the counting both passes share: titles and bytes per language, series
 * once per language. [onEntry] returns the bytes it showed, which go to [check] every 2,000 entries.
 */
function entryReader(
  check: (shownBytes: number) => void,
  onEntry: (e: Entry, k: Kinded) => boolean,
  onHeader: (l: string) => void = () => {},
) {
  const pool = new StringPool();
  const titles = new Map<string, number>();
  const bytes = new Map<string, number>();
  const series = new Set<string>();
  const langByGroup = new Map<string, string>();
  const vodByGroup = new Map<string, boolean>();
  let info: string | null = null;
  let name: string | null = null;
  let group = OTHER;
  let header = false;
  let entries = 0;
  let shown = 0;

  /** Language of an entry; the category is examined only once per name. */
  const langOf = (g: string, n: string, live: boolean) => {
    let l = langByGroup.get(g);
    if (l === undefined) langByGroup.set(g, (l = LangTagLogic.detect(g) ?? ''));
    return l !== '' ? l : pool.of(LangTagLogic.of('', n, live));
  };
  const vod = (g: string) => {
    let v = vodByGroup.get(g);
    if (v === undefined) vodByGroup.set(g, (v = VOD_GROUP.test(g)));
    return v;
  };

  function classify(e: Entry): Kinded | null {
    if (isSeparator(e.name)) return null;
    const m = mayBeEpisode(e.name) ? SE.exec(e.name) : null;
    const isMovie = e.url.includes('/movie/') || isVideoFile(e.url) || vod(e.group);
    // A live address is always live, even in "ENGLISH | PREMIUM MOVIES" (24/7 movie channels)
    const liveUrl = !isVideoFile(e.url) && LiveUrlLogic.isLive(e.url);
    const kind: Kind = liveUrl
      ? 'LIVE'
      : m !== null || e.url.includes('/series/')
        ? 'SERIES'
        : isMovie
          ? 'MOVIE'
          : 'LIVE';
    const lang = langOf(e.group, e.name, kind === 'LIVE');
    const size = e.info.length + e.url.length + 2;
    bytes.set(lang, (bytes.get(lang) ?? 0) + size);
    const key = kind === 'SERIES' ? (m ? m[1]! : e.name).trim().toLowerCase() : null;
    if (key === null || !series.has(`${lang}\u0001${key}`)) {
      if (key !== null) series.add(`${lang}\u0001${key}`);
      titles.set(lang, (titles.get(lang) ?? 0) + 1);
    }
    return { kind, lang, se: m, size };
  }

  return {
    pool,
    titles,
    bytes,
    get entries() {
      return entries;
    },
    line(line: string): void {
      const l = line.trim();
      if (!header && l.startsWith('#EXTM3U')) {
        header = true;
        onHeader(l);
      }
      if (l.startsWith('#EXTINF')) {
        info = l;
        name = l.slice(l.lastIndexOf(',') + 1).trim();
        group = blankToNull(attr(l, 'group-title')) ?? OTHER;
      } else if (l !== '' && !l.startsWith('#')) {
        if (name !== null && info !== null) {
          const e: Entry = { info, name, group, url: l };
          const k = classify(e);
          if (k !== null && onEntry(e, k)) shown += k.size;
          if (++entries % 2000 === 0) check(shown);
        }
        name = null;
        info = null;
      }
    },
  };
}

/** Episodes of one series while parsing, merged into [Episode]s at the end. */
interface EpRaw {
  season: number;
  num: number;
  url: string;
  label: string;
  q: string | null;
  lang: string | null;
}

interface SeriesAcc {
  title: string;
  logo: string | null;
  group: string;
  q: string | null;
  lang: string;
  eps: EpRaw[];
}

/** Sorted by season and number (stable: Chromium 53's sort is not); several sources of one episode become variants, best first. */
function episodesOf(raw: EpRaw[]): Episode[] {
  const idx = raw
    .map((_, i) => i)
    .sort((a, b) => raw[a]!.season - raw[b]!.season || raw[a]!.num - raw[b]!.num || a - b);
  const sorted = idx.map((i) => raw[i]!);
  const eps: Episode[] = [];
  for (let i = 0; i < sorted.length;) {
    const r = sorted[i]!;
    let j = i + 1;
    while (j < sorted.length && sorted[j]!.season === r.season && sorted[j]!.num === r.num) j++;
    if (j - i === 1) {
      // One source: no list of its own; pickVariant takes the episode's url and quality
      eps.push({
        season: r.season,
        num: r.num,
        title: epTitle(r.num),
        url: r.url,
        variants: [],
        quality: r.q,
      });
    } else {
      const run = sorted.slice(i, j);
      const vars: Variant[] = run
        .map((_, k) => k)
        .sort((a, b) => QualityLogic.rank(run[b]!.q) - QualityLogic.rank(run[a]!.q) || a - b)
        .map((k) => ({
          url: run[k]!.url,
          label: run[k]!.label,
          quality: run[k]!.q,
          lang: run[k]!.lang,
        }));
      eps.push({
        season: r.season,
        num: r.num,
        title: epTitle(r.num),
        url: vars[0]!.url,
        variants: vars,
        quality: vars[0]!.quality,
      });
    }
    i = j;
  }
  return eps;
}

/**
 * The parser the playlist store uses ([ParserFactory]): [hidden] languages are only counted,
 * [check] gets the bytes of the shown entries every 2,000 entries and may throw to stop.
 */
export function createM3uParser(
  hidden: ReadonlySet<string>,
  check: (shownBytes: number) => void,
): PlaylistParser {
  const out: Item[] = [];
  const series = new Map<string, SeriesAcc>();
  const catchup = new Map<string, CatchupInfo>();
  let header: string | null = null;
  let headCu: CatchupInfo | null = null;

  const c = entryReader(
    check,
    (e, kd) => {
      if (LangTagLogic.hides(hidden, kd.lang, kd.kind)) return false;
      const pool = c.pool;
      const group = pool.of(e.group);
      const q = quality(e.name, e.group);
      if (kd.kind === 'SERIES') {
        const m = kd.se;
        // Key (= series id) from the cleaned name, so resume points and "My list" are kept
        const cleaned = clean(m ? m[1]! : e.name);
        const key = cleaned.toLowerCase();
        let acc = series.get(key);
        if (!acc) {
          acc = {
            title: TitleText.title(cleaned),
            logo: blankToNull(attr(e.info, 'tvg-logo')),
            group,
            q,
            lang: kd.lang,
            eps: [],
          };
          series.set(key, acc);
        }
        const vl = pool.ofOrNull(LANG.exec(e.name)?.[1]?.toUpperCase() ?? null);
        const label = pool.of([vl, q, group.slice(0, 18)].filter((x) => x !== null).join(' · '));
        acc.eps.push({
          season: m ? Number(m[2]) : 1,
          num: m ? Number(m[3]) : acc.eps.length + 1,
          url: e.url,
          label,
          q,
          lang: vl,
        });
      } else if (kd.kind === 'MOVIE') {
        const y = YEAR.exec(e.name);
        out.push(
          item({
            id: urlId(e.url),
            kind: 'MOVIE',
            title: TitleText.title(clean(e.name)),
            year: y ? Number(y[1]) : null,
            url: e.url,
            logo: blankToNull(attr(e.info, 'tvg-logo')),
            group,
            quality: q,
            lang: kd.lang,
            added: longOrZero(attr(e.info, 'added')),
          }),
        );
      } else {
        const id = urlId(e.url);
        out.push(
          item({
            id,
            kind: 'LIVE',
            title: TitleText.decode(e.name),
            url: e.url,
            logo: blankToNull(attr(e.info, 'tvg-logo')),
            group,
            quality: q,
            tvgId: blankToNull(attr(e.info, 'tvg-id')),
            lang: kd.lang,
          }),
        );
        const cu = CatchupLogic.fromInfo(e.info, e.url, headCu);
        if (cu) catchup.set(id, cu);
      }
      return true;
    },
    (l) => {
      header = l;
      headCu = CatchupLogic.fromInfo(l, '');
    },
  );

  return {
    line: c.line,
    end(): ParsedPlaylist {
      series.forEach((acc, key) => {
        const eps = episodesOf(acc.eps);
        acc.eps = []; // release at once: episodes are rebuilt series by series
        out.push(
          item({
            id: seriesId(key),
            kind: 'SERIES',
            title: acc.title,
            url: '',
            logo: acc.logo,
            group: acc.group,
            episodes: eps,
            quality: acc.q,
            lang: acc.lang,
          }),
        );
      });
      series.clear();
      return {
        items: out,
        epgUrls: epgFromHeader(header),
        counts: c.titles,
        bytes: c.bytes,
        catchup,
      };
    },
  };
}

/** The quick pass without building titles: titles and bytes per language (for the language choice, T-087). */
export function createM3uScanner(check: (shownBytes: number) => void) {
  const c = entryReader(check, () => true);
  return {
    line: c.line,
    end: (): PlaylistScan => ({ counts: c.titles, bytes: c.bytes, entries: c.entries }),
  };
}

/** Parses a whole text (tests, small lists); the store feeds [createM3uParser] line by line. */
export function parseM3u(
  text: string,
  hidden: ReadonlySet<string> = new Set(),
  check: (shownBytes: number) => void = () => {},
): ParsedPlaylist {
  const p = createM3uParser(hidden, check);
  for (const l of text.split(/\r\n|\r|\n/)) p.line(l);
  return p.end();
}
