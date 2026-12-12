import { describe, expect, it } from 'vitest';
import { CatchupLogic } from './catchup-logic';

// Ported from Android `CatchupLogicTest.kt` (1.4.8 `f4a0360`), the parse side; URL building and
// the Xtream API part come with T-039.

const { XC, DEFAULT, SHIFT, MAX_DAYS } = CatchupLogic;

describe('CatchupLogic', () => {
  it('recognises an Xtream live address', () => {
    expect(CatchupLogic.xtreamLive('http://h.tv:8080/live/u/p/123.ts')).toEqual({
      host: 'http://h.tv:8080',
      user: 'u',
      pass: 'p',
      id: '123',
      ext: 'ts',
    });
    expect(CatchupLogic.xtreamLive('http://h.tv/u/p/9.m3u8')?.ext).toBe('m3u8');
    expect(CatchupLogic.xtreamLive('http://h.tv/u/p/9')?.ext).toBe('ts');
    expect(CatchupLogic.xtreamLive('http://h.tv/movie/u/p/9.mkv')).toBeNull();
    expect(CatchupLogic.xtreamLive('http://h.tv/hls/kanal/index.m3u8')).toBeNull();
  });

  it('reads the M3U details', () => {
    const xt = 'http://h.tv/live/u/p/5.ts';
    expect(
      CatchupLogic.fromInfo('#EXTINF:-1 tvg-id="a" catchup="xc" catchup-days="7",A', xt),
    ).toEqual({ mode: XC, days: 7, source: '' });
    // days only: the type follows from the URL
    expect(CatchupLogic.fromInfo('#EXTINF:-1 tvg-rec="3",A', xt)).toEqual({
      mode: XC,
      days: 3,
      source: '',
    });
    expect(CatchupLogic.fromInfo('#EXTINF:-1 timeshift="2",A', 'http://x.tv/a.m3u8')).toEqual({
      mode: SHIFT,
      days: 2,
      source: '',
    });
    // custom template
    expect(
      CatchupLogic.fromInfo(
        '#EXTINF:-1 catchup="default" catchup-days="5" catchup-source="http://x.tv/a.m3u8?start={utc}&end={utcend}",A',
        'http://x.tv/a.m3u8',
      ),
    ).toEqual({ mode: DEFAULT, days: 5, source: 'http://x.tv/a.m3u8?start={utc}&end={utcend}' });
    // nothing given / 0 days / xc without an Xtream URL
    expect(CatchupLogic.fromInfo('#EXTINF:-1 tvg-id="a",A', xt)).toBeNull();
    expect(CatchupLogic.fromInfo('#EXTINF:-1 catchup-days="0",A', xt)).toBeNull();
    expect(CatchupLogic.fromInfo('#EXTINF:-1 catchup="xc",A', 'http://x.tv/a.m3u8')).toBeNull();
    // the header line applies to all channels without their own setting
    const head = CatchupLogic.fromInfo('#EXTM3U catchup-days="4"', '');
    expect(CatchupLogic.fromInfo('#EXTINF:-1,A', xt, head)).toEqual({
      mode: XC,
      days: 4,
      source: '',
    });
    expect(CatchupLogic.fromInfo('#EXTINF:-1,A', 'http://x.tv/a.m3u8', head)).toEqual({
      mode: SHIFT,
      days: 4,
      source: '',
    });
    // too many days are capped
    expect(CatchupLogic.fromInfo('#EXTINF:-1 catchup-days="90",A', xt)?.days).toBe(MAX_DAYS);
  });

  it('stores and reads the details', () => {
    const m = new Map([
      ['1', { mode: XC, days: 7, source: '' }],
      ['2', { mode: DEFAULT, days: 3, source: 'http://x/{utc}' }],
    ]);
    expect(CatchupLogic.decode(CatchupLogic.encode(m))).toEqual(m);
    expect(CatchupLogic.decode('kaputt\n9\t99\t1\n')).toEqual(new Map());
  });
});
