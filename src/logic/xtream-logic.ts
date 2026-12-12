import type { Item } from './models';
import { urlEncode } from './playlist-logic';
import { toIntOrNull } from './resume-logic';

/**
 * Xtream access through the provider's API (player_api.php) instead of the finished list
 * (get.php), Android `XtreamLogic.kt` (1.4.8 `f4a0360`).
 *
 * Some providers switch get.php off, limit it or answer with their own error codes (884) while
 * the API works. The app builds a list from the API's answers in get.php's format
 * (type=m3u_plus, output=ts), so parsing, language filter, cache and title ids stay the same.
 */

/** Login with plain-text user and password; [base] = address before "/get.php" or "/player_api.php". */
export interface Acct {
  base: string;
  user: string;
  pass: string;
}

/** One entry of a provider answer: texts and numbers as text (`XtreamApi.flat`). */
export type Fields = ReadonlyMap<string, string>;

/** A series from get_series (only what the episode list needs). */
export interface Series {
  id: string;
  name: string;
  cover: string | null;
  group: string;
}

const GET = /^(https?:\/\/[^?#]+?)\/(?:get|player_api)\.php\?(.*)$/i;
const SAFE = /^[A-Za-z0-9._~-]+$/;
const EXT = /^[A-Za-z0-9]{1,5}$/;
const YEAR_IN_NAME = /[([](?:19|20)\d{2}[)\]]/;
const YEAR = /^(?:19|20)\d{2}/;
/** Ending of the placeholder address of a series whose episodes load on opening. */
const LAZY_EXT = 'xtser';
const LAZY_URL = /^(https?:\/\/.+?)\/series\/([^/]+)\/([^/]+)\/(\d+)\.xtser$/;
// ASCII digits; Kotlin's `isDigit` also takes other scripts' digits, which no provider id uses.
const DIGITS = /^\d+$/;

/** Java `URLDecoder.decode(s, "UTF-8")`; the text unchanged when it is not valid. */
function urlDecode(s: string): string {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
}

const trimOrNull = (s: string | undefined) => (s === undefined ? null : s.trim());

function ext(s: string | undefined, def: string): string {
  const t = s?.trim().replace(/^\.+/, '');
  return t !== undefined && EXT.test(t) ? t : def;
}

function idOf(f: Fields, key: string): string | null {
  const v = trimOrNull(f.get(key));
  return v !== null && DIGITS.test(v) ? v : null;
}

function group(f: Fields, cats: Fields): string {
  const id = f.get('category_id');
  const g = id === undefined ? undefined : cats.get(id.trim());
  return g !== undefined && g.trim() !== '' ? g : 'Sonstige';
}

/** Season (from the entry, else the answer's key, else 1), episode and id; null = unusable. */
function episodeOf(f: Fields, seasonKey: number | null): [number, number, string] | null {
  const id = idOf(f, 'id');
  if (id === null) return null;
  const s = f.get('season');
  const season = (s === undefined ? null : toIntOrNull(s.trim())) ?? seasonKey ?? 1;
  const n = f.get('episode_num');
  const num = n === undefined ? null : toIntOrNull(n.trim());
  if (num === null || season < 0 || season > 99 || num < 0 || num > 9999) return null;
  return [season, num, id];
}

const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

export const XtreamLogic = {
  LAZY_EXT,

  /** Login from a get.php (or player_api.php) address, otherwise null. */
  fromUrl(url: string): Acct | null {
    const m = GET.exec(url.trim());
    if (!m) return null;
    const q = new Map<string, string>();
    for (const p of m[2]!.split('&')) {
      const i = p.indexOf('=');
      if (i <= 0) continue;
      q.set(p.slice(0, i).toLowerCase(), urlDecode(p.slice(i + 1)));
    }
    const user = q.get('username');
    const pass = q.get('password');
    if (!user || !pass) return null;
    return { base: m[1]!.replace(/\/+$/, ''), user, pass };
  },

  /** Part of a path: unchanged as usual with providers, only special characters encoded. */
  pathPart(s: string): string {
    return SAFE.test(s) ? s : urlEncode(s).replace(/\+/g, '%20');
  },

  api(a: Acct, action: string | null = null, extra = ''): string {
    return (
      `${a.base}/player_api.php?username=${urlEncode(a.user)}&password=${urlEncode(a.pass)}` +
      (action !== null ? `&action=${action}` : '') +
      extra
    );
  },

  liveUrl(a: Acct, id: string): string {
    return `${a.base}/live/${XtreamLogic.pathPart(a.user)}/${XtreamLogic.pathPart(a.pass)}/${id}.ts`;
  },
  movieUrl(a: Acct, id: string, e: string | undefined): string {
    return `${a.base}/movie/${XtreamLogic.pathPart(a.user)}/${XtreamLogic.pathPart(a.pass)}/${id}.${ext(e, 'mp4')}`;
  },
  episodeUrl(a: Acct, id: string, e: string | undefined): string {
    return `${a.base}/series/${XtreamLogic.pathPart(a.user)}/${XtreamLogic.pathPart(a.pass)}/${id}.${ext(e, 'mp4')}`;
  },

  /** Value for an attribute of the #EXTINF line (no quotes, no line breaks). */
  attr(s: string | null | undefined): string {
    return (s ?? '')
      .replace(/"/g, "'")
      .replace(/[\r\n]/g, ' ')
      .trim();
  },

  /**
   * Name at the end of the #EXTINF line. Parsing takes everything after the last comma, so a
   * comma in the name becomes the similar-looking "‚" ("Tiger‚ Dragon" instead of "Dragon").
   */
  name(s: string | undefined): string {
    return (s ?? '')
      .replace(/,/g, '‚')
      .replace(/[\r\n]/g, ' ')
      .trim();
  },

  /** Head line of the generated list, with the provider's EPG address. */
  header(a: Acct): string {
    return `#EXTM3U url-tvg="${a.base}/xmltv.php?username=${urlEncode(a.user)}&password=${urlEncode(a.pass)}"`;
  },

  /** A channel from get_live_streams as two lines (#EXTINF + address); null = unusable. */
  liveEntry(a: Acct, f: Fields, cats: Fields): string | null {
    const id = idOf(f, 'stream_id');
    const n = XtreamLogic.name(f.get('name'));
    if (id === null || n === '') return null;
    let s = '#EXTINF:-1';
    const tvg = XtreamLogic.attr(f.get('epg_channel_id'));
    if (tvg !== '') s += ` tvg-id="${tvg}"`;
    const logo = XtreamLogic.attr(f.get('stream_icon'));
    if (logo.startsWith('http')) s += ` tvg-logo="${logo}"`;
    s += ` group-title="${XtreamLogic.attr(group(f, cats))}"`;
    if (trimOrNull(f.get('tv_archive')) === '1') {
      const dur = trimOrNull(f.get('tv_archive_duration'));
      const d = dur === null ? null : toIntOrNull(dur);
      s += ' catchup="xc"';
      if (d !== null && d > 0) s += ` catchup-days="${d}"`;
    }
    return `${s},${n}\n${XtreamLogic.liveUrl(a, id)}`;
  },

  /** A movie from get_vod_streams; a year missing in the name comes from "year" or "releaseDate". */
  movieEntry(a: Acct, f: Fields, cats: Fields): string | null {
    const id = idOf(f, 'stream_id');
    let n = XtreamLogic.name(f.get('name'));
    if (id === null || n === '') return null;
    if (!YEAR_IN_NAME.test(n)) {
      const y = YEAR.exec(
        (f.get('year') ?? f.get('releaseDate') ?? f.get('release_date'))?.trim() ?? '',
      );
      if (y) n = `${n} (${y[0]})`;
    }
    let s = '#EXTINF:-1';
    const logo = XtreamLogic.attr(f.get('stream_icon'));
    if (logo.startsWith('http')) s += ` tvg-logo="${logo}"`;
    s += ` group-title="${XtreamLogic.attr(group(f, cats))}"`;
    // Android #22: the provider's "added" date (Unix seconds) for "Recently added"; digits only
    const added = trimOrNull(f.get('added'));
    if (added !== null && DIGITS.test(added)) s += ` added="${added}"`;
    return `${s},${n}\n${XtreamLogic.movieUrl(a, id, f.get('container_extension'))}`;
  },

  seriesOf(f: Fields, cats: Fields): Series | null {
    const id = idOf(f, 'series_id');
    const n = XtreamLogic.name(f.get('name'));
    if (id === null || n === '') return null;
    const cover = XtreamLogic.attr(f.get('cover'));
    return { id, name: n, cover: cover.startsWith('http') ? cover : null, group: group(f, cats) };
  },

  /**
   * Placeholder for a series: one entry (S01E01) instead of all episodes; the episodes are
   * fetched when the series is opened (Android `LazySeries`, T-023). With 50,000 series this
   * saves 50,000 requests while loading.
   */
  lazyEntry(a: Acct, s: Series): string {
    let e = '#EXTINF:-1';
    if (s.cover !== null) e += ` tvg-logo="${s.cover}"`;
    e += ` group-title="${XtreamLogic.attr(s.group)}",${s.name} S01E01\n`;
    return `${e}${a.base}/series/${XtreamLogic.pathPart(a.user)}/${XtreamLogic.pathPart(a.pass)}/${s.id}.${LAZY_EXT}`;
  },

  /** Login and series id from a placeholder address; null = none. User and password come back decoded. */
  parseLazy(url: string): [Acct, string] | null {
    const m = LAZY_URL.exec(url);
    if (!m) return null;
    const dec = (x: string) => urlDecode(x.replace(/\+/g, '%2B'));
    return [{ base: m[1]!, user: dec(m[2]!), pass: dec(m[3]!) }, m[4]!];
  },

  /**
   * Placeholder addresses of a series, with the label of their source (one per playlist when
   * several are shown). Empty when the series has real episodes.
   */
  lazyUrls(i: Item): [string, string][] {
    if (i.kind !== 'SERIES' || i.episodes.length !== 1) return [];
    const e = i.episodes[0]!;
    const vs = e.variants.length > 0 ? e.variants : [{ url: e.url, label: '' }];
    if (vs.some((v) => XtreamLogic.parseLazy(v.url) === null)) return [];
    return vs.map((v) => [v.url, v.label]);
  },

  isLazy(i: Item): boolean {
    return XtreamLogic.lazyUrls(i).length > 0;
  },

  /** Season, episode and address of an episode from get_series_info; null = unusable. */
  episodeParts(a: Acct, f: Fields, seasonKey: number | null): [number, number, string] | null {
    const e = episodeOf(f, seasonKey);
    return e && [e[0], e[1], XtreamLogic.episodeUrl(a, e[2], f.get('container_extension'))];
  },

  /** An episode from get_series_info as two lines; [seasonKey] = season from the answer's key. */
  episodeEntry(a: Acct, s: Series, f: Fields, seasonKey: number | null): string | null {
    const e = episodeOf(f, seasonKey);
    if (!e) return null;
    let x = '#EXTINF:-1';
    if (s.cover !== null) x += ` tvg-logo="${s.cover}"`;
    x += ` group-title="${XtreamLogic.attr(s.group)}",${s.name} S${pad2(e[0])}E${pad2(e[1])}\n`;
    return x + XtreamLogic.episodeUrl(a, e[2], f.get('container_extension'));
  },

  /** Answer without an action: login valid? null = unknown (answer not readable). */
  authOk(auth: string | null, status: string | null): boolean | null {
    const a = auth?.trim();
    if (a === '0') return false;
    if (status !== null && ['disabled', 'banned', 'expired'].includes(status.trim().toLowerCase()))
      return false;
    return a === '1' ? true : null;
  },

  /** Does the start of a downloaded list look like M3U? */
  looksLikeM3u(head: string): boolean {
    const t = head.replace(/^[\uFEFF \r\n\t]+/, '');
    return t.startsWith('#EXTM3U') || t.startsWith('#EXTINF');
  },
};
