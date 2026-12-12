import { describe, expect, it } from 'vitest';
import { parseM3u } from '../data/m3u-parser';
import { item } from './models';
import { XtreamLogic } from './xtream-logic';

// Ported from Android `XtreamLogicTest.kt` (1.4.8 `f4a0360`); the lazy series cases are new.

const f = (o: Record<string, string>) => new Map(Object.entries(o));
const a = { base: 'http://srv.tld:8080', user: 'user', pass: 'pa ss&1' };

describe('XtreamLogic', () => {
  it('parses a get.php address', () => {
    const x = XtreamLogic.fromUrl(
      'http://srv.tld:8080/get.php?username=user&password=pa%20ss%261&type=m3u_plus&output=ts',
    );
    expect(x).toEqual({ base: 'http://srv.tld:8080', user: 'user', pass: 'pa ss&1' });
    expect(XtreamLogic.fromUrl('http://srv.tld/list.m3u')).toBeNull();
    expect(XtreamLogic.fromUrl('http://srv.tld/get.php?username=&password=x')).toBeNull();
    expect(XtreamLogic.fromUrl('http://h/sub/get.php?password=p&username=u')!.base).toBe(
      'http://h/sub',
    );
  });

  it('builds addresses', () => {
    expect(XtreamLogic.api(a, 'get_live_streams')).toBe(
      'http://srv.tld:8080/player_api.php?username=user&password=pa+ss%261&action=get_live_streams',
    );
    expect(XtreamLogic.liveUrl(a, '12')).toBe('http://srv.tld:8080/live/user/pa%20ss%261/12.ts');
    expect(XtreamLogic.movieUrl(a, '7', 'mkv')).toBe(
      'http://srv.tld:8080/movie/user/pa%20ss%261/7.mkv',
    );
    expect(XtreamLogic.episodeUrl(a, '9', '../x')).toBe(
      'http://srv.tld:8080/series/user/pa%20ss%261/9.mp4',
    );
    expect(XtreamLogic.liveUrl({ base: 'http://h', user: 'u', pass: 'p' }, '1')).toBe(
      'http://h/live/u/p/1.ts',
    );
  });

  it('writes a live entry with catch-up', () => {
    const e = XtreamLogic.liveEntry(
      a,
      f({
        stream_id: '5',
        name: 'Sport, HD',
        epg_channel_id: 'sp.de',
        stream_icon: 'http://i/x.png',
        category_id: '3',
        tv_archive: '1',
        tv_archive_duration: '7',
      }),
      f({ '3': 'DE | Sport' }),
    )!;
    expect(e).toMatch(
      /^#EXTINF:-1 tvg-id="sp.de" tvg-logo="http:\/\/i\/x.png" group-title="DE \| Sport" catchup="xc" catchup-days="7",/,
    );
    expect(e).toContain(',Sport‚ HD\n');
    expect(e.endsWith('/live/user/pa%20ss%261/5.ts')).toBe(true);
    expect(XtreamLogic.liveEntry(a, f({ name: 'x' }), new Map())).toBeNull();
  });

  it('adds the year to a movie', () => {
    const e = XtreamLogic.movieEntry(
      a,
      f({ stream_id: '8', name: 'Dune', year: '2021', container_extension: 'mkv' }),
      new Map(),
    )!;
    expect(e).toContain('group-title="Sonstige",Dune (2021)\n');
    const g = XtreamLogic.movieEntry(
      a,
      f({ stream_id: '8', name: 'Dune (2021)', releaseDate: '2021-09-15' }),
      new Map(),
    )!;
    expect(g).toContain(',Dune (2021)\n');
  });

  it('writes an episode entry', () => {
    const s = XtreamLogic.seriesOf(
      f({ series_id: '44', name: 'Dark', cover: 'http://c/d.jpg', category_id: '2' }),
      f({ '2': 'Serien' }),
    )!;
    const e = XtreamLogic.episodeEntry(
      a,
      s,
      f({ id: '900', episode_num: '3', container_extension: 'mp4' }),
      2,
    )!;
    expect(e).toContain(',Dark S02E03\n');
    expect(XtreamLogic.episodeEntry(a, s, f({ id: '900' }), 1)).toBeNull();
  });

  it('builds a list the parser reads like get.php', () => {
    const s = XtreamLogic.seriesOf(
      f({ series_id: '1', name: 'Dark', category_id: '2' }),
      f({ '2': 'Serien' }),
    )!;
    const text = [
      XtreamLogic.header(a),
      XtreamLogic.liveEntry(
        a,
        f({ stream_id: '1', name: 'Das Erste', category_id: '1' }),
        f({ '1': 'DE | TV' }),
      )!,
      XtreamLogic.movieEntry(a, f({ stream_id: '2', name: 'Dune', year: '2021' }), new Map())!,
      XtreamLogic.episodeEntry(a, s, f({ id: '10', episode_num: '1', season: '1' }), null)!,
      XtreamLogic.episodeEntry(a, s, f({ id: '11', episode_num: '2', season: '1' }), null)!,
    ].join('\n');
    const p = parseM3u(text);
    expect(p.items).toHaveLength(3);
    expect(p.items.find((i) => i.kind === 'LIVE')!.title).toBe('Das Erste');
    expect(p.items.find((i) => i.kind === 'MOVIE')!.year).toBe(2021);
    const ser = p.items.find((i) => i.kind === 'SERIES')!;
    expect(ser.title).toBe('Dark');
    expect(ser.episodes).toHaveLength(2);
    expect(p.epgUrls[0]).toContain('/xmltv.php?username=user');
  });

  it('checks the login answer and the head of a list', () => {
    expect(XtreamLogic.authOk('0', null)).toBe(false);
    expect(XtreamLogic.authOk('1', 'Active')).toBe(true);
    expect(XtreamLogic.authOk('1', 'Expired')).toBe(false);
    expect(XtreamLogic.authOk(null, null)).toBeNull();
    expect(XtreamLogic.looksLikeM3u('﻿#EXTM3U x')).toBe(true);
    expect(XtreamLogic.looksLikeM3u('<html>884</html>')).toBe(false);
  });

  it('writes a lazy series placeholder the parser keeps as one series', () => {
    const s = XtreamLogic.seriesOf(
      f({ series_id: '44', name: 'Dark', category_id: '2' }),
      f({ '2': 'Serien' }),
    )!;
    const e = XtreamLogic.lazyEntry(a, s);
    expect(e).toBe(
      '#EXTINF:-1 group-title="Serien",Dark S01E01\nhttp://srv.tld:8080/series/user/pa%20ss%261/44.xtser',
    );
    const ser = parseM3u(e).items[0]!;
    expect(ser.kind).toBe('SERIES');
    expect(XtreamLogic.isLazy(ser)).toBe(true);
    expect(XtreamLogic.parseLazy(ser.episodes[0]!.url)).toEqual([a, '44']);
    // A "+" in a password is a plus, not a space
    expect(XtreamLogic.parseLazy('http://h/series/u/a+b/1.xtser')![0].pass).toBe('a+b');
    expect(XtreamLogic.parseLazy('http://h/series/u/p/1.mp4')).toBeNull();
    const real = item({
      id: 's',
      kind: 'SERIES',
      title: 'Dark',
      url: '',
      group: 'g',
      episodes: [
        {
          season: 1,
          num: 1,
          title: 'E',
          url: 'http://h/series/u/p/1.mp4',
          variants: [],
          quality: null,
        },
      ],
    });
    expect(XtreamLogic.isLazy(real)).toBe(false);
  });

  it('takes season, episode and address of an episode', () => {
    expect(
      XtreamLogic.episodeParts(a, f({ id: '9', episode_num: '4', container_extension: 'mkv' }), 3),
    ).toEqual([3, 4, 'http://srv.tld:8080/series/user/pa%20ss%261/9.mkv']);
    expect(
      XtreamLogic.episodeParts(a, f({ id: '9', episode_num: '4', season: '100' }), null),
    ).toBeNull();
    expect(XtreamLogic.episodeParts(a, f({ id: 'x', episode_num: '4' }), null)).toBeNull();
  });
});
