import { CHUNK, type ChunkSource, corrupt } from '../logic/playlist-cache-io';
import type { LargeStore } from '../platform/large-store';

/**
 * Large files in a [LargeStore] (IndexedDB) as chunks: `<name>` holds the manifest `{gen, n}`
 * and the chunks are `<name>/<gen>/<i>`. A new version is written under a new `gen` and the
 * manifest switches last, like Android's write-to-tmp-then-rename: a crash leaves the old
 * version readable, and [dropUnfinished] removes the leftovers at the next start.
 */

interface Manifest {
  gen: number;
  n: number;
}

let genSeq = 0;
const chunkKey = (name: string, gen: number, i: number) => `${name}/${gen}/${i}`;

async function dropChunks(large: LargeStore, name: string, m: Manifest): Promise<void> {
  for (let i = 0; i < m.n; i++) await large.delete(chunkKey(name, m.gen, i));
}

export async function removeFile(large: LargeStore, name: string): Promise<void> {
  const m = await large.get<Manifest>(name);
  if (m) await dropChunks(large, name, m);
  await large.delete(name);
}

/** The stored chunks of [name], or null when there is no such file. */
export async function openFile(large: LargeStore, name: string): Promise<ChunkSource | null> {
  const m = await large.get<Manifest>(name);
  if (!m) return null;
  return {
    length: m.n,
    get: async (i) => {
      const c = await large.get<Uint8Array>(chunkKey(name, m.gen, i));
      if (!c) throw corrupt();
      return c;
    },
  };
}

/** Deletes chunks of files whose names start with [prefix] that no manifest points to. */
export async function dropUnfinished(large: LargeStore, prefix: string): Promise<void> {
  const keys = await large.keys();
  const gens = new Map<string, number>();
  for (const k of keys) {
    if (!k.startsWith(prefix) || k.includes('/')) continue;
    const m = await large.get<Manifest>(k);
    if (m && typeof m.gen === 'number') gens.set(k, m.gen);
  }
  for (const k of keys) {
    const p = k.split('/');
    if (p.length === 3 && k.startsWith(prefix) && gens.get(p[0]!) !== Number(p[1]))
      await large.delete(k);
  }
}

/** Collects pieces into chunks of about [CHUNK] bytes and writes them; [commit] switches to them. */
export class ChunkWriter {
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

  /** Resolves when every full chunk so far is stored (lets a writer wait instead of piling up chunks). */
  written(): Promise<void> {
    return this.chain;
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
