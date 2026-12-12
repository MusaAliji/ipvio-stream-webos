import { describe, expect, it } from 'vitest';
import { createAreaSource } from './area-source';
import { item, movieKey } from './models';
import { MultiLogic } from './multi-logic';

const movie = (id: string, title: string) =>
  item({ id, kind: 'MOVIE', title, year: 2000, url: `http://x/${id}`, group: 'G' });
const live = (id: string) =>
  item({ id, kind: 'LIVE', title: id, url: `http://x/${id}`, group: 'G' });

describe('createAreaSource', () => {
  const m = MultiLogic.merge(
    [
      [movie('a1', 'Heat'), movie('a2', 'Alien'), live('l')],
      [movie('b1', 'Heat'), movie('b2', 'Up')],
    ],
    ['A', 'B'],
  );
  const twins = new Map(
    m.items.filter((i) => m.shadow.has(i.id)).map((i) => [`${i.src}|${movieKey(i)}`, i]),
  );
  const store = {
    sourceNames: ['A', 'B'],
    inSource: (i: Parameters<typeof m.inSource>[0], k: number) => m.inSource(i, k),
    twin: (i: Parameters<typeof m.inSource>[0], k: number) =>
      twins.get(`${k}|${movieKey(i)}`) ?? null,
  };

  it('shows the source copy of a hidden duplicate and keeps other kinds', () => {
    const a = createAreaSource(store);
    expect(a.filter(m.visible(), 1, 1).map((i) => i.id)).toEqual(['b1', 'l', 'b2']);
    expect(a.filter(m.visible(), 1, 0).map((i) => i.id)).toEqual(['a1', 'a2', 'l']);
    const all = m.visible();
    expect(a.filter(all, 1, -1)).toBe(all);
  });

  it('forgets a choice that no longer exists', () => {
    const a = createAreaSource(store);
    a.set(1, 1);
    expect(a.get(1)).toBe(1);
    a.set(2, 5);
    expect(a.get(2)).toBe(-1);
    expect(createAreaSource({ ...store, sourceNames: ['A'] }).get(1)).toBe(-1);
  });
});
