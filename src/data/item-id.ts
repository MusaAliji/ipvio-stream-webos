import { javaHashCode } from './java-hash';

/**
 * Item ids, computed exactly as the Android parser does (`Models.kt`), so the
 * library (favourites, history, resume points) carries across Android and webOS
 * backups without a mapping layer (ADR 0004).
 */

/** Prefix of a series item id; see [seriesId]. */
export const SERIES_ID_PREFIX = 's_';

/**
 * Id of a movie or live channel: the Java `String.hashCode()` of the stream URL
 * as a decimal string. Android: `e.url.hashCode().toString()`.
 */
export function urlId(url: string): string {
  return String(javaHashCode(url));
}

/**
 * Id of a series: the `s_` prefix followed by the series key. The key is the
 * cleaned, lower-cased title that groups the episodes (produced by the playlist
 * parser, T-009); here it is only prefixed. Android: `"s_$key"`.
 */
export function seriesId(key: string): string {
  return SERIES_ID_PREFIX + key;
}
