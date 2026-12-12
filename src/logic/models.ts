/**
 * Playlist data types, Android `Models.kt` (1.4.8 `f4a0360`). Plain objects so the cache
 * reader, the parser (T-020) and the screens share them without conversion.
 *
 * Not ported yet: `EpisodeTable` (the compact episode list) and `pickVariant` come with the
 * parser in T-020, where their memory effect is measured; `Item.mk` with the metadata (T-029).
 */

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

/** Result of parsing: shown entries; [counts]/[bytes] per language describe the whole list. */
export interface ParsedPlaylist {
  items: Item[];
  epgUrls: string[];
  counts: Map<string, number>;
  bytes: Map<string, number>;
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
