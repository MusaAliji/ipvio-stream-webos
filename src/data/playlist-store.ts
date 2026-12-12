import { HostFailoverLogic } from '../logic/host-failover-logic';
import { LangTagLogic } from '../logic/lang-tag-logic';
import { LinePump } from '../logic/line-pump';
import { LoadLogic, type Pending } from '../logic/load-logic';
import { type Episode, type Item, movieKey, type ParsedPlaylist, ParseStop } from '../logic/models';
import { Merged, MultiLogic } from '../logic/multi-logic';
import {
  type Cached,
  CHUNK,
  type ChunkSource,
  readCache,
  readHeader,
  writeCache,
} from '../logic/playlist-cache-io';
import { PlaylistCountLogic, type TypeCounts } from '../logic/playlist-count-logic';
import { PlaylistError, PlaylistLogic } from '../logic/playlist-logic';
import { PlaylistModeLogic } from '../logic/playlist-mode-logic';
import { refreshDelayMs } from '../logic/startup-logic';
import { type Acct, XtreamLogic } from '../logic/xtream-logic';
import type { HttpRequest, HttpSink, HttpTransfer } from '../platform/http';
import type { LargeStore } from '../platform/large-store';
import { type Heap, heap as jsHeap } from '../platform/memory';
import type { KeyValueStore } from '../platform/storage';
import { catchupFile, saveParsed } from './catchup';
import { ChunkWriter, dropUnfinished, openFile, removeFile } from './chunk-file';
import { health, initHostFailover, setGroups } from './host-failover';
import { javaHashCode } from './java-hash';
import { uaFor } from './playlist-ua';
import { openPrefs } from './prefs';
import type { Secrets } from './secrets';
import { createXtreamApi, type XtreamApi } from './xtream-api';

/**
 * Saved playlists, loading and the cache: Android `PlaylistStore.kt` (1.4.8 `f4a0360`).
 *
 * Loading flow, built for lists of 100,000+ entries on TVs with little memory:
 * 1. A new playlist is remembered (`pending_enc`) BEFORE the download, so a crash loses nothing.
 * 2. The list is parsed while it downloads, line by line ([LinePump]); hidden languages are only
 *    counted. webOS keeps no raw file, so an interrupted download starts again from zero (PARITY).
 * 3. The shown titles are stored (`pl_<hash>.bin`, fast start) and, where the TV has
 *    `CompressionStream`, the whole list gzipped (`pl_<hash>.m3u.gz`), so another language
 *    selection works without a new download.
 *
 * Both live in IndexedDB as chunked files (`src/data/chunk-file.ts`).
 *
 * The parser comes in through [PlaylistStoreDeps.parser] (the app passes the M3U parser,
 * `src/data/m3u-parser.ts`). An Xtream login whose get.php fails, is no list or arrives cut off
 * loads through player_api.php instead (`src/data/xtream-api.ts`). Backup servers of an Xtream login
 * are saved here and handed to `src/data/host-failover.ts`.
 *
 * "Also show" (Android `MultiLogic`): further playlists load from their cache (else the stored
 * whole list, else the server) next to the active one, and [rebuild] merges them after each
 * playlist's content mode (`ipvio_plmode`) is applied. Screens read [merged].
 *
 * Not here yet: the language question and `askRequested` (T-087); read-ahead at start and the
 * refresh plans (T-025); demo mode (T-026); Stalker (T-061); sublists (T-067).
 */

export interface PL {
  name: string;
  url: string;
}

/** The loaded playlist on screen. */
export interface Loaded {
  url: string;
  items: Item[];
  epg: string[];
  order: Map<string, number>;
  counts: Map<string, number>;
  bytes: Map<string, number>;
  hidden: Set<string>;
}

/** What the loading overlay shows; texts are German keys for `tr`. */
export interface LoadState {
  loading: boolean;
  phase: string;
  bytesRead: number;
  /** -1 = unknown. */
  totalBytes: number;
  /** The download is done (only parsing and saving are left). */
  done: boolean;
  error: string | null;
  /** A refresh failed while the stored list stays on screen. */
  refreshError: string | null;
}

/**
 * Builds the entries from the lines of a list (the M3U parser, T-020). [hidden] languages are
 * only counted; [check] must be called every 2,000 entries with the bytes of the shown languages
 * parsed so far (as in `ParsedPlaylist.bytes`) and may throw to stop.
 */
export interface PlaylistParser {
  line(l: string): void;
  end(): ParsedPlaylist;
}
export type ParserFactory = (
  hidden: ReadonlySet<string>,
  check: (shownBytes: number) => void,
) => PlaylistParser;

/**
 * [save] = newly added (adopted into the list only on success, remembered before), [resumed] =
 * continued automatically, [startup] = the silent start refresh, [skipNetworkWhenCached] = the
 * stored list is enough.
 */
export interface LoadOptions {
  save?: boolean;
  skipNetworkWhenCached?: boolean;
  resumed?: boolean;
  startup?: boolean;
}

/** A parsed download and its gzipped whole list, not yet committed. */
interface Downloaded {
  parsed: ParsedPlaylist;
  gz: ChunkWriter | null;
  /** The size was not announced (then an Xtream list is checked against its categories). */
  unsized: boolean;
  /** Normalised group names of an Xtream get.php list (`LoadLogic.normGroup`), else null. */
  groups: Set<string> | null;
}

export interface PlaylistStoreDeps {
  /** Preferences (`ipvio`, `ipvio_lang`). */
  prefs: KeyValueStore;
  /** IndexedDB for the cache and the stored whole list. */
  large: LargeStore;
  secrets: Secrets;
  parser: ParserFactory;
  /** `providerStream` on the TV. */
  stream: (req: HttpRequest, sink: HttpSink) => HttpTransfer;
  appVersion: string;
  profile: number;
  heap?: () => Heap | null;
  /** Diagnostics report (T-058); default `console.warn`. */
  report?: (message: string) => void;
  /** Store the gzipped whole list; default: when `CompressionStream` exists. */
  gzip?: boolean;
  sleep?: (ms: number) => Promise<void>;
}

export const MSG_CANCEL = 'Laden abgebrochen. Deine Angaben bleiben gespeichert.';
export const MSG_TOO_BIG =
  'Die gewählten Inhalte sind zu groß für den Speicher dieses Geräts. Bitte weniger Sprachen wählen.';
export const MSG_INCOMPLETE =
  'Die Playlist kam nur unvollständig an. Bitte später erneut versuchen.';
const MSG_NO_DATA = 'Der Server hat keine Daten geliefert.';
const MSG_EMPTY = 'Keine Sender in der Playlist gefunden.';
const MSG_INVALID = 'Der Server hat keine gültige Playlist geliefert.';
const MSG_EXTRA_MEMORY = 'Zu wenig Speicher für eine weitere Playlist auf diesem Gerät.';

const READ_TIMEOUT_MS = 120_000; // Android `Net.withTimeouts(20, 120)`
const ATTEMPTS = 3;
const RETRY_WAIT_MS = 3000;
/** The guard stops parsing when the JS heap is this full (Android `heapTight(0.85)`). */
const HEAP_STOP = 0.85;
/** No further playlist is loaded when the JS heap is this full (Android `heapTight(0.6)`). */
const HEAP_EXTRA = 0.6;
const XTREAM = /^(https?:\/\/[^/]+)\/get\.php\?.*?username=([^&]+).*?password=([^&]+)/;
/** Android `PlaylistStore.UA`, sent for the category requests. */
const BROWSER_UA =
  'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
/** Progress of a list built from the API is shown every 64 K. */
const SHOW_EVERY = 65_536;
const CATEGORY_ACTIONS = ['get_vod_categories', 'get_series_categories', 'get_live_categories'];

/** Android `PlaylistStore.key`: hash of the trimmed address. */
export const keyOf = (url: string): number => javaHashCode(url.trim());
const binName = (u: string) => `pl_${keyOf(u)}.bin`;
const gzName = (u: string) => `pl_${keyOf(u)}.m3u.gz`;
/** Android `apiKey`: this login loads through player_api.php, get.php failed before. */
const apiKey = (u: string) => `xt_api_${keyOf(u)}`;
/** Android `backupKey`: `[main server, backup…]` of an Xtream login. */
const backupKey = (u: string) => `xt_backup_${keyOf(u)}`;

/** Download stopped before the end: retried like a lost connection, never stored. */
class IncompleteDownload extends Error {}

function abortError(): Error {
  const e = new Error('Cancelled');
  e.name = 'AbortError';
  return e;
}

/** Display name from an address: the file name of an upload, otherwise the host. */
export function hostOf(url: string): string {
  if (url.startsWith('file://')) {
    const file = url.slice(url.lastIndexOf('/') + 1);
    const dot = file.lastIndexOf('.');
    const base = dot < 0 ? file : file.slice(0, dot);
    return base.trim() === '' ? 'Playlist' : base;
  }
  try {
    return new URL(url).hostname || 'Playlist';
  } catch {
    return 'Playlist';
  }
}

/** Gzips the list into [out] while it arrives; [end] finishes the compression, the caller commits. */
function gzipInto(out: ChunkWriter) {
  const cs = new CompressionStream('gzip');
  const w = cs.writable.getWriter();
  const reading = (async () => {
    const r = cs.readable.getReader();
    for (;;) {
      const { done, value } = await r.read();
      if (done) return;
      out.add(value);
    }
  })();
  reading.catch(() => {});
  return {
    write(b: Uint8Array) {
      w.write(b as Uint8Array<ArrayBuffer>).catch(() => {});
    },
    async end() {
      await w.close();
      await reading;
    },
    abort() {
      w.abort().catch(() => {});
      void out.abort();
    },
  };
}

/**
 * A decoder when [charset] is not UTF-8: the stored whole list is UTF-8 text, as on Android
 * (which writes the decoded lines through a UTF-8 writer), and is read back as UTF-8.
 */
function recoder(charset: string): TextDecoder | null {
  try {
    const dec = new TextDecoder(charset);
    return dec.encoding === 'utf-8' ? null : dec;
  } catch {
    return null; // unknown label: read as UTF-8 (LinePump), so stored as it came
  }
}

/** Charset from a Content-Type header; UTF-8 when none. */
function charsetOf(contentType: string | undefined): string {
  const m = /charset=\s*"?([^";\s]+)/i.exec(contentType ?? '');
  return m ? m[1]! : 'utf-8';
}

const setEq = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  a.size === b.size && [...a].every((x) => b.has(x));

/** Changes when the list on screen would change (Android `sig`). */
function sig(l: readonly Item[]): number {
  let s = l.length | 0;
  for (const i of l) s = (Math.imul(s, 31) + javaHashCode(i.id)) | 0;
  return s;
}

/** Text for the user; German keys for `tr`. */
const friendly = (e: unknown) =>
  e instanceof ParseStop ? MSG_TOO_BIG : PlaylistLogic.friendlyError(e);

export type PlaylistStore = ReturnType<typeof createPlaylistStore>;

export function createPlaylistStore(d: PlaylistStoreDeps) {
  const prefs = () => openPrefs(d.prefs, 'ipvio', 0);
  const langPrefs = () => openPrefs(d.prefs, 'ipvio_lang', d.profile);
  const heapOf = d.heap ?? jsHeap;
  const report = d.report ?? ((m: string) => console.warn(m));
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const gzip = d.gzip ?? typeof CompressionStream !== 'undefined';
  const large = d.large;

  let lists: PL[] = [];
  let active = 0;
  let inited: Promise<void> | null = null;
  let persisting: Promise<void> = Promise.resolve();
  let loaded: Loaded | null = null;
  let busy = false;
  let cancelled = false;
  let askNext = false;
  let transfer: HttpTransfer | null = null;
  let xapi: XtreamApi | null = null;
  /** "Also show": keys ([keyOf]) of the further shown playlists. */
  let multi = new Set<number>();
  /** Loaded further playlists by address, in no order ([extraUrls] gives it). */
  const extras = new Map<string, Loaded>();
  let merged = Merged.EMPTY;
  let sourceNames: string[] = [];
  let catOrder = new Map<string, number>();
  let epgUrls: string[] = [];
  /** Duplicate movies hidden in "All", by "source|movie key". */
  let twins = new Map<string, Item>();
  let extraError: string | null = null;
  /** Address of the list being parsed; the other lists in memory count against [budget]. */
  let parsing: string | null = null;
  const state: LoadState = {
    loading: false,
    phase: '',
    bytesRead: 0,
    totalBytes: -1,
    done: false,
    error: null,
    refreshError: null,
  };
  const listeners = new Set<() => void>();

  const set = (s: Partial<LoadState>) => {
    Object.assign(state, s);
    listeners.forEach((f) => f());
  };
  /** A load or re-parse starts. */
  const begin = (phase: string) =>
    set({ loading: true, error: null, phase, bytesRead: 0, totalBytes: -1, done: false });

  // ---------------------------------------------------------------- saved playlists

  async function ensureOnce(): Promise<void> {
    // Chunks of a write that never finished (crash, power loss): Android deletes old .part/.tmp files.
    await dropUnfinished(large, 'pl_').catch(() => {});
    const p = prefs();
    // The encrypted version first; an old plain-text one is adopted and replaced.
    const enc = p.getString('lists_enc');
    const dec = enc !== null ? await d.secrets.decrypt(enc) : null;
    // Kept (see persist) in case the login can still be recovered.
    if (enc !== null && dec === null) report('The saved playlist list could not be decrypted');
    try {
      const a: unknown = JSON.parse(dec ?? p.getString('lists', '[]')!);
      // Like Android's JSONArray loop: an invalid entry ends the list.
      for (const o of a as { name?: unknown; url?: unknown }[]) {
        if (typeof o?.name !== 'string' || typeof o.url !== 'string') break;
        lists.push({ name: o.name, url: o.url });
      }
    } catch {
      /* broken saved list: start empty, like Android */
    }
    const old = p.getString('url');
    if (lists.length === 0 && old !== null) lists.push({ name: hostOf(old), url: old });
    active = Math.min(Math.max(p.getInt('active', 0), 0), Math.max(lists.length - 1, 0));
    multi = MultiLogic.decodeKeys(p.getString('multi'));
    initHostFailover(d.prefs);
    syncFailover();
    if (enc === null && lists.length > 0) await persist();
  }

  /** Reads the saved playlists once; every other call waits for that. */
  function init(): Promise<void> {
    inited ??= ensureOnce();
    return inited;
  }

  function persist(): Promise<void> {
    persisting = persisting.then(async () => {
      const json = JSON.stringify(lists.map((l) => ({ name: l.name, url: l.url })));
      const token = await d.secrets.encrypt(json);
      const p = prefs();
      const prev = p.getString('lists_enc');
      const unreadable = prev !== null && (await d.secrets.decrypt(prev)) === null;
      const e = p
        .edit()
        .putInt('active', active)
        .putString('multi', MultiLogic.encodeKeys(multi))
        .remove('url');
      // Never replace an unreadable saved list without keeping it.
      if (unreadable && !p.contains('lists_enc_unreadable'))
        e.putString('lists_enc_unreadable', prev);
      if (token !== null) e.putString('lists_enc', token).remove('lists');
      else e.putString('lists', json).remove('lists_enc');
      e.commit();
    });
    return persisting;
  }

  // ---------------------------------------------------------------- backup servers (Xtream)

  /** Playlist URL passed to [setBackups] that may not be in [lists] yet (new playlist while it loads). */
  let adding: string | null = null;

  /** Saved `[main, backup…]` of [u], null when none or unreadable. */
  function savedGroup(u: string): string[] | null {
    try {
      const a: unknown = JSON.parse(prefs().getString(backupKey(u)) ?? 'null');
      if (Array.isArray(a) && a.length > 0 && a.every((x) => typeof x === 'string')) return a;
    } catch {
      /* unreadable: treated as none, like Android's runCatching */
    }
    return null;
  }

  /**
   * Hands the groups to the failover: one per Xtream playlist (plus [adding]), also for playlists
   * without backups, so their requests never go to another playlist's servers. Saved groups of
   * playlists that no longer exist (a failed add, a changed password) are ignored.
   */
  function syncFailover(): void {
    const urls = lists.map((l) => l.url);
    if (adding !== null && !urls.includes(adding)) urls.push(adding);
    setGroups(
      urls.flatMap((u) => {
        const base = XtreamLogic.fromUrl(u)?.base;
        return base === undefined ? [] : [savedGroup(u) ?? [base]];
      }),
    );
  }

  /** Saved backup servers of an Xtream playlist (without the main server), otherwise empty. */
  function backups(u: string): string[] {
    return savedGroup(u)?.slice(1) ?? [];
  }

  // ---------------------------------------------------------------- remembered load job

  async function pending(): Promise<Pending | null> {
    const p = prefs();
    const enc = p.getString('pending_enc');
    const dec = enc !== null ? await d.secrets.decrypt(enc) : null;
    return LoadLogic.decodePending(dec ?? p.getString('pending'));
  }

  async function writePending(v: Pending | null): Promise<void> {
    const text = v ? LoadLogic.encodePending(v) : null;
    const token = text !== null ? await d.secrets.encrypt(text) : null;
    const e = prefs().edit();
    if (text === null) e.remove('pending_enc').remove('pending');
    else if (token !== null) e.putString('pending_enc', token).remove('pending');
    else e.putString('pending', text).remove('pending_enc');
    e.commit(); // at once: a crash right afterwards must not lose it
  }

  async function clearPending(): Promise<void> {
    await writePending(null);
    // A finished or cancelled add no longer needs its own failover group (see [adding])
    if (adding !== null) {
      adding = null;
      syncFailover();
    }
  }

  async function failPending(msg: string): Promise<void> {
    const p = await pending().catch(() => null);
    if (p) await writePending({ ...p, state: LoadLogic.FAILED, msg });
  }

  // ---------------------------------------------------------------- cache

  async function readHeaderOf(u: string): Promise<Cached | null> {
    const src = await openFile(large, binName(u));
    if (!src) return null;
    try {
      return await readHeader(src, u);
    } catch {
      await removeFile(large, binName(u)).catch(() => {});
      return null;
    }
  }

  async function readCacheOf(
    u: string,
    hidden: ReadonlySet<string>,
    check?: () => void,
  ): Promise<Cached | null> {
    const src = await openFile(large, binName(u));
    if (!src) return null;
    try {
      return await readCache(src, u, hidden, check);
    } catch (e) {
      if (e instanceof ParseStop) return null;
      if (cancelled) throw e;
      await removeFile(large, binName(u)).catch(() => {});
      return null;
    }
  }

  async function writeCacheOf(u: string, l: Loaded): Promise<void> {
    const w = new ChunkWriter(large, binName(u));
    try {
      // One chunk at a time, so the whole cache is never in memory next to the list
      for (const c of writeCache(u, l.items, l.epg, l.order, l.counts, l.bytes, l.hidden)) {
        w.add(c);
        await w.written();
      }
      await w.commit();
    } catch {
      await w.abort().catch(() => {}); // like Android: no cache, the list loads from the network next time
    }
  }

  async function deleteFiles(u: string): Promise<void> {
    await removeFile(large, binName(u)).catch(() => {});
    await removeFile(large, gzName(u)).catch(() => {});
    await large.delete(catchupFile(u)).catch(() => {});
  }

  function saveTypeCounts(u: string, items: readonly Item[]): void {
    const t: TypeCounts = { live: 0, movies: 0, series: 0 };
    for (const i of items) {
      if (i.kind === 'LIVE') t.live++;
      else if (i.kind === 'MOVIE') t.movies++;
      else t.series++;
    }
    prefs()
      .edit()
      .putString(`cnt_${keyOf(u)}`, PlaylistCountLogic.encode(t))
      .apply();
  }

  // ---------------------------------------------------------------- loading

  const hiddenLangs = () => LangTagLogic.decode(langPrefs().getString('hidden', ''));

  function budget(): number {
    const h = heapOf();
    if (!h) return Number.POSITIVE_INFINITY;
    return LoadLogic.budget(h.limit) - (parsing === null ? 0 : inMemory(parsing));
  }

  /**
   * Every 2,000 entries: stop on cancel, and before memory runs out (a notice beats a crash).
   * The shown bytes are checked against the budget because webOS 25 freezes
   * `performance.memory.usedJSHeapSize` (at 10,000,000 on the 55UR80), so the heap check alone
   * (Android `heapTight(0.85)`) never fires there; the heap limit it is based on is real.
   */
  function guard(shownBytes = 0): void {
    if (cancelled) throw abortError();
    if (shownBytes > budget()) throw new ParseStop('Speicher');
    const h = heapOf();
    if (h && h.used > h.limit * HEAP_STOP) throw new ParseStop('Speicher');
  }

  function epgFor(u: string, fromList: readonly string[]): string[] {
    const urls = [...fromList];
    const m = XTREAM.exec(u);
    if (m) urls.push(`${m[1]}/xmltv.php?username=${m[2]}&password=${m[3]}`);
    return [...new Set(urls)];
  }

  function show(l: Loaded): void {
    loaded = l;
    rebuild();
  }

  // ---------------------------------------------------------------- "Also show" and content modes

  const modePrefs = () => openPrefs(d.prefs, 'ipvio_plmode', 0);
  const modeKey = (u: string) => `m_${javaHashCode(PlaylistLogic.normalizeUrl(u) ?? u.trim())}`;
  const modeOf = (u: string) => PlaylistModeLogic.coerce(modePrefs().getInt(modeKey(u), 0));
  /** Hidden languages of [u] plus its content mode (Android `PlaylistMode.withMode`). */
  const hiddenFor = (u: string) => PlaylistModeLogic.withMode(modeOf(u), hiddenLangs());
  const nameOf = (u: string) => lists.find((l) => l.url === u)?.name ?? hostOf(u);
  const isShown = (i: number) =>
    i === active || (i >= 0 && i < lists.length && multi.has(keyOf(lists[i]!.url)));

  /** Further shown playlists (without the active one), in list order. */
  const extraUrls = () => lists.filter((_, i) => i !== active && isShown(i)).map((l) => l.url);

  /**
   * Shown bytes of the lists in memory other than [u]. webOS 25 freezes the heap reading (see
   * [guard]), so a further list must fit in the budget next to them.
   */
  function inMemory(u: string): number {
    let n = 0;
    for (const l of [loaded, ...extras.values()])
      if (l !== null && l.url !== u) n += LoadLogic.estimate(l.bytes, l.hidden);
    return n;
  }

  /** Builds the shown list from the active and the loaded further playlists. */
  function rebuild(): void {
    const l = loaded;
    if (l === null) {
      merged = Merged.EMPTY;
      sourceNames = [];
      catOrder = new Map();
      epgUrls = [];
      twins = new Map();
      set({});
      return;
    }
    const urls = extraUrls();
    for (const u of [...extras.keys()]) if (!urls.includes(u)) extras.delete(u);
    const ex = urls.flatMap((u) => extras.get(u) ?? []);
    const all = [l, ...ex];
    const names = all.map((x) => nameOf(x.url));
    // The content mode of each playlist applies before merging
    const m = MultiLogic.merge(
      all.map((x) => PlaylistModeLogic.filter(modeOf(x.url), x.items)),
      names,
    );
    const t = new Map<string, Item>();
    if (m.shadow.size > 0)
      for (const it of m.items) {
        const k = `${it.src}|${movieKey(it)}`;
        if (m.shadow.has(it.id) && !t.has(k)) t.set(k, it);
      }
    twins = t;
    merged = m;
    sourceNames = names;
    epgUrls = [...new Set(all.flatMap((x) => x.epg))];
    catOrder = MultiLogic.mergeOrder(all.map((x) => x.order));
    set({});
  }

  /** Further playlists: [network] = from the server, otherwise only missing ones (cache first). */
  async function loadExtras(network: boolean): Promise<void> {
    const urls = extraUrls();
    extraError = null;
    if (urls.length === 0) {
      if (extras.size > 0) {
        extras.clear();
        rebuild();
      }
      return;
    }
    let changed = false;
    const was = parsing;
    try {
      for (const u of urls) {
        if (!network && extras.has(u)) continue;
        if (cancelled) throw abortError();
        parsing = u;
        const h = heapOf();
        if (budget() <= 0 || (h && h.used > h.limit * HEAP_EXTRA)) {
          extraError = MSG_EXTRA_MEMORY;
          break;
        }
        set({ phase: 'Weitere Playlist wird geladen: ' + nameOf(u) });
        let r: Loaded | null;
        try {
          r = await loadExtra(u, network);
        } catch (e) {
          rethrowAbort(e);
          // Server not reachable: take the stored state if there is one
          const old = network ? await loadExtra(u, false, false).catch(() => null) : null;
          if (old === null) extraError = `${nameOf(u)}: ${friendly(e)}`;
          r = old;
        }
        if (r !== null) {
          extras.set(u, r);
          changed = true;
        }
      }
    } finally {
      parsing = was;
    }
    if (changed || [...extras.keys()].some((u) => !urls.includes(u))) rebuild();
  }

  /** One further playlist: stored copy unless [network], else (and if allowed) a download. */
  async function loadExtra(u: string, network: boolean, download = true): Promise<Loaded | null> {
    const hidden = hiddenFor(u);
    if (!network) {
      const l = await localList(u, hidden, true);
      if (l !== null || !download) return l;
    }
    const { parsed, gz } = await downloadWithRetry(u, hidden);
    if (parsed.counts.size === 0) {
      void gz?.abort();
      throw new PlaylistError(MSG_EMPTY);
    }
    const l: Loaded = {
      url: u,
      items: parsed.items,
      epg: epgFor(u, parsed.epgUrls),
      order: await fetchOrder(u),
      counts: parsed.counts,
      bytes: parsed.bytes,
      hidden,
    };
    if (cancelled) {
      void gz?.abort();
      throw abortError();
    }
    await writeCacheOf(u, l);
    await saveParsed(large, u, parsed.catchup);
    await gz?.commit().catch(() => gz.abort());
    return l;
  }

  /**
   * One download, parsed while it arrives; [gzOut] gets the gzipped whole list, committed by the
   * caller. An Xtream get.php list ([xtream]) must start like M3U (else the API is tried, Android
   * `looksLikeM3u` on the downloaded file) and its group names are collected for the cut-list check.
   */
  async function downloadAndParse(
    u: string,
    hidden: ReadonlySet<string>,
    gzOut: ChunkWriter | null,
    xtream = false,
  ): Promise<Downloaded> {
    const parser = d.parser(hidden, guard);
    const groups = xtream ? new Set<string>() : null;
    let head = !xtream;
    const line = (l: string) => {
      if (!head) {
        if (/^[\uFEFF \t]*$/.test(l)) return;
        if (!XtreamLogic.looksLikeM3u(l)) throw new PlaylistError(MSG_INVALID);
        head = true;
      }
      if (groups && l.startsWith('#EXTINF')) {
        const g = LoadLogic.groupTitle(l);
        if (g !== null) groups.add(LoadLogic.normGroup(g));
      }
      parser.line(l);
    };
    let pump = null as LinePump | null;
    let recode = null as TextDecoder | null;
    const utf8 = new TextEncoder();
    let total = -1;
    let read = 0;
    let tail = new Uint8Array(0);
    const gz = gzOut ? gzipInto(gzOut) : null;
    set({
      phase: 'Verbindung zum Server wird aufgebaut …',
      bytesRead: 0,
      totalBytes: -1,
      done: false,
    });
    const t = d.stream(
      {
        url: u,
        headers: {
          'User-Agent': uaFor(d.prefs, u, d.appVersion),
          Accept: '*/*',
          'Accept-Language': 'en-US,en;q=0.9,de;q=0.8',
        },
        timeoutMs: READ_TIMEOUT_MS,
      },
      {
        onHead: (h) => {
          if (h.status < 200 || h.status > 299)
            throw new PlaylistError(PlaylistLogic.httpError(h.status));
          const cs = charsetOf(h.headers['content-type']);
          pump = new LinePump(line, cs);
          recode = recoder(cs);
          set({ phase: 'Playlist wird heruntergeladen …' });
        },
        onChunk: (b) => {
          pump!.push(b);
          gz?.write(recode ? utf8.encode(recode.decode(b, { stream: true })) : b);
          read += b.length;
          // The last 4 KB, for the cut-off check of a list without a size
          const last = new Uint8Array(Math.min(4096, tail.length + b.length));
          const fromB = Math.min(b.length, last.length);
          last.set(tail.subarray(tail.length - (last.length - fromB)));
          last.set(b.subarray(b.length - fromB), last.length - fromB);
          tail = last;
        },
        onProgress: (r, tot) => {
          total = tot;
          set({ bytesRead: r, totalBytes: tot });
        },
      },
    );
    transfer = t;
    try {
      await t.done;
      if (cancelled) throw abortError();
      if (total > 0 && read < total) throw new IncompleteDownload();
      if (read === 0) throw new PlaylistError(MSG_NO_DATA);
      // Without a size, a cut-off end looks normal: check it (latin1, only the line structure matters)
      if (total <= 0 && LoadLogic.tailLooksCut(String.fromCharCode(...tail)))
        throw new IncompleteDownload();
      pump!.end();
      if (!head) throw new PlaylistError(MSG_INVALID);
      const parsed = parser.end();
      if (gz && recode) gz.write(utf8.encode(recode.decode()));
      await gz?.end();
      return { parsed, gz: gzOut, unsized: total <= 0, groups };
    } catch (e) {
      gz?.abort();
      throw e;
    } finally {
      transfer = null;
    }
  }

  const gzWriter = (u: string) => (gzip ? new ChunkWriter(large, gzName(u)) : null);
  const isAbort = (e: unknown) => e instanceof Error && e.name === 'AbortError';
  /** For a step whose failure is not the load's (Android's runCatching that lets cancellation through). */
  const rethrowAbort = (e: unknown) => {
    if (cancelled || isAbort(e)) throw e;
  };

  /**
   * Android `download`: an Xtream login tries get.php first; when that fails, is no list or
   * arrives cut off, the list is built from player_api.php, and that is remembered for the login.
   */
  async function download(u: string, hidden: ReadonlySet<string>): Promise<Downloaded> {
    const acct = XtreamLogic.fromUrl(u);
    if (acct === null) return downloadAndParse(u, hidden, gzWriter(u));
    if (prefs().getBoolean(apiKey(u), false)) return apiOrList(u, acct, hidden);
    let got: Downloaded;
    try {
      got = await downloadAndParse(u, hidden, gzWriter(u), true);
    } catch (e) {
      if (e instanceof PlaylistError) return apiInstead(u, acct, hidden, e);
      // A cut get.php: the API sends JSON, where a cut always fails instead of looking like a short list
      if (e instanceof IncompleteDownload)
        return apiInstead(u, acct, hidden, new PlaylistError(MSG_INCOMPLETE));
      throw e;
    }
    if (got.unsized && (await missesCategories(acct, got.groups!))) {
      void got.gz?.abort();
      return apiInstead(u, acct, hidden, new PlaylistError(MSG_INCOMPLETE));
    }
    if (cancelled) {
      void got.gz?.abort();
      throw abortError();
    }
    return got;
  }

  /**
   * The API is the known-good path for this login. If it delivers an incomplete list (no films
   * although the provider has film categories), the marker goes and get.php is tried once.
   */
  async function apiOrList(
    u: string,
    acct: Acct,
    hidden: ReadonlySet<string>,
  ): Promise<Downloaded> {
    try {
      return await downloadApi(u, acct, hidden);
    } catch (e) {
      if (!(e instanceof PlaylistError) || !e.incomplete) throw e;
      prefs().edit().remove(apiKey(u)).apply();
      return downloadAndParse(u, hidden, gzWriter(u));
    }
  }

  /** get.php failed: load through the API and remember that. If it fails too, the clearer error counts. */
  async function apiInstead(
    u: string,
    acct: Acct,
    hidden: ReadonlySet<string>,
    first: PlaylistError,
  ): Promise<Downloaded> {
    if (cancelled) throw abortError();
    try {
      const r = await downloadApi(u, acct, hidden);
      prefs().edit().putBoolean(apiKey(u), true).apply();
      return r;
    } catch (e) {
      // Cancelled, or too big for memory (webOS parses while loading, Android after): not the API's fault
      if (cancelled || isAbort(e) || e instanceof ParseStop || e instanceof RangeError) throw e;
      if (e instanceof PlaylistError && e.message.startsWith('Zugang abgelehnt')) throw e;
      throw first;
    }
  }

  /** The list built from the provider's API ([XtreamApi]), parsed and gzipped like a download. */
  async function downloadApi(
    u: string,
    acct: Acct,
    hidden: ReadonlySet<string>,
  ): Promise<Downloaded> {
    const parser = d.parser(hidden, guard);
    const gzOut = gzWriter(u);
    const gz = gzOut ? gzipInto(gzOut) : null;
    const utf8 = new TextEncoder();
    let text = ''; // gzipped in pieces: one `TextEncoder` call per line is slow on the TV
    // Shown bytes = the list so far + movies and series waiting or being added. Never goes
    // backwards when a waiting part is taken back after it was added.
    let listN = 0;
    let tempN = 0;
    let best = 0;
    let shown = 0;
    const progress = () => {
      best = Math.max(best, listN + tempN);
      if (best - shown >= SHOW_EVERY) {
        shown = best;
        set({ bytesRead: best });
      }
    };
    set({ bytesRead: 0, totalBytes: -1, done: false });
    const api = createXtreamApi({
      stream: d.stream,
      ua: uaFor(d.prefs, u, d.appVersion),
      timeoutMs: READ_TIMEOUT_MS,
    });
    xapi = api;
    try {
      const n = await api.write(
        acct,
        (l) => {
          parser.line(l);
          listN += l.length + 1;
          if (gz) {
            text += l + '\n';
            if (text.length >= SHOW_EVERY) {
              gz.write(utf8.encode(text));
              text = '';
            }
          }
          progress();
        },
        {
          onPhase: (phase) => set({ phase }),
          check: () => {
            if (cancelled) throw abortError();
          },
          onTempBytes: (k) => {
            tempN += k;
            progress();
          },
        },
      );
      if (n === 0) throw new PlaylistError(MSG_EMPTY);
      const parsed = parser.end();
      if (gz && text !== '') gz.write(utf8.encode(text));
      await gz?.end();
      set({ bytesRead: best });
      return { parsed, gz: gzOut, unsized: false, groups: null };
    } catch (e) {
      gz?.abort();
      throw e;
    } finally {
      xapi = null;
    }
  }

  /** A small API request while loading; [cancel] stops it. */
  async function withApi<T>(ua: string, f: (api: XtreamApi) => Promise<T>): Promise<T> {
    const api = createXtreamApi({ stream: d.stream, ua, timeoutMs: READ_TIMEOUT_MS });
    xapi = api;
    try {
      return await f(api);
    } finally {
      xapi = null;
    }
  }

  /**
   * An Xtream get.php list without a size: true when most of the provider's live categories are
   * missing in it (cut off). If the provider does not answer, the list is accepted.
   */
  async function missesCategories(acct: Acct, found: ReadonlySet<string>): Promise<boolean> {
    const names = await withApi(BROWSER_UA, (api) => api.liveCategoryNames(acct));
    if (names.length < 5) return false;
    set({ phase: 'Playlist wird geprüft …' });
    return LoadLogic.missingCategories(names, found);
  }

  /** Android `fetchOrder`: the provider's category order (movies, series, live), empty when none. */
  async function fetchOrder(u: string): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    const m = XTREAM.exec(u);
    if (!m) return out;
    const base = `${m[1]}/player_api.php?username=${m[2]}&password=${m[3]}&action=`;
    await withApi(BROWSER_UA, async (api) => {
      for (const act of CATEGORY_ACTIONS) {
        if (cancelled) return;
        try {
          const a: unknown = JSON.parse(await api.text(base + act));
          if (!Array.isArray(a)) continue;
          (a as unknown[]).forEach((o, i) => {
            // Android's getJSONObject: an entry that is no object ends this answer
            if (o === null || typeof o !== 'object' || Array.isArray(o))
              throw new Error('no object');
            const v = (o as { category_name?: unknown }).category_name;
            const n = v === undefined || v === null ? '' : String(v);
            if (n.trim() !== '' && !out.has(n)) out.set(n, i);
          });
        } catch {
          /* this kind has no order */
        }
      }
    });
    return out;
  }

  /** Download with two more tries on a lost connection (each from the start). */
  async function downloadWithRetry(u: string, hidden: ReadonlySet<string>): Promise<Downloaded> {
    let last: unknown = null;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      try {
        return await download(u, hidden);
      } catch (e) {
        if (cancelled) throw abortError();
        if (!PlaylistLogic.retryable(e)) throw e;
        last = e;
        if (attempt < ATTEMPTS - 1) {
          set({ phase: 'Verbindung unterbrochen – neuer Versuch …' });
          await sleep(RETRY_WAIT_MS);
        }
      }
    }
    if (last instanceof IncompleteDownload) throw new PlaylistError(MSG_INCOMPLETE, true);
    throw last;
  }

  /** Parses the stored gzipped whole list. */
  async function parseGz(src: ChunkSource, hidden: ReadonlySet<string>): Promise<ParsedPlaylist> {
    const parser = d.parser(hidden, guard);
    const pump = new LinePump((l) => parser.line(l));
    const ds = new DecompressionStream('gzip');
    const w = ds.writable.getWriter();
    const r = ds.readable.getReader();
    let read = 0;
    const feed = (async () => {
      for (let i = 0; i < src.length; i++) {
        const c = await src.get(i);
        read += c.length;
        set({ bytesRead: read });
        await w.write(c as Uint8Array<ArrayBuffer>);
      }
      await w.close();
    })();
    feed.catch(() => {});
    try {
      for (;;) {
        const { done, value } = await r.read();
        if (done) break;
        pump.push(value);
      }
      await feed;
    } catch (e) {
      r.cancel().catch(() => {});
      throw e;
    }
    pump.end();
    return parser.end();
  }

  type Local = 'ok' | 'none' | 'failed';

  /**
   * The stored list: the cache if it was written for [hidden], otherwise (if allowed) the gzipped
   * whole list, parsed again and cached. Null = none; throws when the whole list fails to parse.
   */
  async function localList(
    u: string,
    hidden: Set<string>,
    allowGz: boolean,
  ): Promise<Loaded | null> {
    const head = await readHeaderOf(u);
    if (head) {
      const bin = await openFile(large, binName(u));
      // An old cache (whole list, no counts) far bigger than memory with no language chosen: not loaded
      const legacyTooBig =
        head.hidden === null &&
        [...hidden].every((h) => LangTagLogic.PSEUDO.has(h)) &&
        (bin?.length ?? 0) * CHUNK > budget();
      // The bytes of the shown languages, known from the head, decide before reading (see [guard])
      const fits = LoadLogic.fits(head.bytes, hidden, budget());
      if (fits && !legacyTooBig && (head.hidden === null || setEq(head.hidden, hidden))) {
        const cached = await readCacheOf(u, hidden, () => guard());
        if (cached && cached.counts.size > 0)
          return {
            url: u,
            items: cached.items,
            epg: cached.epg,
            order: cached.order,
            counts: cached.counts,
            bytes: cached.bytes,
            hidden,
          };
      }
    }
    const gz = allowGz ? await openFile(large, gzName(u)) : null;
    if (!gz) return null;
    set({
      phase: 'Titel werden eingelesen …',
      bytesRead: 0,
      totalBytes: gz.length * CHUNK,
      done: false,
    });
    const p = await parseGz(gz, hidden);
    if (p.counts.size === 0) return null;
    const l: Loaded = {
      url: u,
      items: p.items,
      epg: head && head.epg.length > 0 ? head.epg : epgFor(u, p.epgUrls),
      order: head?.order ?? new Map(),
      counts: p.counts,
      bytes: p.bytes,
      hidden,
    };
    set({ phase: 'Playlist wird gespeichert …', done: true });
    await writeCacheOf(u, l);
    await saveParsed(large, u, p.catchup);
    return l;
  }

  /** The stored active list on screen ([localList]); a failed parse shows its error. */
  async function fromLocal(u: string, hidden: Set<string>, allowGz: boolean): Promise<Local> {
    try {
      const l = await localList(u, hidden, allowGz);
      if (l === null) return 'none';
      show(l);
      return 'ok';
    } catch (e) {
      if (cancelled) throw abortError();
      set({ error: friendly(e) });
      return 'failed';
    }
  }

  async function finishSave(u: string): Promise<void> {
    const idx = lists.findIndex((l) => l.url === u);
    if (idx >= 0) active = idx;
    else {
      lists.push({ name: hostOf(u), url: u });
      active = lists.length - 1;
    }
    await persist();
    syncFailover();
    await clearPending();
  }

  async function loadInner(url: string, o: LoadOptions): Promise<boolean> {
    await init();
    const save = o.save ?? false;
    const u = PlaylistLogic.normalizeUrl(url);
    if (u === null) {
      set({ error: 'Bitte eine gültige Adresse eingeben (beginnt mit http:// oder https://).' });
      return false;
    }
    begin('Gespeicherte Playlist wird gelesen …');
    if (save) {
      const prev = await pending();
      await writePending(LoadLogic.started(prev, u, o.resumed ?? false));
    }
    // shortcut: `askNext`/forceAsk is remembered but nothing asks yet; the language question comes with T-087.
    const hidden = hiddenFor(u);
    parsing = u;
    let usedCache = false;
    try {
      if (loaded === null)
        usedCache = (await fromLocal(u, hidden, o.skipNetworkWhenCached ?? false)) === 'ok';
      // Further shown playlists straight from their cache (fast start)
      if (usedCache) await loadExtras(false).catch(rethrowAbort);
      if (usedCache && o.skipNetworkWhenCached) {
        if (save) await finishSave(u);
        return true;
      }
      // The stored list is on screen: refresh a few seconds later, so the first screens are not slowed down
      const wait = refreshDelayMs(usedCache, !o.startup);
      if (wait > 0) await sleep(wait);
      set({ error: null });
      const before = loaded ? sig(loaded.items) : null;
      const { parsed, gz } = await downloadWithRetry(u, hidden);
      if (parsed.counts.size === 0) {
        void gz?.abort();
        throw new PlaylistError(MSG_EMPTY);
      }
      set({ done: true, phase: 'Kategorien werden sortiert …' });
      const order = await fetchOrder(u);
      if (cancelled) {
        void gz?.abort();
        throw abortError();
      }
      set({ phase: 'Playlist wird gespeichert …' });
      const l: Loaded = {
        url: u,
        items: parsed.items,
        epg: epgFor(u, parsed.epgUrls),
        order,
        counts: parsed.counts,
        bytes: parsed.bytes,
        hidden,
      };
      await writeCacheOf(u, l);
      saveTypeCounts(u, l.items);
      await saveParsed(large, u, parsed.catchup);
      // The stored whole list is replaced only now, after the cache (Android `commitGz`)
      await gz?.commit().catch(() => gz.abort());
      if (before !== sig(l.items) || !usedCache || !loaded || !setEq(hidden, loaded.hidden))
        show(l);
      else loaded = { ...l, items: loaded.items };
      // Renew the further shown playlists from the server as well
      await loadExtras(true);
      if (save) await finishSave(u);
      askNext = false;
      set({ refreshError: null });
      return true;
    } catch (e) {
      if (cancelled || (e instanceof Error && e.name === 'AbortError')) {
        if (save) await failPending(MSG_CANCEL);
        set({ error: MSG_CANCEL });
        return false;
      }
      const msg = friendly(e);
      if (e instanceof ParseStop) askNext = true;
      if (loaded === null || save) set({ error: msg });
      else set({ refreshError: msg });
      if (save) await failPending(msg);
      return usedCache;
    }
  }

  /** Loads a playlist ([LoadOptions]). Resolves false on failure; the message is in [state]. */
  async function load(url: string, o: LoadOptions = {}): Promise<boolean> {
    if (busy) return loaded !== null;
    busy = true;
    cancelled = false;
    try {
      return await loadInner(url, o);
    } finally {
      busy = false;
      parsing = null;
      set({ loading: false });
    }
  }

  return {
    init,
    get lists(): readonly PL[] {
      return lists;
    },
    get active(): number {
      return active;
    },
    get loaded(): Loaded | null {
      return loaded;
    },
    get state(): Readonly<LoadState> {
      return state;
    },
    /** A failed load was too big; the next one asks for languages (T-087). */
    get askNext(): boolean {
      return askNext;
    },
    /** All shown playlists merged ("Also show"); "All" shows `merged.visible()`. */
    get merged(): Merged {
      return merged;
    },
    /** Names of the shown playlists: 0 = active, then the others in list order. */
    get sourceNames(): readonly string[] {
      return sourceNames;
    },
    /** Category order of all shown playlists (main first). */
    get catOrder(): ReadonlyMap<string, number> {
      return catOrder;
    },
    /** TV guide addresses of all shown playlists. */
    get epgUrls(): readonly string[] {
      return epgUrls;
    },
    /** Notice when a further playlist could not be loaded (a German key, may end in a name). */
    get extraError(): string | null {
      return extraError;
    },

    /** Called on every change of [state] or [loaded]; returns the unsubscribe. */
    subscribe(f: () => void): () => void {
      listeners.add(f);
      return () => listeners.delete(f);
    },

    savedUrl(): string | null {
      return lists[active]?.url ?? null;
    },

    async activate(i: number): Promise<void> {
      await init();
      if (i < 0 || i >= lists.length) return;
      active = i;
      await persist();
    },

    /**
     * Makes playlist [i] the main list (Android `switchTo`): read from its cache, downloaded only
     * when there is none. A running load is left alone.
     */
    // shortcut: no in-memory snapshot (Android `switchFromMemory`), the cache is read again; add one if switching feels slow.
    async switchTo(i: number): Promise<void> {
      await init();
      if (i < 0 || i >= lists.length || busy) return;
      active = i;
      // Loading before the list is emptied: no "No channels yet" frame in between
      set({ loading: true });
      loaded = null;
      rebuild();
      // No await before `load`: it takes the lock at once, so no other load slips in after the emptying
      const loading = load(lists[i]!.url, { skipNetworkWhenCached: true });
      await persist();
      await loading;
    },

    isShown,

    /** Position of playlist [i] among the shown ones (0 = active), -1 = not shown. */
    shownIndex(i: number): number {
      if (i < 0 || i >= lists.length) return -1;
      if (i === active) return 0;
      if (!isShown(i)) return -1;
      return 1 + lists.filter((_, k) => k !== active && k < i && isShown(k)).length;
    },

    /** Shows a playlist additionally (or no longer); call [applyMulti] afterwards. */
    async setShown(i: number, on: boolean): Promise<void> {
      await init();
      if (i < 0 || i >= lists.length || i === active) return;
      const k = keyOf(lists[i]!.url);
      if (on) multi.add(k);
      else multi.delete(k);
      await persist();
    },

    /** The "Also show" selection changed: loads missing playlists and merges again. False = busy. */
    async applyMulti(): Promise<boolean> {
      await init();
      if (loaded === null) return true;
      if (busy) return false;
      busy = true;
      cancelled = false;
      try {
        set({ loading: true, error: null });
        await loadExtras(false);
      } catch {
        /* cancelled */
      } finally {
        busy = false;
        set({ loading: false });
      }
      return true;
    },

    /** Content mode of a playlist (`PlaylistModeLogic`). */
    mode: modeOf,

    /** Saves the content mode; apply it with [reapplyLanguages], or [applyMode] if that is busy. */
    setMode(url: string, mode: number): void {
      modePrefs().edit().putInt(modeKey(url), PlaylistModeLogic.coerce(mode)).apply();
      set({});
    },

    /** Rebuilds the shown list after a mode change (no new download); a running load picks it up itself. */
    applyMode(): void {
      if (!busy) rebuild();
    },

    /** The same movie from source [k] that "All" hides (for the source filter), otherwise null. */
    twin(i: Item, k: number): Item | null {
      return i.kind === 'MOVIE' ? (twins.get(`${k}|${movieKey(i)}`) ?? null) : null;
    },

    inSource(i: Item, k: number): boolean {
      return merged.inSource(i, k);
    },

    /** Titles of one shown playlist (0 = active). */
    // shortcut: without Android's `shownOf` (parental T-056, dead links, ignored groups); add it with the store's shown filter.
    bySource(k: number): Item[] {
      return merged.items.filter((i) => merged.inSource(i, k));
    },

    /** Episodes of a lazy series, with the active playlist's User-Agent (`lazy-series.ts`). */
    episodeList(a: Acct, seriesId: string): Promise<Episode[] | null> {
      const u = lists[active]?.url;
      const ua = u === undefined ? BROWSER_UA : uaFor(d.prefs, u, d.appVersion);
      return createXtreamApi({ stream: d.stream, ua, timeoutMs: READ_TIMEOUT_MS }).episodeList(
        a,
        seriesId,
      );
    },

    async rename(i: number, name: string): Promise<void> {
      await init();
      if (i < 0 || i >= lists.length || name.trim() === '') return;
      lists = lists.map((l, k) => (k === i ? { name: name.trim(), url: l.url } : l));
      await persist();
      // The source names follow the new name; a running load rebuilds at its end
      if (busy) set({});
      else rebuild();
    },

    /** Removes a playlist, its stored files, backup servers and "Also show" entry (refresh plans follow with T-025). */
    async remove(i: number): Promise<void> {
      await init();
      if (i < 0 || i >= lists.length) return;
      const u = lists[i]!.url;
      await deleteFiles(u);
      prefs().edit().remove(backupKey(u)).apply();
      if (adding === u) adding = null;
      extras.delete(u);
      multi.delete(keyOf(u));
      lists = lists.filter((_, k) => k !== i);
      active = Math.min(Math.max(active, 0), Math.max(lists.length - 1, 0));
      await persist();
      syncFailover();
      if (lists.length === 0) loaded = null;
      rebuild();
    },

    pending,
    clearPending,

    backups,

    /**
     * Saves the backup servers of an Xtream playlist (empty and invalid entries are dropped, any
     * number), as `[main server, backup…]` so failover also applies while it is being added.
     */
    async setBackups(url: string, list: readonly string[]): Promise<void> {
      await init();
      const base = XtreamLogic.fromUrl(url)?.base;
      if (base === undefined) return;
      adding = url;
      const g = HostFailoverLogic.group(base, list);
      const e = prefs().edit();
      if (g.length > 1) e.putString(backupKey(url), JSON.stringify(g));
      else e.remove(backupKey(url));
      e.apply();
      syncFailover();
    },

    /** Servers of this playlist (main and backups) that were not reachable last time. */
    downServers(url: string): string[] {
      const base = XtreamLogic.fromUrl(url)?.base;
      if (base === undefined) return [];
      return [base, ...backups(url)].filter((h) => health(h)?.ok === false);
    },

    typeCounts(url: string): TypeCounts | null {
      return PlaylistCountLogic.decode(prefs().getString(`cnt_${keyOf(url)}`));
    },

    budget,
    /** Does this selection fit in memory? (Estimate from the last parse; unknown = yes.) */
    fits(hidden: ReadonlySet<string>): boolean {
      return LoadLogic.fits(loaded?.bytes ?? new Map(), hidden, budget());
    },

    /** Stored cache of [url] (also for the dev page). */
    readHeader: readHeaderOf,
    readCache: readCacheOf,
    writeCache: writeCacheOf,

    load,

    /**
     * The language filter changed: parse again without network (from the stored whole list or an
     * old cache); if neither exists, load normally. If the new selection does not fit, the old one
     * is restored. False = busy, try again later.
     */
    async reapplyLanguages(): Promise<boolean> {
      await init();
      const u = lists[active]?.url;
      if (u === undefined) return true;
      if (busy) return false;
      busy = true;
      cancelled = false;
      try {
        begin('Sprachauswahl wird angewendet …');
        const prev = loaded?.hidden ?? new Set<string>();
        // Little memory free: release the old list first, so old and new are never in memory at once
        const h = heapOf();
        if (h && h.used > h.limit * 0.45) loaded = null;
        parsing = u;
        const r = await fromLocal(u, hiddenFor(u), true);
        if (r === 'ok') {
          // Parse the further playlists again with the new selection
          extras.clear();
          await loadExtras(false).catch(rethrowAbort);
        } else if (r === 'none') {
          parsing = null;
          busy = false;
          await load(u);
        } else if (r === 'failed') {
          const msg = state.error;
          const back = [...prev].filter((x) => !LangTagLogic.PSEUDO.has(x));
          langPrefs()
            .edit()
            .putString('hidden', LangTagLogic.encode(back))
            .putBoolean('all', back.length === 0)
            .apply();
          if (loaded === null) await fromLocal(u, hiddenFor(u), true);
          set({ error: msg });
        }
        return true;
      } catch {
        return true; // cancelled
      } finally {
        busy = false;
        parsing = null;
        set({ loading: false });
      }
    },

    /** Cancels the running load (Back twice on the loading screen); saved data stays. */
    cancel(): void {
      cancelled = true;
      set({ error: MSG_CANCEL });
      transfer?.cancel();
      xapi?.cancel();
    },

    /** Forgets every playlist and its files. */
    async clear(): Promise<void> {
      await init();
      for (const l of lists) await deleteFiles(l.url);
      lists = [];
      loaded = null;
      multi = new Set();
      extras.clear();
      await persist();
      rebuild();
    },
  };
}
