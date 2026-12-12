/**
 * The JS heap, for the playlist memory budget and guard (Android `Mem.kt`: `maxMemory`,
 * `heapTight`). Chromium's non-standard `performance.memory`, present since Chrome 7 and so on
 * every webOS TV; null elsewhere (tests, other browsers).
 */
export interface Heap {
  used: number;
  limit: number;
}

export function heap(): Heap | null {
  const m = (performance as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } })
    .memory;
  return m ? { used: m.usedJSHeapSize, limit: m.jsHeapSizeLimit } : null;
}
