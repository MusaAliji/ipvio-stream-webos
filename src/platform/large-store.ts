/**
 * Async key/value store for large data: the playlist cache, the TV guide (EPG)
 * and metadata (ADR 0004). This data is too big for `localStorage` and is never
 * part of a backup. A second database holds the secrets key (`src/data/secrets.ts`),
 * because a `CryptoKey` cannot be put in `localStorage`. On the TV it lives in IndexedDB ([indexedDbLargeStore], in
 * `indexed-db.ts`); tests and non-browser contexts use [memoryLargeStore].
 */
export interface LargeStore {
  /** The value for [key], or `undefined` when absent. */
  get<T>(key: string): Promise<T | undefined>;
  /** Writes [value] under [key]. Rejects on failure (for example a quota error). */
  set(key: string, value: unknown): Promise<void>;
  /** Removes [key]; a missing key is not an error. */
  delete(key: string): Promise<void>;
  /** Removes every key. */
  clear(): Promise<void>;
  /** Every stored key. */
  keys(): Promise<string[]>;
}

/** In-memory [LargeStore]: the fallback without IndexedDB, and the test backend. */
export function memoryLargeStore(): LargeStore {
  const map = new Map<string, unknown>();
  return {
    get: <T>(key: string) => Promise.resolve(map.get(key) as T | undefined),
    set: (key, value) => {
      map.set(key, value);
      return Promise.resolve();
    },
    delete: (key) => {
      map.delete(key);
      return Promise.resolve();
    },
    clear: () => {
      map.clear();
      return Promise.resolve();
    },
    keys: () => Promise.resolve([...map.keys()]),
  };
}
