import { LangTagLogic } from './lang-tag-logic';
import { type Episode, type Item, KINDS, StringPool, type Variant } from './models';
import { TitleText } from './title-text';

/**
 * Binary cache of a playlist, Android `PlaylistCacheIO.kt` (1.4.8 `f4a0360`), byte for byte
 * (big-endian like `DataOutputStream`, texts as UTF-8 with an int length, -1 = null).
 * Version 6 holds only the shown languages, and in the head the count and bytes per language of
 * the whole list and the languages hidden at that time; 3 to 5 are still read.
 *
 * The bytes live in chunks (IndexedDB values, `src/data/playlist-store.ts`). The reader asks for
 * the next chunk only when a value runs past the loaded ones, so a large cache is never one buffer
 * and hidden languages are skipped without building their entries.
 */

export const CACHE_VERSION = 6;
/** Bytes per stored chunk. */
export const CHUNK = 1 << 20;
const MAX_STR = 1 << 20; // 1 MB per text: anything larger can only be a corrupt cache
const MAX_COUNT = 2_000_000;

/** [hidden] = languages hidden when written (v5+); null = the cache holds the whole list (v3/v4). */
export interface Cached {
  items: Item[];
  epg: string[];
  order: Map<string, number>;
  counts: Map<string, number>;
  /** Bytes per language of the whole list (memory estimate); empty for v3/v4. */
  bytes: Map<string, number>;
  hidden: Set<string> | null;
}

/** The stored chunks, read one at a time. */
export interface ChunkSource {
  readonly length: number;
  get(index: number): Promise<Uint8Array>;
}

/** Android's message "Zwischenspeicher beschädigt": the stored cache cannot be read. */
export class CacheCorrupt extends Error {}

export const corrupt = () => new CacheCorrupt('Zwischenspeicher beschädigt');

// ------------------------------------------------------------------ UTF-8
// Coded here, byte by byte: on the 55UR80 one `TextEncoder.encode` call costs about 80 µs and one
// `TextDecoder.decode` about 38 µs, which made 100,000 entries (a million short texts) take
// 51 s to write and 25 s to read. `TextDecoder` stays for long texts and broken bytes.

/** Bytes of [s] in UTF-8; a lone surrogate becomes U+FFFD, as with `TextEncoder`. */
function utf8Length(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n++;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && isLow(s.charCodeAt(i + 1))) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

const isLow = (c: number) => c >= 0xdc00 && c <= 0xdfff;

/** Longer texts go through `TextDecoder`, where one call is cheap next to the work. */
const MANUAL_MAX = 4096;
const decoder = new TextDecoder();
/** UTF-16 units of one text; at most one per byte. */
const units = new Uint16Array(MANUAL_MAX);

/** [b] from [p] to [end] as UTF-8; broken bytes are replaced as `TextDecoder` does. */
function decodeUtf8(b: Uint8Array, p: number, end: number): string {
  if (end - p > MANUAL_MAX) return decoder.decode(b.subarray(p, end));
  let k = 0;
  const cont = (k: number) => k < end && (b[k]! & 0xc0) === 0x80;
  for (let i = p; i < end;) {
    const c = b[i]!;
    if (c < 0x80) {
      units[k++] = c;
      i++;
    } else if (c >= 0xc2 && c < 0xe0 && cont(i + 1)) {
      units[k++] = ((c & 31) << 6) | (b[i + 1]! & 63);
      i += 2;
    } else if (c >= 0xe0 && c < 0xf0 && cont(i + 1) && cont(i + 2)) {
      const cp = ((c & 15) << 12) | ((b[i + 1]! & 63) << 6) | (b[i + 2]! & 63);
      if (cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff)) return decoder.decode(b.subarray(p, end));
      units[k++] = cp;
      i += 3;
    } else if (c >= 0xf0 && c < 0xf5 && cont(i + 1) && cont(i + 2) && cont(i + 3)) {
      const cp =
        ((c & 7) << 18) | ((b[i + 1]! & 63) << 12) | ((b[i + 2]! & 63) << 6) | (b[i + 3]! & 63);
      if (cp < 0x10000 || cp > 0x10ffff) return decoder.decode(b.subarray(p, end));
      units[k++] = 0xd800 + ((cp - 0x10000) >> 10);
      units[k++] = 0xdc00 + ((cp - 0x10000) & 1023);
      i += 4;
    } else return decoder.decode(b.subarray(p, end));
  }
  return String.fromCharCode.apply(null, units.subarray(0, k) as unknown as number[]);
}

// ------------------------------------------------------------------ writing

class Out {
  /** Full chunks not yet handed out. */
  chunks: Uint8Array[] = [];
  private buf: Uint8Array;
  private pos = 0;

  constructor(private readonly size: number) {
    this.buf = new Uint8Array(size);
  }

  private byte(v: number): void {
    this.buf[this.pos++] = v;
    if (this.pos === this.size) {
      this.chunks.push(this.buf);
      this.buf = new Uint8Array(this.size);
      this.pos = 0;
    }
  }

  int(v: number): void {
    this.byte((v >>> 24) & 255);
    this.byte((v >>> 16) & 255);
    this.byte((v >>> 8) & 255);
    this.byte(v & 255);
  }

  long(v: number): void {
    const hi = Math.floor(v / 4294967296);
    this.int(hi);
    this.int(v - hi * 4294967296);
  }

  str(s: string | null): void {
    if (s === null) return this.int(-1);
    this.int(utf8Length(s));
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c < 0x80) this.byte(c);
      else if (c < 0x800) {
        this.byte(0xc0 | (c >> 6));
        this.byte(0x80 | (c & 63));
      } else if (c >= 0xd800 && c <= 0xdbff && isLow(s.charCodeAt(i + 1))) {
        const cp = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00);
        this.byte(0xf0 | (cp >> 18));
        this.byte(0x80 | ((cp >> 12) & 63));
        this.byte(0x80 | ((cp >> 6) & 63));
        this.byte(0x80 | (cp & 63));
      } else {
        if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
        this.byte(0xe0 | (c >> 12));
        this.byte(0x80 | ((c >> 6) & 63));
        this.byte(0x80 | (c & 63));
      }
    }
  }

  /** The full chunks so far; with [last] also the rest. */
  take(last = false): Uint8Array[] {
    if (last && this.pos > 0) this.chunks.push(this.buf.slice(0, this.pos));
    const out = this.chunks;
    this.chunks = [];
    return out;
  }
}

function writeItem(o: Out, i: Item): void {
  o.str(i.id);
  o.int(KINDS.indexOf(i.kind));
  o.str(i.lang);
  o.str(i.title);
  o.int(i.year ?? -1);
  o.str(i.url);
  o.str(i.logo);
  o.str(i.group);
  o.str(i.quality);
  o.str(i.tvgId);
  o.int(i.episodes.length);
  for (const e of i.episodes) {
    o.int(e.season);
    o.int(e.num);
    o.str(e.title);
    o.str(e.url);
    o.str(e.quality);
    o.int(e.variants.length);
    for (const v of e.variants) {
      o.str(v.url);
      o.str(v.label);
      o.str(v.quality);
      o.str(v.lang);
    }
  }
  o.long(i.added);
}

/**
 * Writes version 6, handing out each chunk of [chunkSize] bytes as soon as it is full, so the
 * caller can store it before the next one is built. [list] = the shown entries; [counts]/[bytes]
 * describe the whole list. Without [counts] they are counted from [list] (which then holds everything).
 */
export function* writeCache(
  url: string,
  list: readonly Item[],
  epg: readonly string[],
  order: ReadonlyMap<string, number>,
  counts: ReadonlyMap<string, number> | null = null,
  bytes: ReadonlyMap<string, number> = new Map(),
  hidden: ReadonlySet<string> = new Set(),
  chunkSize: number = CHUNK,
): Generator<Uint8Array> {
  const o = new Out(chunkSize);
  o.int(CACHE_VERSION);
  o.str(url.trim());
  o.int(epg.length);
  for (const e of epg) o.str(e);
  o.int(order.size);
  for (const [k, v] of order) {
    o.str(k);
    o.int(v);
  }
  o.str(LangTagLogic.encode(hidden));
  let c = counts;
  if (c === null) {
    const m = new Map<string, number>();
    for (const i of list) m.set(i.lang, (m.get(i.lang) ?? 0) + 1);
    c = m;
  }
  o.int(c.size);
  for (const [k, v] of c) {
    o.str(k);
    o.int(v);
  }
  o.int(bytes.size);
  for (const [k, v] of bytes) {
    o.str(k);
    o.long(v);
  }
  o.int(list.length);
  for (const i of list) {
    writeItem(o, i);
    if (o.chunks.length > 0) yield* o.take();
  }
  yield* o.take(true);
}

// ------------------------------------------------------------------ reading
// Lists grow by index, not `push`: the legacy build's core-js replaces `Array.prototype.push` on
// every Chrome (its V8 length check fails), and that version cost seconds per 100,000 entries on the 55UR80.

/** Thrown inside a read step when a value runs past the loaded chunks. */
const UNDERFLOW = { underflow: true };

class In {
  buf = new Uint8Array(0);
  pos = 0;
  private next = 0;

  constructor(private readonly src: ChunkSource) {}

  /** Appends the next chunk to what is left; false when there is none. */
  async more(): Promise<boolean> {
    if (this.next >= this.src.length) return false;
    const c = await this.src.get(this.next++);
    const rest = this.buf.subarray(this.pos);
    const b = new Uint8Array(rest.length + c.length);
    b.set(rest);
    b.set(c, rest.length);
    this.buf = b;
    this.pos = 0;
    return true;
  }

  private need(n: number): void {
    if (this.pos + n > this.buf.length) throw UNDERFLOW;
  }

  int(): number {
    this.need(4);
    const b = this.buf;
    const p = this.pos;
    this.pos += 4;
    return (b[p]! << 24) | (b[p + 1]! << 16) | (b[p + 2]! << 8) | b[p + 3]!;
  }

  long(): number {
    const hi = this.int();
    return hi * 4294967296 + (this.int() >>> 0);
  }

  count(): number {
    const n = this.int();
    if (n < 0 || n > MAX_COUNT) throw corrupt();
    return n;
  }

  private len(): number {
    const n = this.int();
    if (n > MAX_STR) throw corrupt();
    if (n > 0) this.need(n);
    return n;
  }

  str(): string | null {
    const n = this.len();
    if (n < 0) return null;
    const s = decodeUtf8(this.buf, this.pos, this.pos + n);
    this.pos += n;
    return s;
  }

  skipStr(): void {
    const n = this.len();
    if (n > 0) this.pos += n;
  }
}

/** Runs [f] from the current position, loading chunks until it fits; EOF = corrupt. */
async function step<T>(r: In, f: () => T): Promise<T> {
  for (;;) {
    const mark = r.pos;
    try {
      return f();
    } catch (e) {
      if (e !== UNDERFLOW) throw e;
      r.pos = mark;
      if (!(await r.more())) throw corrupt();
    }
  }
}

interface Head {
  version: number;
  epg: string[];
  order: Map<string, number>;
  hidden: Set<string> | null;
  counts: Map<string, number> | null;
  bytes: Map<string, number>;
}

function head(r: In, url: string): Head | null {
  const version = r.int();
  if (version < 3 || version > 6) return null;
  if (r.str() !== url.trim()) return null;
  const epg: string[] = [];
  for (let k = r.count(); k > 0; k--) epg[epg.length] = r.str() ?? '';
  const order = new Map<string, number>();
  for (let k = r.count(); k > 0; k--) {
    const key = r.str() ?? '';
    order.set(key, r.int());
  }
  if (version < 5) return { version, epg, order, hidden: null, counts: null, bytes: new Map() };
  const hidden = LangTagLogic.decode(r.str());
  const counts = new Map<string, number>();
  for (let k = r.count(); k > 0; k--) {
    const key = r.str() ?? '';
    counts.set(key, r.int());
  }
  const bytes = new Map<string, number>();
  for (let k = r.count(); k > 0; k--) {
    const key = r.str() ?? '';
    bytes.set(key, r.long());
  }
  return { version, epg, order, hidden, counts, bytes };
}

function skipItemRest(r: In, version: number): void {
  r.skipStr(); // title
  r.int(); // year
  for (let k = 0; k < 5; k++) r.skipStr(); // URL, logo, category, quality, tvg-id
  for (let n = r.count(); n > 0; n--) {
    r.int();
    r.int();
    r.skipStr();
    r.skipStr();
    r.skipStr();
    for (let v = r.count(); v > 0; v--) for (let k = 0; k < 4; k++) r.skipStr();
  }
  if (version >= 6) r.long();
}

/** One entry: its language (always counted) and the entry, or null when its language is hidden. */
function readItem(
  r: In,
  version: number,
  pool: StringPool,
  hidden: ReadonlySet<string>,
): [string, Item | null] {
  const id = r.str() ?? '';
  const kind = KINDS[r.int()];
  if (kind === undefined) throw corrupt();
  let lang = version >= 4 ? pool.of(r.str() ?? LangTagLogic.UNKNOWN) : null;
  if (lang !== null && LangTagLogic.hides(hidden, lang, kind)) {
    skipItemRest(r, version);
    return [lang, null];
  }
  // Older caches still hold titles with "&amp;" or "|EN|": cleaned while reading
  const rawTitle = r.str() ?? '';
  const title = kind === 'LIVE' ? TitleText.decode(rawTitle) : TitleText.title(rawTitle);
  const y = r.int();
  const url = r.str() ?? '';
  const logo = r.str();
  const group = pool.of(r.str() ?? '');
  const quality = pool.ofOrNull(r.str());
  const tvgId = r.str();
  const episodes: Episode[] = [];
  for (let n = r.count(); n > 0; n--) {
    const season = r.int();
    const num = r.int();
    const et = pool.of(r.str() ?? '');
    const eu = r.str() ?? '';
    const eq = pool.ofOrNull(r.str());
    const vars: Variant[] = [];
    for (let v = r.count(); v > 0; v--) {
      const vu = r.str() ?? '';
      const label = pool.of(r.str() ?? '');
      const vq = pool.ofOrNull(r.str());
      vars[vars.length] = { url: vu, label, quality: vq, lang: pool.ofOrNull(r.str()) };
    }
    // Older caches hold single sources as a list: dropped as the parser does (saves memory)
    episodes[episodes.length] = {
      season,
      num,
      title: et,
      url: eu,
      variants: vars.length > 1 ? vars : [],
      quality: eq,
    };
  }
  const added = version >= 6 ? r.long() : 0;
  if (lang === null) {
    lang = pool.of(LangTagLogic.of(group, rawTitle, kind === 'LIVE'));
    if (LangTagLogic.hides(hidden, lang, kind)) return [lang, null];
  }
  const item: Item = {
    id,
    kind,
    title,
    year: y < 0 ? null : y,
    url,
    logo,
    group,
    episodes,
    quality,
    tvgId,
    lang,
    src: 0,
    added,
  };
  return [lang, item];
}

/**
 * Only the head: EPG addresses, category order, counts and the languages hidden at that time.
 * Null when it belongs to another address or has an unknown version.
 */
export async function readHeader(src: ChunkSource, url: string): Promise<Cached | null> {
  const r = new In(src);
  const h = await step(r, () => head(r, url));
  if (!h) return null;
  return {
    items: [],
    epg: h.epg,
    order: h.order,
    counts: h.counts ?? new Map(),
    bytes: h.bytes,
    hidden: h.hidden,
  };
}

/**
 * Reads the cache without the [hidden] languages (they are still counted). Null when it belongs
 * to another address or has an unknown version; a damaged cache rejects with [CacheCorrupt].
 * [check] runs every 2,000 entries (memory guard, cancel) and may throw to stop.
 */
export async function readCache(
  src: ChunkSource,
  url: string,
  hidden: ReadonlySet<string>,
  check?: () => void,
): Promise<Cached | null> {
  const r = new In(src);
  const h = await step(r, () => head(r, url));
  if (!h) return null;
  const n = await step(r, () => r.count());
  const pool = new StringPool();
  const counts = new Map<string, number>();
  const items: Item[] = [];
  let k = 0;
  let start = 0;
  while (k < n) {
    try {
      for (; k < n; k++) {
        start = r.pos;
        const [lang, it] = readItem(r, h.version, pool, hidden);
        counts.set(lang, (counts.get(lang) ?? 0) + 1);
        if (it) items[items.length] = it;
        if (check && k % 2000 === 1999) check();
      }
    } catch (e) {
      if (e !== UNDERFLOW) throw e;
      // An entry ran past the loaded chunks: load more and read it again.
      r.pos = start;
      if (!(await r.more())) throw corrupt();
    }
  }
  return {
    items,
    epg: h.epg,
    order: h.order,
    counts: h.counts ?? counts,
    bytes: h.bytes,
    hidden: h.hidden,
  };
}
