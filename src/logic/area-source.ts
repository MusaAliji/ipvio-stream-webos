import type { Item } from './models';

/** What [createAreaSource] reads from the playlist store. */
export interface Sources {
  readonly sourceNames: readonly string[];
  inSource(i: Item, k: number): boolean;
  twin(i: Item, k: number): Item | null;
}

/**
 * Which playlist is shown per area when several are shown ("Also show"): Android `AreaSource.kt`
 * with `LiveSource` (1.4.8 `f4a0360`). Tabs: 1 movies, 2 series, 3 Live TV; -1 = all playlists.
 * The index is the position in the store's `sourceNames`. Kept for the session only, as on Android.
 */
export function createAreaSource(store: Sources) {
  const chosen = new Map<number, number>();
  return {
    /** Chosen source for [tab]; -1 = all, or the choice no longer exists. */
    get(tab: number): number {
      const k = chosen.get(tab) ?? -1;
      const n = store.sourceNames.length;
      return k >= 0 && k < n && n > 1 ? k : -1;
    },

    set(tab: number, k: number): void {
      if (tab >= 1 && tab <= 3) chosen.set(tab, k);
    },

    /**
     * Only titles of source [k] for [tab] (1 movies, 2 series); other kinds stay. A duplicate movie
     * hidden in "All" is replaced by this source's copy.
     */
    filter(items: readonly Item[], tab: number, k: number): readonly Item[] {
      if (k < 0 || tab < 1 || tab > 2) return items;
      const kind = tab === 1 ? 'MOVIE' : 'SERIES';
      const seen = new Set<string>();
      const out: Item[] = [];
      for (const i of items) {
        if (i.kind !== kind) {
          out.push(i);
          continue;
        }
        const r = store.inSource(i, k) ? i : store.twin(i, k);
        if (r !== null && !seen.has(r.id)) {
          seen.add(r.id);
          out.push(r);
        }
      }
      return out;
    },
  };
}
