import type { Episode, Item } from '../logic/models';
import { MultiLogic } from '../logic/multi-logic';
import { type Acct, XtreamLogic } from '../logic/xtream-logic';

export interface LazySeriesDeps {
  /** `XtreamApi.episodeList` with the active playlist's User-Agent; null = no usable answer. */
  episodeList(a: Acct, seriesId: string): Promise<Episode[] | null>;
  now?: () => number;
}

const MAX_AGE_MS = 30 * 60_000;

/**
 * Series with a placeholder: Android `LazySeries.kt` (1.4.8 `f4a0360`). A series from the Xtream
 * API has one entry in the list; its episodes are fetched here when it is opened or played, one
 * request instead of tens of thousands while loading. The result is kept for 30 minutes.
 * Stalker placeholders join with T-062.
 */
export function createLazySeries(d: LazySeriesDeps) {
  const now = d.now ?? Date.now;
  const done = new Map<string, { item: Item; at: number }>();

  const isStub = (i: Item) => XtreamLogic.isLazy(i);

  /** The series with its real episodes if already loaded; otherwise the series itself. */
  function full(i: Item): Item {
    if (!isStub(i)) return i;
    const h = done.get(i.id);
    return h && now() - h.at < MAX_AGE_MS ? h.item : i;
  }

  return {
    isStub,
    full,
    loaded: (i: Item) => !isStub(i) || full(i) !== i,

    /** Loads the episodes; null = the provider does not answer (network, login) or has none. */
    async load(i: Item): Promise<Item | null> {
      const have = full(i);
      if (have !== i) return have;
      const urls = XtreamLogic.lazyUrls(i);
      if (urls.length === 0) return i;
      let eps: Episode[] | null = null;
      for (const [url, label] of urls) {
        const p = XtreamLogic.parseLazy(url);
        const l = p && (await d.episodeList(p[0], p[1]));
        if (!l) continue;
        eps =
          eps === null ? l : MultiLogic.mergeEpisodes(eps, l, label.trim() === '' ? '2' : label);
      }
      if (eps === null || eps.length === 0) return null;
      const r = Object.assign({}, i, { episodes: eps });
      done.set(i.id, { item: r, at: now() });
      return r;
    },
  };
}

export type LazySeries = ReturnType<typeof createLazySeries>;
