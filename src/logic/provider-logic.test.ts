import { describe, expect, it } from 'vitest';
import { item } from './models';
import { ProviderLogic } from './provider-logic';

// Ported from Android `ProviderLogicTest.kt` (1.4.8 `f4a0360`). `titelVergleich` (`sameName`)
// needs `MatchLogic` and moves to T-029.

describe('ProviderLogic', () => {
  it('reads account and id from an Xtream movie address', () => {
    const r = ProviderLogic.movieRef('http://srv.example:8080/movie/user1/pw1/12345.mkv')!;
    expect(r[0]).toEqual({ host: 'http://srv.example:8080', user: 'user1', pass: 'pw1' });
    expect(r[1]).toBe('12345');
    expect(ProviderLogic.movieRef('http://srv.example/live/user1/pw1/12345.ts')).toBeNull();
    expect(ProviderLogic.movieRef('http://srv.example/film.mp4')).toBeNull();
  });

  it('supports movies and series with an Xtream address', () => {
    const mv = item({
      id: '1',
      kind: 'MOVIE',
      title: 'A',
      year: 2020,
      url: 'http://h/movie/u/p/9.mp4',
      group: 'g',
    });
    const other = item({
      id: '2',
      kind: 'MOVIE',
      title: 'B',
      year: 2020,
      url: 'http://h/file.mp4',
      group: 'g',
    });
    const live = item({ id: '3', kind: 'LIVE', title: 'C', url: 'http://h/u/p/5', group: 'g' });
    const ep = {
      season: 1,
      num: 1,
      title: 'E',
      url: 'http://h/series/u/p/77.mkv',
      variants: [],
      quality: null,
    };
    const se = item({ id: '4', kind: 'SERIES', title: 'D', url: '', group: 'g', episodes: [ep] });
    expect(ProviderLogic.supports(mv)).toBe(true);
    expect(ProviderLogic.supports(other)).toBe(false);
    expect(ProviderLogic.supports(live)).toBe(false);
    expect(ProviderLogic.supports(se)).toBe(true);
    expect(ProviderLogic.seriesAcct(se)!.user).toBe('u');
  });

  it('builds the API address', () => {
    expect(
      ProviderLogic.apiUrl(
        { host: 'http://h:80', user: 'u', pass: 'p' },
        'get_vod_info',
        '&vod_id=5',
      ),
    ).toBe('http://h:80/player_api.php?username=u&password=p&action=get_vod_info&vod_id=5');
  });

  it('rates on a scale of ten', () => {
    expect(ProviderLogic.ratingOf('7.5', '3.75')).toBeCloseTo(7.5);
    expect(ProviderLogic.ratingOf('0', '3.5')).toBeCloseTo(7.0);
    expect(ProviderLogic.ratingOf('6,8', null)).toBeCloseTo(6.8);
    expect(ProviderLogic.ratingOf('', '0')).toBeNull();
    expect(ProviderLogic.ratingOf('N/A', null)).toBeNull();
    expect(ProviderLogic.ratingOf('55', null)).toBeCloseTo(10);
  });

  it('reads the running time', () => {
    expect(ProviderLogic.minutes('7200', null, null)).toBe(120);
    expect(ProviderLogic.minutes(null, '01:45:00', null)).toBe(105);
    expect(ProviderLogic.minutes('0', '', '45')).toBe(45);
    expect(ProviderLogic.minutes('', '', '')).toBeNull();
  });

  it('reads genres, trailer and year', () => {
    expect(ProviderLogic.genres('Action, Drama / Krimi')).toEqual(['Action', 'Drama', 'Krimi']);
    expect(ProviderLogic.genres(' ')).toEqual([]);
    expect(ProviderLogic.youtubeId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(ProviderLogic.youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'dQw4w9WgXcQ',
    );
    expect(ProviderLogic.youtubeId('kein trailer')).toBeNull();
    expect(ProviderLogic.year('2019-05-17')).toBe('2019');
    expect(ProviderLogic.year('unbekannt')).toBeNull();
  });

  it('builds the info from the provider fields', () => {
    const f = new Map(
      Object.entries({
        plot: 'Eine Handlung.',
        movie_image: 'https://img.example/p.jpg',
        rating: '8.1',
        genre: 'Thriller',
        releasedate: '2021-03-04',
        duration_secs: '5400',
        youtube_trailer: 'dQw4w9WgXcQ',
      }),
    );
    const i = ProviderLogic.infoOf(f, 'https://img.example/b.jpg', [
      'movie_image',
      'cover_big',
      'cover',
    ]);
    expect(i.plot).toBe('Eine Handlung.');
    expect(i.cover).toBe('https://img.example/p.jpg');
    expect(i.backdrop).toBe('https://img.example/b.jpg');
    expect(i.rating).toBeCloseTo(8.1);
    expect(i.year).toBe('2021');
    expect(i.runtime).toBe(90);
    expect(i.trailer).toBe('dQw4w9WgXcQ');
    expect(ProviderLogic.isEmpty(ProviderLogic.infoOf(new Map(), null, ['cover']))).toBe(true);
  });
});
