import { describe, expect, it } from 'vitest';
import { javaHashCode } from './java-hash';
import { SERIES_ID_PREFIX, seriesId, urlId } from './item-id';

/**
 * Golden table: the exact results of Kotlin's `"…".hashCode()` for the same
 * strings (Kotlin `String.hashCode` is Java's). Kept as literals so a change to
 * the port that drifts from the JVM is caught here, which would otherwise break
 * backup and Google Drive sync compatibility (ADR 0004).
 */
const GOLDEN: Array<[string, number]> = [
  // Edge cases
  ['', 0],
  ['a', 97],
  // ASCII
  ['hello', 99162322],
  ['http://h/live/u/p/1.ts', -92974465],
  ['http://h/movie/u/p/2.mp4', 672530852],
  ['http://h/series/u/p/3.mkv', 1858136869],
  // Unicode (Latin diacritics, CJK)
  ['Köln', 2474189],
  ['Übergänge', -696963844],
  ['日本語', 25921943],
  // Emoji (surrogate pairs, incl. a ZWJ sequence)
  ['📺', 1772637],
  ['🎬 Movie', -1443070496],
  ['👨‍👩‍👧', 338679017],
  // Long URL
  [
    'http://very-long.example.com:8080/live/username12345/password67890/1234567.ts?token=abcdefghijklmnopqrstuvwxyz0123456789&x=1',
    -109911002,
  ],
];

describe('javaHashCode', () => {
  for (const [input, expected] of GOLDEN) {
    it(`equals Kotlin for ${JSON.stringify(input)}`, () => {
      expect(javaHashCode(input)).toBe(expected);
    });
  }

  it('stays a signed 32-bit integer', () => {
    for (const [, expected] of GOLDEN) {
      expect(Number.isInteger(expected)).toBe(true);
      expect(expected).toBeGreaterThanOrEqual(-0x80000000);
      expect(expected).toBeLessThanOrEqual(0x7fffffff);
    }
  });
});

describe('item ids', () => {
  it('ids a movie/live item by the hash of its URL, as a decimal string', () => {
    expect(urlId('http://h/movie/u/p/2.mp4')).toBe('672530852');
    expect(urlId('http://h/live/u/p/1.ts')).toBe('-92974465');
  });

  it('ids a series by the s_ prefix and its key', () => {
    expect(SERIES_ID_PREFIX).toBe('s_');
    expect(seriesId('show')).toBe('s_show');
  });
});
