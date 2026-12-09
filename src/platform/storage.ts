/**
 * Small key/value backend that the preferences mirror ([Prefs]) writes to. One
 * entry per Android SharedPreferences file (see ADR 0004): the entry name is the
 * scoped file name, the value is the file's JSON. A subset of the DOM `Storage`
 * API, so the real backend is a thin wrapper over `localStorage`.
 *
 * Platform layer: the only place that touches `localStorage`. The data layer
 * depends on this interface, never on the global, so the mirror runs under
 * Vitest (node, no DOM) against an in-memory store.
 */
export interface KeyValueStore {
  /** The stored value, or `null` when the entry does not exist. */
  getItem(name: string): string | null;
  /** Writes the entry. May throw (for example a quota error); callers handle it. */
  setItem(name: string, value: string): void;
  /** Removes the entry; a missing entry is not an error. */
  removeItem(name: string): void;
}

/** Backs the preferences mirror with the browser's `localStorage` (on the TV). */
export function localStorageStore(): KeyValueStore {
  return {
    getItem: (name) => localStorage.getItem(name),
    setItem: (name, value) => localStorage.setItem(name, value),
    removeItem: (name) => localStorage.removeItem(name),
  };
}

/**
 * In-memory store: the fallback when `localStorage` is unavailable, and the
 * backend the tests use. Seed it with initial entries to mimic saved data.
 */
export function memoryStore(seed?: Record<string, string>): KeyValueStore {
  const map = new Map<string, string>(seed ? Object.entries(seed) : undefined);
  return {
    getItem: (name) => (map.has(name) ? (map.get(name) as string) : null),
    setItem: (name, value) => {
      map.set(name, value);
    },
    removeItem: (name) => {
      map.delete(name);
    },
  };
}
