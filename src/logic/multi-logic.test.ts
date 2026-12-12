import { describe, expect, it } from 'vitest';
import { MultiLogic } from './multi-logic';
import { type Episode, item } from './models';

const ep = (season: number, num: number, url: string, quality: string | null = null): Episode => ({
  season,
  num,
  title: `Episode ${num}`,
  url,
  variants: [],
  quality,
});
const movie = (id: string, title: string, year: number | null = 2020) =>
  item({ id, kind: 'MOVIE', title, year, url: `http://x/${id}.mp4`, group: 'G' });
const live = (id: string) =>
  item({ id, kind: 'LIVE', title: id, url: `http://x/${id}`, group: 'G' });
const series = (id: string, episodes: Episode[]) =>
  item({ id, kind: 'SERIES', title: id, url: episodes[0]?.url ?? '', group: 'G', episodes });
const lazy = (id: string, n: number) =>
  series(id, [ep(1, 1, `http://p${n}/series/u/p/${n}.xtser`)]);

describe('MultiLogic.merge', () => {
  it('returns one list unchanged', () => {
    const l = [live('a')];
    const m = MultiLogic.merge([l], ['A']);
    expect(m.items).toBe(l);
    expect(m.visible()).toBe(l);
  });

  it('keeps every channel, marks the source and drops a repeated id', () => {
    const m = MultiLogic.merge([[live('a')], [live('b'), live('a')]], ['A', 'B']);
    expect(m.items.map((i) => [i.id, i.src])).toEqual([
      ['a', 0],
      ['b', 1],
    ]);
  });

  it('hides a movie of a later source in "All" but keeps it in its source', () => {
    const a = [movie('m1', 'Heat', 1995), movie('m2', 'heat', 1995)];
    const b = [movie('m3', 'HEAT', 1995), movie('m4', 'Heat', 2020)];
    const m = MultiLogic.merge([a, b], ['A', 'B']);
    // Duplicates inside one source stay; m3 is the same title + year from a later source
    expect([...m.shadow]).toEqual(['m3']);
    expect(m.visible().map((i) => i.id)).toEqual(['m1', 'm2', 'm4']);
    const m3 = m.items.find((i) => i.id === 'm3')!;
    expect(m.inSource(m3, 1)).toBe(true);
    expect(m.inSource(m3, 0)).toBe(false);
  });

  it('makes one series with variants named after the later source', () => {
    const a = [series('s', [ep(1, 1, 'a11', 'HD'), ep(1, 2, 'a12')])];
    const b = [series('s', [ep(1, 2, 'b12', 'FHD'), ep(2, 1, 'b21')])];
    const m = MultiLogic.merge([a, b], ['A', 'B']);
    expect(m.items).toHaveLength(1);
    const s = m.items[0]!;
    expect(s.src).toBe(0);
    expect(s.episodes.map((e) => [e.season, e.num, e.url, e.variants.length])).toEqual([
      [1, 1, 'a11', 0],
      [1, 2, 'a12', 2],
      [2, 1, 'b21', 0],
    ]);
    expect(s.episodes[1]!.variants.map((v) => [v.url, v.label, v.quality])).toEqual([
      ['a12', '', null],
      ['b12', 'B', 'FHD'],
    ]);
    expect(m.seriesSrc.get('s')).toBe(0b11);
    expect(m.inSource(s, 0)).toBe(true);
    expect(m.inSource(s, 1)).toBe(true);
    expect(m.inSource(s, 2)).toBe(false);
  });

  it('takes the real episodes over a placeholder, from either side', () => {
    const real = [ep(1, 1, 'r11'), ep(1, 2, 'r12')];
    const m1 = MultiLogic.merge([[lazy('s', 1)], [series('s', real)]], ['A', 'B']);
    expect(m1.items[0]!.episodes).toBe(real);
    const m2 = MultiLogic.merge([[series('s', real)], [lazy('s', 2)]], ['A', 'B']);
    expect(m2.items[0]!.episodes).toBe(real);
  });

  it('joins two placeholders into one with both addresses', () => {
    const m = MultiLogic.merge([[lazy('s', 1)], [lazy('s', 2)]], ['A', 'B']);
    const e = m.items[0]!.episodes;
    expect(e).toHaveLength(1);
    expect(e[0]!.variants.map((v) => [v.url, v.label])).toEqual([
      ['http://p1/series/u/p/1.xtser', ''],
      ['http://p2/series/u/p/2.xtser', 'B'],
    ]);
  });

  it('names a source without a name by its position', () => {
    const m = MultiLogic.merge(
      [[series('s', [ep(1, 1, 'a')])], [], [series('s', [ep(1, 1, 'c')])]],
      ['A'],
    );
    expect(m.items[0]!.episodes[0]!.variants[1]!.label).toBe('Playlist 3');
    expect(m.seriesSrc.get('s')).toBe(0b101);
  });
});

describe('MultiLogic.mergeEpisodes', () => {
  it('keeps [a] when [b] is empty and prefixes existing labels', () => {
    const a = [ep(1, 1, 'a')];
    expect(MultiLogic.mergeEpisodes(a, [], 'B')).toBe(a);
    const b: Episode[] = [
      { ...ep(1, 1, 'b'), variants: [{ url: 'b', label: 'EN', quality: 'HD', lang: 'EN' }] },
    ];
    const r = MultiLogic.mergeEpisodes(a, b, 'B');
    expect(r[0]!.variants[1]).toEqual({ url: 'b', label: 'B · EN', quality: 'HD', lang: 'EN' });
  });
});

describe('MultiLogic.mergeOrder', () => {
  it('keeps the main order and appends new names after it', () => {
    const o = MultiLogic.mergeOrder([
      new Map([
        ['News', 1],
        ['Sport', 0],
      ]),
      new Map([
        ['Kids', 0],
        ['Sport', 1],
      ]),
      new Map(),
      new Map([['Docs', 0]]),
    ]);
    expect(o).toEqual(
      new Map([
        ['Sport', 0],
        ['News', 1],
        ['Kids', 2],
        ['Docs', 5],
      ]),
    );
  });
});

describe('MultiLogic keys', () => {
  it('encodes sorted and decodes leniently', () => {
    expect(MultiLogic.encodeKeys([5, -3, 12])).toBe('-3,5,12');
    expect([...MultiLogic.decodeKeys(' 5, x,,-3')]).toEqual([5, -3]);
    expect(MultiLogic.decodeKeys(null).size).toBe(0);
  });
});
