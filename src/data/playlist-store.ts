import { LangTagLogic } from '../logic/lang-tag-logic';
import { LinePump } from '../logic/line-pump';
import { LoadLogic, type Pending } from '../logic/load-logic';
import { type Item, type ParsedPlaylist, ParseStop } from '../logic/models';
import {
  type Cached,
  CHUNK,
  type ChunkSource,
  CacheCorrupt,
  readCache,
  readHeader,
  writeCache,
} from '../logic/playlist-cache-io';
import { PlaylistCountLogic, type TypeCounts } from '../logic/playlist-count-logic';
import { PlaylistError, PlaylistLogic } from '../logic/playlist-logic';
import { refreshDelayMs } from '../logic/startup-logic';
import type { HttpRequest, HttpSink, HttpTransfer } from '../platform/http';
import type { LargeStore } from '../platform/large-store';
import { type Heap, heap as jsHeap } from '../platform/memory';
import type { KeyValueStore } from '../platform/storage';
import { javaHashCode } from './java-hash';
import { uaFor } from './playlist-ua';
import { openPrefs } from './prefs';
import type { Secrets } from './secrets';
import { isHostMismatch } from './tls-fallback';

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
 * Large files live in IndexedDB as chunks: `<name>` holds `{gen, n}` and the chunks are
 * `<name>/<gen>/<i>`. A new version is written under a new `gen` and the manifest is switched last,
 * like Android's write-to-tmp-then-rename.
 *
 * Not here yet: the parser (T-020, through [PlaylistStoreDeps.parser]); `normalizeUrl` (T-020);
 * the Xtream API, category order and cut-list check (T-021); backup servers (T-022); several
 * playlists, sublists and content modes (T-023); the language question and `askRequested` (T-024);
 * read-ahead at start and the refresh plans (T-025); demo mode (T-026); Stalker (T-061).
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
 * only counted; [check] must be called every 2,000 entries and may throw to stop.
 */
export interface PlaylistParser {
  line(l: string): void;
  end(): ParsedPlaylist;
}
export type ParserFactory = (hidden: ReadonlySet<string>, check: () => void) => PlaylistParser;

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

const READ_TIMEOUT_MS = 120_000; // Android `Net.withTimeouts(20, 120)`
const ATTEMPTS = 3;
const RETRY_WAIT_MS = 3000;
/** The guard stops parsing when the JS heap is this full (Android `heapTight(0.85)`). */
const HEAP_STOP = 0.85;
const XTREAM = /^(https?:\/\/[^/]+)\/get\.php\?.*?username=([^&]+).*?password=([^&]+)/;

/** Android `PlaylistStore.key`: hash of the trimmed address. */
export const keyOf = (url: string): number => javaHashCode(url.trim());
const binName = (u: string) => `pl_${keyOf(u)}.bin`;
const gzName = (u: string) => `pl_${keyOf(u)}.m3u.gz`;
/** Catch-up details from the list (written with T-020/T-039, deleted with the playlist). */
const cuName = (u: string) => `pl_${keyOf(u)}.cu`;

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

// ------------------------------------------------------------------ chunked files in IndexedDB

interface Manifest {
  gen: number;
  n: number;
}

let genSeq = 0;
const chunkKey = (name: string, gen: number, i: number) => `${name}/${gen}/${i}`;

async function dropChunks(large: LargeStore, name: string, m: Manifest): Promise<void> {
  for (let i = 0; i < m.n; i++) await large.delete(chunkKey(name, m.gen, i));
}

async function removeFile(large: LargeStore, name: string): Promise<void> {
  const m = await large.get<Manifest>(name);
  if (m) await dropChunks(large, name, m);
  await large.delete(name);
}

async function openFile(
  large: LargeStore,
  name: string,
): Promise<(ChunkSource & { gen: number }) | null> {
  const m = await large.get<Manifest>(name);
  if (!m) return null;
  return {
    gen: m.gen,
    length: m.n,
    get: async (i) => {
      const c = await large.get<Uint8Array>(chunkKey(name, m.gen, i));
      if (!c) throw new CacheCorrupt('Zwischenspeicher beschädigt');
      return c;
    },
  };
}

/** Collects pieces into chunks of about [CHUNK] bytes and writes them; [commit] switches to them. */
class ChunkWriter {
  private readonly gen = Date.now() * 1000 + (genSeq++ % 1000);
  private n = 0;
  private chain: Promise<void> = Promise.resolve();
  private pend: Uint8Array[] = [];
  private pendLen = 0;

  constructor(
    private readonly large: LargeStore,
    private readonly name: string,
  ) {}

  add(b: Uint8Array): void {
    this.pend.push(b);
    this.pendLen += b.length;
    if (this.pendLen >= CHUNK) this.flush();
  }

  private flush(): void {
    if (this.pendLen === 0) return;
    const one = this.pend.length === 1 ? this.pend[0]! : null;
    // A whole buffer is stored as it is; a view or several pieces are copied (IndexedDB stores the whole buffer).
    let c: Uint8Array;
    if (one && one.byteOffset === 0 && one.byteLength === one.buffer.byteLength) c = one;
    else {
      c = new Uint8Array(this.pendLen);
      let off = 0;
      for (const p of this.pend) {
        c.set(p, off);
        off += p.length;
      }
    }
    this.pend = [];
    this.pendLen = 0;
    const key = chunkKey(this.name, this.gen, this.n++);
    this.chain = this.chain.then(() => this.large.set(key, c));
    this.chain.catch(() => {});
  }

  async commit(): Promise<void> {
    this.flush();
    await this.chain;
    const old = await this.large.get<Manifest>(this.name);
    await this.large.set(this.name, { gen: this.gen, n: this.n });
    if (old && old.gen !== this.gen) await dropChunks(this.large, this.name, old);
  }

  async abort(): Promise<void> {
    this.pend = [];
    this.pendLen = 0;
    await this.chain.catch(() => {});
    await dropChunks(this.large, this.name, { gen: this.gen, n: this.n });
  }
}

/** Gzips the downloaded bytes into [out] while they arrive. */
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
    async finish() {
      await w.close();
      await reading;
      await out.commit();
    },
    abort() {
      w.abort().catch(() => {});
      void out.abort();
    },
  };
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

/** Text for the user; German keys for `tr` (Android `PlaylistLogic.friendlyError`). */
function friendly(e: unknown): string {
  if (e instanceof PlaylistError) return e.message;
  if (e instanceof ParseStop) return MSG_TOO_BIG;
  if (isHostMismatch(e))
    return 'Das Zertifikat des Anbieters passt nicht zur Server-Adresse. Beim Anbieter nach einer aktuellen Adresse fragen.';
  if (e instanceof Error && e.message === 'Timed out')
    return 'Zeitüberschreitung: Der Server antwortet nicht.';
  return 'Verbindung unterbrochen. Bitte erneut versuchen.';
}

// shortcut: every network error is retried (Android skips unknown hosts, refused connections and
// TLS errors); `fetch` and the service do not tell them apart yet. Upgrade when T-020's
// PlaylistLogic ports `retryable` with the service's error codes.
const retryable = (e: unknown) =>
  !(e instanceof PlaylistError) &&
  !(e instanceof ParseStop) &&
  !(e instanceof Error && e.name === 'AbortError') &&
  !isHostMismatch(e);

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

  // ---------------------------------------------------------------- saved playlists

  async function cleanupStale(): Promise<void> {
    // Chunks of a write that never finished (crash, power loss): Android deletes old .part/.tmp files.
    const keys = await large.keys();
    const gens = new Map<string, number>();
    for (const k of keys) {
      if (!k.startsWith('pl_') || k.includes('/')) continue;
      const m = await large.get<Manifest>(k);
      if (m && typeof m.gen === 'number') gens.set(k, m.gen);
    }
    for (const k of keys) {
      const p = k.split('/');
      if (p.length === 3 && k.startsWith('pl_') && gens.get(p[0]!) !== Number(p[1]))
        await large.delete(k);
    }
  }

  async function ensureOnce(): Promise<void> {
    await cleanupStale().catch(() => {});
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
      const e = p.edit().putInt('active', active).remove('url');
      // Never replace an unreadable saved list without keeping it.
      if (unreadable && !p.contains('lists_enc_unreadable'))
        e.putString('lists_enc_unreadable', prev);
      if (token !== null) e.putString('lists_enc', token).remove('lists');
      else e.putString('lists', json).remove('lists_enc');
      e.commit();
    });
    return persisting;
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
      for (const c of writeCache(u, l.items, l.epg, l.order, l.counts, l.bytes, l.hidden)) w.add(c);
      await w.commit();
    } catch {
      await w.abort().catch(() => {}); // like Android: no cache, the list loads from the network next time
    }
  }

  async function deleteFiles(u: string): Promise<void> {
    await removeFile(large, binName(u)).catch(() => {});
    await removeFile(large, gzName(u)).catch(() => {});
    await large.delete(cuName(u)).catch(() => {});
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
    return h ? LoadLogic.budget(h.limit) : Number.POSITIVE_INFINITY;
  }

  /** Every 2,000 entries: stop on cancel, and before the heap runs out (a notice beats a crash). */
  function guard(): void {
    if (cancelled) throw abortError();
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
    set({});
  }

  /** One download, parsed while it arrives; [gzOut] gets the gzipped whole list. */
  async function downloadAndParse(
    u: string,
    hidden: ReadonlySet<string>,
    gzOut: ChunkWriter | null,
  ): Promise<ParsedPlaylist> {
    const parser = d.parser(hidden, guard);
    let pump = null as LinePump | null;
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
          const p = new LinePump((l) => parser.line(l), charsetOf(h.headers['content-type']));
          pump = p;
          set({ phase: 'Playlist wird heruntergeladen …' });
        },
        onChunk: (b) => {
          pump!.push(b);
          gz?.write(b);
          read += b.length;
          // The last 4 KB, for the cut-off check of a list without a size
          const t2 = new Uint8Array(Math.min(4096, tail.length + b.length));
          const fromB = Math.min(b.length, t2.length);
          t2.set(tail.subarray(tail.length - (t2.length - fromB)));
          t2.set(b.subarray(b.length - fromB), t2.length - fromB);
          tail = t2;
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
      const parsed = parser.end();
      await gz?.finish();
      return parsed;
    } catch (e) {
      gz?.abort();
      throw e;
    } finally {
      transfer = null;
    }
  }

  /** Download with two more tries on a lost connection (each from the start). */
  async function downloadWithRetry(
    u: string,
    hidden: ReadonlySet<string>,
  ): Promise<ParsedPlaylist> {
    let last: unknown = null;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      try {
        return await downloadAndParse(u, hidden, gzip ? new ChunkWriter(large, gzName(u)) : null);
      } catch (e) {
        if (cancelled) throw abortError();
        if (!retryable(e)) throw e;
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

  /** The stored list: the cache if it was written for [hidden], otherwise (if allowed) the gzipped whole list. */
  async function fromLocal(u: string, hidden: Set<string>, allowGz: boolean): Promise<Local> {
    const head = await readHeaderOf(u);
    if (head) {
      const bin = await openFile(large, binName(u));
      // An old cache (whole list, no counts) far bigger than memory with no language chosen: not loaded
      const legacyTooBig =
        head.hidden === null &&
        [...hidden].every((h) => LangTagLogic.PSEUDO.has(h)) &&
        (bin?.length ?? 0) * CHUNK > budget();
      if (!legacyTooBig && (head.hidden === null || setEq(head.hidden, hidden))) {
        const cached = await readCacheOf(u, hidden, () => {
          if (cancelled) throw abortError();
        });
        if (cached && cached.counts.size > 0) {
          show({
            url: u,
            items: cached.items,
            epg: cached.epg,
            order: cached.order,
            counts: cached.counts,
            bytes: cached.bytes,
            hidden,
          });
          return 'ok';
        }
      }
    }
    const gz = allowGz ? await openFile(large, gzName(u)) : null;
    if (!gz) return 'none';
    try {
      set({
        phase: 'Titel werden eingelesen …',
        bytesRead: 0,
        totalBytes: gz.length * CHUNK,
        done: false,
      });
      const p = await parseGz(gz, hidden);
      if (p.counts.size === 0) return 'none';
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
    await writePending(null);
  }

  async function loadInner(
    url: string,
    save: boolean,
    skipNetworkWhenCached: boolean,
    resumed: boolean,
    startup: boolean,
  ): Promise<boolean> {
    await init();
    // shortcut: only trimmed; T-020 ports `PlaylistLogic.normalizeUrl` and calls it here.
    const u = url.trim();
    set({
      loading: true,
      error: null,
      phase: 'Gespeicherte Playlist wird gelesen …',
      bytesRead: 0,
      totalBytes: -1,
      done: false,
    });
    if (save) {
      const prev = await pending();
      await writePending(LoadLogic.started(prev, u, resumed));
    }
    // shortcut: `askNext`/forceAsk is remembered but nothing asks yet; the language question comes with T-024.
    const hidden = hiddenLangs();
    let usedCache = false;
    if (loaded === null) usedCache = (await fromLocal(u, hidden, skipNetworkWhenCached)) === 'ok';
    if (usedCache && skipNetworkWhenCached) {
      if (save) await finishSave(u);
      return true;
    }
    // The stored list is on screen: refresh a few seconds later, so the first screens are not slowed down
    const wait = refreshDelayMs(usedCache, !startup);
    if (wait > 0) await sleep(wait);
    set({ error: null });
    const before = loaded ? sig(loaded.items) : null;
    try {
      const parsed = await downloadWithRetry(u, hidden);
      if (parsed.counts.size === 0) throw new PlaylistError(MSG_EMPTY);
      set({ done: true, phase: 'Playlist wird gespeichert …' });
      const l: Loaded = {
        url: u,
        items: parsed.items,
        epg: epgFor(u, parsed.epgUrls),
        // shortcut: no category order yet; the Xtream API fetch (`fetchOrder`) comes with T-021.
        order: new Map(),
        counts: parsed.counts,
        bytes: parsed.bytes,
        hidden,
      };
      await writeCacheOf(u, l);
      saveTypeCounts(u, l.items);
      if (before !== sig(l.items) || !usedCache || !loaded || !setEq(hidden, loaded.hidden))
        show(l);
      else loaded = { ...l, items: loaded.items };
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

  /**
   * Loads a playlist. [save] = newly added (adopted into the list only on success, remembered
   * before), [resumed] = continued automatically, [startup] = the silent start refresh.
   * Resolves false on failure; the message is in [state].
   */
  async function load(
    url: string,
    o: {
      save?: boolean;
      skipNetworkWhenCached?: boolean;
      resumed?: boolean;
      startup?: boolean;
    } = {},
  ): Promise<boolean> {
    if (busy) return loaded !== null;
    busy = true;
    cancelled = false;
    try {
      return await loadInner(
        url,
        o.save ?? false,
        o.skipNetworkWhenCached ?? false,
        o.resumed ?? false,
        o.startup ?? false,
      );
    } finally {
      busy = false;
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
    /** A failed load was too big; the next one asks for languages (T-024). */
    get askNext(): boolean {
      return askNext;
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

    async rename(i: number, name: string): Promise<void> {
      await init();
      if (i < 0 || i >= lists.length || name.trim() === '') return;
      lists = lists.map((l, k) => (k === i ? { name: name.trim(), url: l.url } : l));
      await persist();
    },

    /** Removes a playlist and its stored files (refresh plans, backup servers and "Also show" follow with T-022 to T-025). */
    async remove(i: number): Promise<void> {
      await init();
      if (i < 0 || i >= lists.length) return;
      const u = lists[i]!.url;
      await deleteFiles(u);
      lists = lists.filter((_, k) => k !== i);
      active = Math.min(Math.max(active, 0), Math.max(lists.length - 1, 0));
      await persist();
      if (lists.length === 0) {
        loaded = null;
        set({});
      }
    },

    pending,
    clearPending: () => writePending(null),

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
        set({
          loading: true,
          error: null,
          phase: 'Sprachauswahl wird angewendet …',
          bytesRead: 0,
          totalBytes: -1,
          done: false,
        });
        const prev = loaded?.hidden ?? new Set<string>();
        // Little memory free: release the old list first, so old and new are never in memory at once
        const h = heapOf();
        if (h && h.used > h.limit * 0.45) loaded = null;
        const r = await fromLocal(u, hiddenLangs(), true);
        if (r === 'none') {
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
          if (loaded === null) await fromLocal(u, hiddenLangs(), true);
          set({ error: msg });
        }
        return true;
      } catch {
        return true; // cancelled
      } finally {
        busy = false;
        set({ loading: false });
      }
    },

    /** Cancels the running load (Back twice on the loading screen); saved data stays. */
    cancel(): void {
      cancelled = true;
      set({ error: MSG_CANCEL });
      transfer?.cancel();
    },

    /** Forgets every playlist and its files. */
    async clear(): Promise<void> {
      await init();
      for (const l of lists) await deleteFiles(l.url);
      lists = [];
      loaded = null;
      await persist();
      set({});
    },
  };
}
