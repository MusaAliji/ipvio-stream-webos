import { describe, expect, it } from 'vitest';
import { RecentSortLogic } from './recent-sort-logic';

// Ported from Android `RecentSortLogicTest.kt` (1.4.8 `f4a0360`), issue 22: "Recently added"
// sorts by the provider's added date, falls back to the old order without dates.

interface T {
  name: string;
  added: number;
}
const names = (l: T[]) => RecentSortLogic.newestFirst(l, (t) => t.added).map((t) => t.name);

describe('RecentSortLogic.newestFirst', () => {
  it('with dates: newest first', () => {
    expect(
      names([
        { name: 'a', added: 100 },
        { name: 'b', added: 300 },
        { name: 'c', added: 200 },
      ]),
    ).toEqual(['b', 'c', 'a']);
  });

  it('without dates: keeps the old order reversed', () => {
    expect(
      names([
        { name: 'a', added: 0 },
        { name: 'b', added: 0 },
        { name: 'c', added: 0 },
      ]),
    ).toEqual(['c', 'b', 'a']);
  });

  it('mixed dates: unknown dates go last, in their order', () => {
    expect(
      names([
        { name: 'a', added: 0 },
        { name: 'b', added: 50 },
        { name: 'c', added: 0 },
      ]),
    ).toEqual(['b', 'a', 'c']);
  });

  it('stays stable on long lists (Chromium 53 sorts unstably above 10 items)', () => {
    const list = Array.from({ length: 40 }, (_, i) => ({
      name: `n${i}`,
      added: i % 3 === 0 ? 9 : 0,
    }));
    const dated = list.filter((t) => t.added > 0).map((t) => t.name);
    const undated = list.filter((t) => t.added === 0).map((t) => t.name);
    expect(names(list)).toEqual([...dated, ...undated]);
  });

  it('does not change the input list', () => {
    const list = [
      { name: 'a', added: 0 },
      { name: 'b', added: 0 },
    ];
    names(list);
    expect(list.map((t) => t.name)).toEqual(['a', 'b']);
  });
});
