/**
 * "Recently added" (issue 22): newest first by the provider's added date. Without any date (older
 * caches, M3U lists) the list keeps the old order (last entry of the playlist first). Port of
 * Android `RecentSortLogic.kt` (1.4.8 `f4a0360`).
 */
export const RecentSortLogic = {
  newestFirst<T>(items: readonly T[], added: (t: T) => number): T[] {
    if (!items.some((t) => added(t) > 0)) return items.slice().reverse();
    // Index tie-break: Kotlin's sort is stable, Chromium 53's `sort` is not above 10 items.
    return items
      .map((t, i) => ({ t, i, a: added(t) }))
      .sort((x, y) => y.a - x.a || x.i - y.i)
      .map((x) => x.t);
  },
};
