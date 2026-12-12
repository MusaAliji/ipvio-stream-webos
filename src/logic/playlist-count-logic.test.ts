import { describe, expect, it } from 'vitest';
import { PlaylistCountLogic } from './playlist-count-logic';

// Ported from Android `PlaylistCountLogicTest.kt` (1.4.8 `f4a0360`), issue 111.

describe('PlaylistCountLogic', () => {
  it('round trip keeps all three numbers', () => {
    const c = { live: 1240, movies: 8500, series: 2100 };
    expect(PlaylistCountLogic.decode(PlaylistCountLogic.encode(c))).toEqual(c);
  });

  it('zero counts are stored and read', () => {
    expect(PlaylistCountLogic.decode('0,0,0')).toEqual({ live: 0, movies: 0, series: 0 });
  });

  it('missing or broken gives null', () => {
    expect(PlaylistCountLogic.decode(null)).toBeNull();
    expect(PlaylistCountLogic.decode('')).toBeNull();
    expect(PlaylistCountLogic.decode('1,2')).toBeNull();
    expect(PlaylistCountLogic.decode('1,x,3')).toBeNull();
    expect(PlaylistCountLogic.decode('1,-2,3')).toBeNull();
  });

  it('summary uses the given labels', () => {
    expect(
      PlaylistCountLogic.summary(
        { live: 1240, movies: 8500, series: 2100 },
        'Live TV',
        'Filme',
        'Serien',
      ),
    ).toBe('Live TV: 1240  ·  Filme: 8500  ·  Serien: 2100');
  });
});
