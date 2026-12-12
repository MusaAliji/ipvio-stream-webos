import { describe, expect, it } from 'vitest';
import { type Episode, item } from '../logic/models';
import { MultiLogic } from '../logic/multi-logic';
import type { Acct } from '../logic/xtream-logic';
import { createLazySeries } from './lazy-series';

const ep = (season: number, num: number, url: string): Episode => ({
  season,
  num,
  title: `Episode ${num}`,
  url,
  variants: [],
  quality: null,
});
const stub = (host: string) =>
  item({
    id: 's',
    kind: 'SERIES',
    title: 'Dark',
    url: '',
    group: 'G',
    episodes: [ep(1, 1, `http://${host}/series/u/p/44.xtser`)],
  });

function setup(answers: Record<string, Episode[] | null>) {
  const calls: string[] = [];
  let t = 0;
  const lazy = createLazySeries({
    episodeList: async (a: Acct, id: string) => {
      calls.push(`${a.base} ${a.user} ${id}`);
      return answers[a.base] ?? null;
    },
    now: () => t,
  });
  return { lazy, calls, advance: (ms: number) => (t += ms) };
}

describe('LazySeries', () => {
  it('loads the seasons on opening and keeps them for 30 minutes', async () => {
    const s = setup({ 'http://a': [ep(1, 1, 'e11'), ep(2, 1, 'e21')] });
    const i = stub('a');
    expect(s.lazy.isStub(i)).toBe(true);
    expect(s.lazy.loaded(i)).toBe(false);
    const r = await s.lazy.load(i);
    expect(r?.episodes.map((e) => e.url)).toEqual(['e11', 'e21']);
    expect(s.calls).toEqual(['http://a u 44']);
    expect(s.lazy.full(i)).toBe(r);
    expect(s.lazy.loaded(i)).toBe(true);
    await s.lazy.load(i);
    expect(s.calls).toHaveLength(1);
    s.advance(30 * 60_000);
    expect(s.lazy.full(i)).toBe(i);
  });

  it('joins the placeholders of two playlists as variants', async () => {
    const s = setup({ 'http://a': [ep(1, 1, 'a11')], 'http://b': [ep(1, 1, 'b11')] });
    const both = MultiLogic.merge([[stub('a')], [stub('b')]], ['A', 'B']).items[0]!;
    const r = await s.lazy.load(both);
    expect(r?.episodes[0]!.variants.map((v) => [v.url, v.label])).toEqual([
      ['a11', ''],
      ['b11', 'B'],
    ]);
  });

  it('returns null without an answer and the item itself when it has real episodes', async () => {
    const s = setup({ 'http://a': [] });
    expect(await s.lazy.load(stub('a'))).toBeNull();
    expect(await s.lazy.load(stub('x'))).toBeNull();
    const real = item({
      id: 'r',
      kind: 'SERIES',
      title: 'R',
      url: '',
      group: 'G',
      episodes: [ep(1, 1, 'u')],
    });
    expect(await s.lazy.load(real)).toBe(real);
    expect(s.lazy.loaded(real)).toBe(true);
  });
});
