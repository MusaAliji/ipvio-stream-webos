import { describe, expect, it } from 'vitest';
import { item } from './models';
import { PlaylistModeLogic as M } from './playlist-mode-logic';

describe('PlaylistModeLogic (Android PlaylistMode)', () => {
  const items = [
    item({ id: 'l', kind: 'LIVE', title: 'L', url: 'u', group: 'G' }),
    item({ id: 'm', kind: 'MOVIE', title: 'M', url: 'u', group: 'G' }),
    item({ id: 's', kind: 'SERIES', title: 'S', url: 'u', group: 'G' }),
  ];

  it('filters by mode and keeps the same list for "all"', () => {
    expect(M.filter(M.ALL, items)).toBe(items);
    expect(M.filter(M.LIVE_ONLY, items).map((i) => i.id)).toEqual(['l']);
    expect(M.filter(M.VOD_ONLY, items).map((i) => i.id)).toEqual(['m', 's']);
  });

  it('adds the pseudo language of the hidden kind and clamps a stored mode', () => {
    const hidden = new Set(['tr']);
    expect(M.withMode(M.ALL, hidden)).toEqual(new Set(['tr']));
    expect(M.withMode(M.LIVE_ONLY, hidden)).toEqual(new Set(['tr', '~vod']));
    expect(M.withMode(M.VOD_ONLY, hidden)).toEqual(new Set(['tr', '~live']));
    expect(hidden).toEqual(new Set(['tr']));
    expect([M.coerce(-1), M.coerce(7)]).toEqual([0, 2]);
  });
});
