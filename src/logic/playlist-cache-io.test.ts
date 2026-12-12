import { describe, expect, it } from 'vitest';
import { LangTagLogic } from './lang-tag-logic';
import { item, type Item } from './models';
import {
  CacheCorrupt,
  type ChunkSource,
  readCache,
  readHeader,
  writeCache,
} from './playlist-cache-io';

// Ported from Android `PlaylistCacheTest.kt`, `PlaylistCacheAddedTest.kt` and the cache case of
// `LoadLogicTest.kt` (1.4.8 `f4a0360`). Android builds the items with `M3uParser` (T-020); here
// they are written out as the parser returns them for the same list.

/** All chunks the writer hands out. */
const write = (...a: Parameters<typeof writeCache>) => [...writeCache(...a)];

const source = (chunks: Uint8Array[]): ChunkSource => ({
  length: chunks.length,
  get: (i) => Promise.resolve(chunks[i]!),
});

const items: Item[] = [
  item({
    id: '1',
    kind: 'LIVE',
    title: 'DE: Das Erste HD',
    url: 'http://h/live/u/p/1.ts',
    group: 'DE | News',
    tvgId: 'ard',
    lang: 'de',
    quality: 'HD',
  }),
  item({
    id: '2',
    kind: 'LIVE',
    title: 'TRT 1',
    url: 'http://h/live/u/p/2.ts',
    group: 'TR | Ulusal',
    lang: 'tr',
  }),
  item({
    id: '3',
    kind: 'LIVE',
    title: 'beIN Sports 1',
    url: 'http://h/live/u/p/3.ts',
    group: 'Sport',
  }),
  item({
    id: '4',
    kind: 'MOVIE',
    title: 'Matrix',
    year: 1999,
    url: 'http://h/movie/u/p/4.mp4',
    group: 'VOD | DE | Action',
    lang: 'de',
  }),
  item({
    id: '5',
    kind: 'MOVIE',
    title: 'Glass Onion',
    year: 2022,
    url: 'http://h/movie/u/p/5.mp4',
    group: 'Netflix',
    lang: 'en',
    logo: 'http://l/g.jpg',
  }),
  item({
    id: 's_show',
    kind: 'SERIES',
    title: 'Show',
    url: '',
    group: 'DE | Serien',
    lang: 'de',
    episodes: [
      {
        season: 1,
        num: 1,
        title: 'Episode 1',
        url: 'http://h/series/u/p/6.mkv',
        variants: [],
        quality: null,
      },
      {
        season: 1,
        num: 2,
        title: 'Episode 2',
        url: 'http://h/series/u/p/8.mkv',
        quality: 'FHD',
        variants: [
          { url: 'http://h/series/u/p/8.mkv', label: 'DE | Serien', quality: 'FHD', lang: 'DE' },
          { url: 'http://h/series/u/p/7.mkv', label: 'DE | Serien', quality: null, lang: 'DE' },
        ],
      },
    ],
  }),
];

/** Writes and reads back; a small chunk size makes values cross chunk borders. */
async function roundTrip(hidden: Set<string>, chunkSize?: number) {
  const chunks = write(
    'http://x/get.php',
    items,
    ['http://epg'],
    new Map([['DE | News', 0]]),
    null,
    new Map(),
    new Set(),
    chunkSize,
  );
  return readCache(source(chunks), 'http://x/get.php', hidden);
}

/** `DataOutputStream` for hand-made old versions. */
function dataOut() {
  const bytes: number[] = [];
  const int = (v: number) =>
    bytes.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  const str = (s: string | null) => {
    if (s === null) return int(-1);
    const b = new TextEncoder().encode(s);
    int(b.length);
    bytes.push(...b);
  };
  const raw = (b: number[]) => {
    int(b.length);
    bytes.push(...b);
  };
  return { int, str, raw, done: () => [new Uint8Array(bytes)] };
}

describe('PlaylistCacheIO', () => {
  it('round trip without a filter', async () => {
    const c = (await roundTrip(new Set()))!;
    expect(c.items).toEqual(items);
    expect(c.epg).toEqual(['http://epg']);
    expect(c.order).toEqual(new Map([['DE | News', 0]]));
    expect([...c.counts.values()].reduce((a, b) => a + b)).toBe(items.length);
  });

  it('round trip across chunk borders', async () => {
    for (const size of [1, 3, 7, 64])
      expect((await roundTrip(new Set(), size))!.items, String(size)).toEqual(items);
    expect((await roundTrip(new Set(['tr', 'en', '?']), 5))!.items).toEqual(
      items.filter((i) => i.lang === 'de'),
    );
  });

  it('hidden languages are skipped but counted', async () => {
    const c = (await roundTrip(new Set(['tr', 'en', LangTagLogic.UNKNOWN])))!;
    expect(c.items.every((i) => i.lang === 'de')).toBe(true);
    expect(c.items.length).toBe(items.filter((i) => i.lang === 'de').length);
    expect(c.counts.get('tr')).toBe(1);
    expect(c.counts.get('en')).toBe(1);
    expect([...c.counts.values()].reduce((a, b) => a + b)).toBe(items.length);
    // after skipping, the following entries are still right (a series with variants comes last)
    expect(c.items.find((i) => i.kind === 'SERIES')!.episodes.length).toBe(2);
  });

  it('another address or version gives null', async () => {
    const chunks = write('http://a', items, [], new Map());
    expect(await readCache(source(chunks), 'http://b', new Set())).toBeNull();
    const bad = dataOut();
    bad.int(99);
    expect(await readCache(source(bad.done()), 'http://a', new Set())).toBeNull();
  });

  it('a cut cache is corrupt', async () => {
    const [all] = write('http://a', items, [], new Map(), null, new Map(), new Set(), 1 << 20);
    const cut = all!.slice(0, all!.length - 3);
    await expect(readCache(source([cut]), 'http://a', new Set())).rejects.toBeInstanceOf(
      CacheCorrupt,
    );
  });

  // Version 3 (older app, no language) is still read; the language comes from category and name.
  it('reads version 3', async () => {
    const o = dataOut();
    o.int(3);
    o.str('http://a');
    o.int(0);
    o.int(0);
    o.int(2);
    // Live channel in a Turkish category
    o.str('1');
    o.int(0);
    o.str('TRT 1');
    o.int(-1);
    o.str('http://h/1');
    o.str(null);
    o.str('TR | Ulusal');
    o.str(null);
    o.str(null);
    o.int(0);
    // Series in a German category with a single source as a list (old form)
    o.str('2');
    o.int(2);
    o.str('Show');
    o.int(-1);
    o.str('');
    o.str(null);
    o.str('DE | Serien');
    o.str(null);
    o.str(null);
    o.int(1);
    o.int(1);
    o.int(1);
    o.str('Episode 1');
    o.str('http://h/e1');
    o.str(null);
    o.int(1);
    o.str('http://h/e1');
    o.str('DE');
    o.str(null);
    o.str('DE');
    const c = (await readCache(source(o.done()), 'http://a', new Set(['tr'])))!;
    expect(c.items.length).toBe(1);
    expect(c.items[0]!.lang).toBe('de');
    expect(c.items[0]!.episodes[0]!.variants).toEqual([]);
    expect(c.counts).toEqual(
      new Map([
        ['tr', 1],
        ['de', 1],
      ]),
    );
    expect(c.hidden).toBeNull();
  });

  it('codes UTF-8 like TextEncoder and TextDecoder', async () => {
    const texts = [
      'Größe',
      'العربية',
      '日本語',
      'emoji 😀 x',
      'lone \ud800 end',
      'a'.repeat(5000) + 'ü',
    ];
    const list = texts.map((title, k) =>
      item({ id: String(k), kind: 'LIVE', title, url: 'u', group: 'G' }),
    );
    const expected = texts.map((t) => new TextDecoder().decode(new TextEncoder().encode(t)));
    for (const size of [3, 1 << 20]) {
      const chunks = write('http://a', list, [], new Map(), null, new Map(), new Set(), size);
      const c = (await readCache(source(chunks), 'http://a', new Set()))!;
      expect(
        c.items.map((i) => i.title),
        String(size),
      ).toEqual(expected);
    }
    // broken bytes are replaced as TextDecoder does
    const bad = [0x41, 0xc3, 0x28, 0xe2, 0x82, 0xed, 0xa0, 0x80, 0xf0, 0x9f, 0x98, 0x80];
    const o = dataOut();
    o.int(3);
    o.str('http://a');
    o.int(0);
    o.int(0);
    o.int(1);
    o.str('1');
    o.int(0);
    o.raw(bad);
    o.int(-1);
    o.str('u');
    o.str(null);
    o.str('G');
    o.str(null);
    o.str(null);
    o.int(0);
    const c = (await readCache(source(o.done()), 'http://a', new Set()))!;
    expect(c.items[0]!.title).toBe(new TextDecoder().decode(new Uint8Array(bad)));
  });

  it('keeps the added date (v6) and defaults to 0', async () => {
    const dated = item({
      id: '1',
      kind: 'MOVIE',
      title: 'Film',
      year: 2020,
      url: 'http://x/movie/1.mkv',
      group: 'G',
      added: 1700000000,
    });
    const plain = item({
      id: '2',
      kind: 'MOVIE',
      title: 'Ohne Datum',
      url: 'http://x/movie/2.mkv',
      group: 'G',
    });
    const c = (await readCache(
      source(write('http://a', [dated, plain], [], new Map())),
      'http://a',
      new Set(),
    ))!;
    expect(c.items.map((i) => i.added)).toEqual([1700000000, 0]);
    expect(c.items[0]!.title).toBe('Film');
  });

  it('stores only the shown entries with the numbers of the whole list', async () => {
    const hidden = new Set(['en', 'tr']);
    const shown = items.filter((i) => !hidden.has(i.lang));
    const counts = new Map([
      ['de', 3],
      ['tr', 1],
      ['en', 1],
      ['?', 1],
    ]);
    const bytes = new Map([
      ['de', 300],
      ['tr', 100],
      ['en', 5_000_000_000],
      ['?', 90],
    ]);
    const chunks = write(
      'http://a',
      shown,
      ['http://epg'],
      new Map([['DE | News', 0]]),
      counts,
      bytes,
      hidden,
    );
    const c = (await readCache(source(chunks), 'http://a', hidden))!;
    expect(c.items).toEqual(shown);
    expect(c.counts).toEqual(counts);
    expect(c.bytes).toEqual(bytes); // a long beyond 32 bits
    expect(c.hidden).toEqual(hidden);
    const h = (await readHeader(source(chunks), 'http://a'))!;
    expect(h.items).toEqual([]);
    expect(h.hidden).toEqual(hidden);
    expect(h.order).toEqual(new Map([['DE | News', 0]]));
    expect(await readHeader(source(chunks), 'http://b')).toBeNull();
  });

  it('check runs every 2,000 entries and can stop', async () => {
    const many = Array.from({ length: 5000 }, (_, k) =>
      item({
        id: String(k),
        kind: 'LIVE',
        title: `S ${k}`,
        url: `http://h/${k}`,
        group: 'DE | TV',
        lang: 'de',
      }),
    );
    let calls = 0;
    const read = readCache(
      source(write('http://a', many, [], new Map(), null, new Map(), new Set(), 4096)),
      'http://a',
      new Set(),
      () => {
        if (++calls === 2) throw new Error('stop');
      },
    );
    await expect(read).rejects.toThrow('stop');
    expect(calls).toBe(2);
  });
});
