import { type Episode, type Item, movieKey, type Variant } from './models';
import { toIntOrNull } from './resume-logic';
import { XtreamLogic } from './xtream-logic';

/**
 * "Also show": several playlists at once, Android `MultiLogic.kt` (1.4.8 `f4a0360`).
 *
 * - Channels: all stay (each source has its own addresses); Live TV can filter by source.
 * - Movies: the same title + year from a later source is hidden in "All" ([Merged.shadow]),
 *   but stays reachable through the source filter.
 * - Series: the same series from several sources becomes one series; the same episode from a
 *   further source becomes a variant of the episode, labelled with the playlist name. The series
 *   id stays, so Continue watching, My list and history are kept.
 * - The same id twice (e.g. the same playlist twice): only the first entry counts.
 *
 * Stalker placeholders join with T-062 (`StalkerLogic.isLazy`).
 */
export class Merged {
  constructor(
    readonly items: Item[],
    /** Ids not shown in "All" (duplicate movies of later sources). */
    readonly shadow: ReadonlySet<string>,
    /** Series from several sources: id → bit mask of the sources (bit k = source k). */
    readonly seriesSrc: ReadonlyMap<string, number>,
  ) {}

  static readonly EMPTY = new Merged([], new Set(), new Map());

  /** Everything "All" shows. */
  visible(): Item[] {
    return this.shadow.size === 0 ? this.items : this.items.filter((i) => !this.shadow.has(i.id));
  }

  /** Does the title belong to source [k]? */
  inSource(i: Item, k: number): boolean {
    if (i.src === k) return true;
    const m = this.seriesSrc.get(i.id);
    return m !== undefined && k >= 0 && k <= 30 && ((m >> k) & 1) === 1;
  }
}

const bit = (k: number) => 1 << Math.min(Math.max(k, 0), 30);
const epKey = (e: Episode) => e.season * 4294967296 + (e.num >>> 0);
const ownVariants = (e: Episode): Variant[] =>
  e.variants.length > 0 ? e.variants : [{ url: e.url, label: '', quality: e.quality, lang: null }];

export const MultiLogic = {
  merge(lists: readonly (readonly Item[])[], names: readonly string[]): Merged {
    if (lists.length <= 1) return new Merged((lists[0] ?? []) as Item[], new Set(), new Map());
    const out: Item[] = [];
    const ids = new Set<string>();
    const seriesAt = new Map<string, number>();
    const movieKeys = new Set<string>();
    const shadow = new Set<string>();
    const seriesSrc = new Map<string, number>();
    lists.forEach((l, k) => {
      const name = names[k] ?? `Playlist ${k + 1}`;
      const kMovies: string[] = [];
      for (const it0 of l) {
        if (it0.kind === 'SERIES') {
          const at = seriesAt.get(it0.id);
          if (at === undefined) {
            if (ids.has(it0.id)) continue;
            ids.add(it0.id);
            seriesAt.set(it0.id, out.length);
            out.push(k === 0 ? it0 : Object.assign({}, it0, { src: k }));
          } else {
            const a = out[at]!;
            // A placeholder (episodes only on opening) never mixes with real episodes: those count
            const la = XtreamLogic.isLazy(a);
            const lb = XtreamLogic.isLazy(it0);
            const episodes =
              la && !lb
                ? it0.episodes
                : !la && lb
                  ? a.episodes
                  : MultiLogic.mergeEpisodes(a.episodes, it0.episodes, name);
            out[at] = Object.assign({}, a, { episodes });
            seriesSrc.set(a.id, (seriesSrc.get(a.id) ?? bit(a.src)) | bit(k));
          }
        } else {
          if (ids.has(it0.id)) continue;
          ids.add(it0.id);
          const it = k === 0 ? it0 : Object.assign({}, it0, { src: k });
          if (it.kind === 'MOVIE') {
            const mk = movieKey(it);
            // Duplicates inside one source stay visible; only those of later sources are hidden
            if (k > 0 && movieKeys.has(mk)) shadow.add(it.id);
            kMovies.push(mk);
          }
          out.push(it);
        }
      }
      for (const mk of kMovies) movieKeys.add(mk);
    });
    return new Merged(out, shadow, seriesSrc);
  },

  /** Merges the episodes of two sources: same season/episode → one episode with several sources. */
  mergeEpisodes(a: Episode[], b: readonly Episode[], nameB: string): Episode[] {
    if (b.length === 0) return a;
    const byKey = new Map<number, Variant[]>();
    const first = new Map<number, Episode>();
    const add = (e: Episode, vs: Variant[]) => {
      const key = epKey(e);
      if (!first.has(key)) first.set(key, e);
      const l = byKey.get(key);
      if (l) l.push(...vs);
      else byKey.set(key, vs.slice());
    };
    for (const e of a) add(e, ownVariants(e));
    for (const e of b)
      add(
        e,
        ownVariants(e).map((v) => ({
          url: v.url,
          label: v.label.trim() === '' ? nameB : `${nameB} · ${v.label}`,
          quality: v.quality,
          lang: v.lang,
        })),
      );
    const out: Episode[] = [];
    byKey.forEach((vs, key) => {
      const e = first.get(key)!;
      const v0 = vs[0]!;
      out.push({
        season: e.season,
        num: e.num,
        title: e.title,
        url: v0.url,
        variants: vs.length === 1 ? [] : vs,
        quality: v0.quality,
      });
    });
    // Keys are unique, so the unstable sort of Chromium 53 cannot reorder equal entries
    return out.sort((x, y) => x.season - y.season || x.num - y.num);
  },

  /** Category order: first the main playlist's, then new names of the further ones in their order. */
  mergeOrder(orders: readonly ReadonlyMap<string, number>[]): Map<string, number> {
    if (orders.length <= 1) return new Map(orders[0] ?? []);
    const out = new Map<string, number>();
    let base = 0;
    for (const o of orders) {
      // Android adds in value order; only the values are read, so the insertion order does not matter
      let max = 0;
      o.forEach((v, k) => {
        if (!out.has(k)) out.set(k, base + v);
        max = Math.max(max, v);
      });
      base += max + 1;
    }
    return out;
  },

  /** The saved "Also show" selection as keys (hash of the address: the address holds login data). */
  encodeKeys(keys: Iterable<number>): string {
    return [...keys].sort((x, y) => x - y).join(',');
  },

  decodeKeys(s: string | null): Set<number> {
    const out = new Set<number>();
    for (const p of s?.split(',') ?? []) {
      const v = toIntOrNull(p.trim());
      if (v !== null) out.add(v);
    }
    return out;
  },
};
