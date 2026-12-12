/**
 * Playlist data types, Android `Models.kt` (1.4.8 `f4a0360`). Plain objects so the cache
 * reader, the M3U parser (`src/data/m3u-parser.ts`) and the screens share them without conversion.
 *
 * Not ported: `EpisodeTable` (Android's compact episode list); episodes stay plain arrays until a
 * measurement on the TV needs it (maintainer, T-020). `Item.mk` is the function [movieKey].
 */
import type { CatchupInfo } from './catchup-logic';
import { QualityLogic } from './playback-logic';

/** Android `Kind`; the index in [KINDS] is the enum ordinal the cache stores. */
export type Kind = 'LIVE' | 'MOVIE' | 'SERIES';
export const KINDS: readonly Kind[] = ['LIVE', 'MOVIE', 'SERIES'];

export interface Variant {
  url: string;
  label: string;
  quality: string | null;
  lang: string | null;
}

export interface Episode {
  season: number;
  num: number;
  title: string;
  url: string;
  /** Empty when the episode has one source. */
  variants: Variant[];
  quality: string | null;
}

/**
 * The source of an episode by language, quality and source (the user's choice). Without a fixed
 * quality [cap] decides (`QualityLogic`): the best source the device handles well.
 */
export function pickVariant(
  ep: Episode,
  q: string | null,
  lang: string | null,
  label: string | null,
  cap = 4,
): Variant {
  let c: Variant[] =
    ep.variants.length > 0
      ? ep.variants
      : [{ url: ep.url, label: '', quality: ep.quality, lang: null }];
  const keep = (f: (v: Variant) => boolean) => {
    const r = c.filter(f);
    if (r.length > 0) c = r;
  };
  if (lang !== null) keep((v) => v.lang === lang);
  if (q !== null) keep((v) => v.quality === q);
  if (label !== null) keep((v) => v.label === label);
  if (q === null && c.length > 1)
    return c[
      QualityLogic.order(
        c.map((v) => v.quality),
        cap,
      )[0]!
    ]!;
  return c[0]!;
}

const EP_TITLES: string[] = [];

/** "Episode 1" … once in memory instead of once per episode. */
export function epTitle(n: number): string {
  if (n < 0 || n >= 2000) return `Episode ${n}`;
  return (EP_TITLES[n] ??= `Episode ${n}`);
}

export interface Item {
  id: string;
  kind: Kind;
  title: string;
  year: number | null;
  url: string;
  logo: string | null;
  group: string;
  episodes: Episode[];
  quality: string | null;
  tvgId: string | null;
  /** Language from the provider's tag (`LangTagLogic`), "?" = no tag. */
  lang: string;
  /** Source when several playlists are shown at once: 0 = main playlist (T-023). */
  src: number;
  /** Date the provider added the title (Unix seconds), 0 = unknown. */
  added: number;
}

/** An [Item] with Android's defaults for the fields not given. */
export function item(
  p: Pick<Item, 'id' | 'kind' | 'title' | 'url' | 'group'> & Partial<Item>,
): Item {
  // Fields written out: Babel lowers object spread for Chromium 53 into a slow helper, and the
  // parser builds one item per entry.
  return {
    id: p.id,
    kind: p.kind,
    title: p.title,
    year: p.year ?? null,
    url: p.url,
    logo: p.logo ?? null,
    group: p.group,
    episodes: p.episodes ?? [],
    quality: p.quality ?? null,
    tvgId: p.tvgId ?? null,
    lang: p.lang ?? '?',
    src: p.src ?? 0,
    added: p.added ?? 0,
  };
}

/** Android `Item.mk`: the same movie in another playlist has the same key ("Also show"). */
export const movieKey = (i: Item): string => `${i.kind}|${i.title.toLowerCase()}|${i.year ?? 0}`;

/** Result of parsing: shown entries; [counts]/[bytes] per language describe the whole list. */
export interface ParsedPlaylist {
  items: Item[];
  epgUrls: string[];
  counts: Map<string, number>;
  bytes: Map<string, number>;
  /** Channels with an archive according to the playlist: item id → details. */
  catchup: Map<string, CatchupInfo>;
}

/** Result of the quick scan pass (no titles built): titles and bytes per language, entries. */
export interface PlaylistScan {
  counts: Map<string, number>;
  bytes: Map<string, number>;
  entries: number;
}

/** Thrown when parsing or reading stops on purpose (memory tight). */
export class ParseStop extends Error {}

/**
 * Keeps equal texts (categories, labels, languages) once in memory: large playlists repeat
 * the same category tens of thousands of times.
 */
export class StringPool {
  private readonly map = new Map<string, string>();

  of(s: string): string {
    const v = this.map.get(s);
    if (v !== undefined) return v;
    this.map.set(s, s);
    return s;
  }

  ofOrNull(s: string | null): string | null {
    return s === null ? null : this.of(s);
  }
}
