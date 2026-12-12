import { createJsonListReader, flat } from '../logic/json-list-reader';
import { type Episode, epTitle } from '../logic/models';
import { PlaylistError, PlaylistLogic } from '../logic/playlist-logic';
import { toIntOrNull } from '../logic/resume-logic';
import { type Acct, type Fields, type Series, XtreamLogic } from '../logic/xtream-logic';
import type { HttpRequest, HttpSink, HttpTransfer } from '../platform/http';

/**
 * Loads an Xtream login through player_api.php and writes a list in get.php's format from it
 * ([XtreamLogic]): Android `XtreamApi.kt` (1.4.8 `f4a0360`). Large answers (tens of thousands of
 * movies) are read entry by entry ([createJsonListReader]), never whole.
 *
 * The episodes of a lazy series come through [episodeList] when it is opened (`lazy-series.ts`).
 */

export interface XtreamApiDeps {
  /** `providerStream` on the TV. */
  stream: (req: HttpRequest, sink: HttpSink) => HttpTransfer;
  ua: string;
  timeoutMs?: number;
}

export interface WriteHooks {
  /** Progress text for the loading screen (a German key). */
  onPhase(text: string): void;
  /** Called regularly; throws to stop. */
  check(): void;
  /**
   * Growth (or, negative, removal) of the characters of the movies and series waiting while the
   * channels load; the loading screen adds them to the list's bytes, so the display does not stand
   * still at the size of the channel list. A part is taken back after it was added to the list.
   */
  onTempBytes(k: number): void;
}

/** A part (movies or series) fetched while the channels load, kept until its turn. */
interface Part {
  lines: string[];
  /** Characters reported through `onTempBytes`. */
  reported: number;
}

const MSG_API = 'Die Schnittstelle des Anbieters antwortet nicht wie erwartet.';
const MSG_DENIED = 'Zugang abgelehnt. Benutzername, Passwort oder Abo prüfen.';
const MSG_NO_LIVE =
  'Der Anbieter hat die Senderliste nicht geliefert. Die bisherige Liste bleibt erhalten – bitte später erneut versuchen.';
const MSG_NO_MOVIES =
  'Der Anbieter hat die Filmliste nicht geliefert. Die bisherige Liste bleibt erhalten – bitte später erneut versuchen.';
const MSG_NO_SERIES =
  'Der Anbieter hat die Serienliste nicht geliefert. Die bisherige Liste bleibt erhalten – bitte später erneut versuchen.';
/** Report waiting characters every 64 K (Android `TempCounter`). */
const REPORT_EVERY = 65_536;
/** Lines added from a waiting part before the screen gets a turn. */
const YIELD_EVERY = 5000;

/** Answer without a list where the provider does have categories: incomplete, the previous list stays. */
const incomplete = (msg: string) => new PlaylistError(msg, true);
const isAbort = (e: unknown) => e instanceof Error && e.name === 'AbortError';
function abortError(): Error {
  const e = new Error('Cancelled');
  e.name = 'AbortError';
  return e;
}
const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));

export type XtreamApi = ReturnType<typeof createXtreamApi>;

export function createXtreamApi(d: XtreamApiDeps) {
  const open = new Set<HttpTransfer>();
  /** After [cancel] (also at the end of [write]) no request starts: Android's `pool.shutdownNow()`. */
  let stopped = false;

  /** One GET; the decoded body goes to [onText] piece by piece. */
  async function get(url: string, onText: (s: string) => void): Promise<void> {
    if (stopped) throw abortError();
    // JSON is UTF-8 (RFC 8259); Android follows a charset in the Content-Type, which providers do not send
    const dec = new TextDecoder();
    const t = d.stream(
      {
        url,
        headers: {
          'User-Agent': d.ua,
          Accept: '*/*',
          'Accept-Language': 'en-US,en;q=0.9,de;q=0.8',
        },
        timeoutMs: d.timeoutMs,
      },
      {
        onHead: (h) => {
          if (h.status < 200 || h.status > 299)
            throw new PlaylistError(PlaylistLogic.httpError(h.status));
        },
        onChunk: (b) => onText(dec.decode(b, { stream: true })),
      },
    );
    open.add(t);
    try {
      await t.done;
    } finally {
      open.delete(t);
    }
    onText(dec.decode());
  }

  async function text(url: string): Promise<string> {
    let s = '';
    await get(url, (x) => (s += x));
    return s;
  }

  /** Goes through a (large) list entry by entry. False = the answer was no list (error object …). */
  async function list(url: string, check: () => void, each: (f: Fields) => void): Promise<boolean> {
    const r = createJsonListReader(each, check);
    await get(url, (s) => r.push(s));
    return r.end();
  }

  /** Category id → name; empty on any error. */
  async function categories(a: Acct, action: string): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    try {
      const arr: unknown = JSON.parse(await text(XtreamLogic.api(a, action)));
      if (!Array.isArray(arr)) return out;
      for (const o of arr as unknown[]) {
        if (o === null || typeof o !== 'object' || Array.isArray(o)) continue;
        const c = o as Record<string, unknown>;
        const id = str(c.category_id).trim();
        const n = str(c.category_name).trim();
        if (id !== '' && n !== '') out.set(id, n);
      }
    } catch (e) {
      if (isAbort(e)) throw e; // stopped: the parts in parallel must not go on
      /* otherwise like Android's runCatching: no categories */
    }
    return out;
  }

  /** Checks the login; throws an understandable message when it is refused. */
  async function verify(a: Acct): Promise<void> {
    const body = await text(XtreamLogic.api(a));
    let o: unknown;
    try {
      o = JSON.parse(body);
    } catch {
      throw new PlaylistError(MSG_API);
    }
    if (o === null || typeof o !== 'object' || Array.isArray(o)) throw new PlaylistError(MSG_API);
    const ui = (o as Record<string, unknown>).user_info;
    const u = ui !== null && typeof ui === 'object' ? (ui as Record<string, unknown>) : null;
    const auth = u && u.auth !== undefined && u.auth !== null ? String(u.auth) : null;
    if (XtreamLogic.authOk(auth, u ? str(u.status) : null) === false)
      throw new PlaylistError(MSG_DENIED);
  }

  /** Each line of an entry (two lines: #EXTINF and address) to [w]. */
  const entry = (w: (l: string) => void, e: string) => {
    for (const l of e.split('\n')) w(l);
  };

  async function writeMovies(a: Acct, w: (l: string) => void, check: () => void): Promise<number> {
    let n = 0;
    const cats = await categories(a, 'get_vod_categories');
    const listed = await list(XtreamLogic.api(a, 'get_vod_streams'), check, (f) => {
      const e = XtreamLogic.movieEntry(a, f, cats);
      if (e !== null) {
        entry(w, e);
        n++;
      }
    });
    // The provider lists film categories but sends no film list: loading would end without any film
    if (n === 0 && (cats.size > 0 || !listed)) throw incomplete(MSG_NO_MOVIES);
    check();
    return n;
  }

  /** One placeholder per series; the episodes come on opening (T-023). */
  async function writeSeries(a: Acct, w: (l: string) => void, check: () => void): Promise<number> {
    const cats = await categories(a, 'get_series_categories');
    const series: Series[] = [];
    const listed = await list(XtreamLogic.api(a, 'get_series'), check, (f) => {
      const s = XtreamLogic.seriesOf(f, cats);
      if (s !== null) series.push(s);
    });
    if (series.length === 0 && (cats.size > 0 || !listed)) throw incomplete(MSG_NO_SERIES);
    for (const s of series) entry(w, XtreamLogic.lazyEntry(a, s));
    return series.length;
  }

  /**
   * Writes the whole list to [out] line by line; returns the number of entries (channels, movies,
   * series). Movies and series are fetched while the channels load and kept in memory until their
   * turn, so the order is get.php's. Some providers refuse parallel requests (own codes such as
   * 884/885, or an error object instead of the list): a part that failed in parallel is fetched
   * again on its own after the channels.
   */
  async function write(a: Acct, out: (line: string) => void, h: WriteHooks): Promise<number> {
    h.onPhase('Zugang wird geprüft …');
    await verify(a);
    let n = 0;
    out(XtreamLogic.header(a));

    // shortcut: the waiting parts stay in memory (Android: temporary files), measured on the 55UR80 in T-021; IndexedDB chunks if large providers run out of heap.
    async function fill(p: Part, work: (w: (l: string) => void) => Promise<number>) {
      // A repeated attempt starts again: take back what the earlier one reported
      h.onTempBytes(-p.reported);
      p.reported = 0;
      p.lines = [];
      let chars = 0;
      const report = () => {
        if (chars > p.reported) {
          h.onTempBytes(chars - p.reported);
          p.reported = chars;
        }
      };
      const count = await work((l) => {
        p.lines.push(l);
        chars += l.length + 1;
        if (chars - p.reported >= REPORT_EVERY) report();
      });
      report();
      return count;
    }

    async function take(
      job: Promise<number>,
      p: Part,
      again: (w: (l: string) => void) => Promise<number>,
    ): Promise<number> {
      let count: number;
      try {
        count = await job;
      } catch (e) {
        // Cancelled: pass on. Anything else is tried once more on its own; its error passes on.
        if (isAbort(e)) throw e;
        h.check();
        count = await fill(p, again);
      }
      const lines = p.lines;
      p.lines = [];
      for (let i = 0; i < lines.length; i++) {
        out(lines[i]!);
        lines[i] = ''; // released as it is parsed, so the part and its titles are not in memory twice
        if ((i + 1) % YIELD_EVERY === 0) {
          await tick();
          h.check();
        }
      }
      // Taken back only now (Android: before copying), so the number keeps growing while the
      // part is parsed, which takes seconds on the TV; it ends above the list size (maintainer, T-021).
      h.onTempBytes(-p.reported);
      p.reported = 0;
      return count;
    }

    const movies = (w: (l: string) => void) => writeMovies(a, w, h.check);
    const series = (w: (l: string) => void) => writeSeries(a, w, h.check);
    const vod: Part = { lines: [], reported: 0 };
    const ser: Part = { lines: [], reported: 0 };
    const vodJob = fill(vod, movies);
    const serJob = fill(ser, series);
    vodJob.catch(() => {}); // awaited in take; a failure before then is not unhandled
    serJob.catch(() => {});
    try {
      h.onPhase('Sender werden geladen …');
      const liveCats = await categories(a, 'get_live_categories');
      let live = 0;
      const listed = await list(XtreamLogic.api(a, 'get_live_streams'), h.check, (f) => {
        const e = XtreamLogic.liveEntry(a, f, liveCats);
        if (e !== null) {
          entry(out, e);
          live++;
        }
      });
      if (live === 0 && (liveCats.size > 0 || !listed)) throw incomplete(MSG_NO_LIVE);
      h.check();
      n += live;
      h.onPhase('Filme werden geladen …');
      n += await take(vodJob, vod, movies);
      h.check();
      h.onPhase('Serien werden geladen …');
      n += await take(serJob, ser, series);
      return n;
    } finally {
      cancel();
    }
  }

  /** Stops every running request and any later one; they fail with an `AbortError`. */
  function cancel(): void {
    stopped = true;
    for (const t of [...open]) t.cancel();
    open.clear();
  }

  /**
   * The episodes of one series (get_series_info), sorted, the first of a repeated episode only;
   * null = no usable answer. A lost connection is tried once more (Android `walkEpisodes`). The
   * answer is one series, so it is parsed whole. "episodes" is an object (season → list) or a list.
   */
  async function episodeList(a: Acct, seriesId: string): Promise<Episode[] | null> {
    for (let attempt = 0; attempt < 2; attempt++) {
      let o: unknown;
      try {
        o = JSON.parse(await text(XtreamLogic.api(a, 'get_series_info', `&series_id=${seriesId}`)));
      } catch (e) {
        if (e instanceof PlaylistError || isAbort(e) || attempt === 1) return null;
        continue;
      }
      if (o === null || typeof o !== 'object' || Array.isArray(o)) return null;
      const seen = new Set<number>();
      const out: Episode[] = [];
      const add = (list: unknown, season: number | null) => {
        if (!Array.isArray(list)) return;
        for (const x of list as unknown[]) {
          // Some providers nest one level deeper
          if (Array.isArray(x)) add(x, season);
          if (x === null || typeof x !== 'object' || Array.isArray(x)) continue;
          const p = XtreamLogic.episodeParts(a, flat(x as Record<string, unknown>), season);
          if (p === null || seen.has(p[0] * 65536 + p[1])) continue;
          seen.add(p[0] * 65536 + p[1]);
          out.push({
            season: p[0],
            num: p[1],
            title: epTitle(p[1]),
            url: p[2],
            variants: [],
            quality: null,
          });
        }
      };
      // shortcut: JSON.parse orders number-like season keys ascending, Android reads them in answer
      // order; only an entry whose own season repeats another season's episode can differ.
      const eps = (o as Record<string, unknown>).episodes;
      if (Array.isArray(eps)) add(eps, null);
      else if (eps !== null && typeof eps === 'object')
        for (const k of Object.keys(eps))
          add((eps as Record<string, unknown>)[k], toIntOrNull(k.trim()));
      return out.sort((x, y) => x.season - y.season || x.num - y.num);
    }
    return null;
  }

  return {
    verify,
    write,
    cancel,
    episodeList,
    /** The body of a GET as text (HTTP errors as [PlaylistError]). */
    text,
    /** Names of the live categories (a small request), to check a get.php list; empty on error. */
    async liveCategoryNames(a: Acct): Promise<string[]> {
      return [...(await categories(a, 'get_live_categories')).values()];
    },
  };
}
