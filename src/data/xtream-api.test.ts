import { describe, expect, it } from 'vitest';
import { PlaylistError } from '../logic/playlist-logic';
import { ACCT, ANSWERS, type Answer, provider } from './fake-provider.test-util';
import { createXtreamApi } from './xtream-api';

// Behaviour of Android `XtreamApi.kt` (1.4.8 `f4a0360`), which has no unit test: a fake
// provider answers by action.

function run(answers: Record<string, Answer | Answer[]>) {
  const p = provider(answers);
  const api = createXtreamApi({ stream: p.stream, ua: 'VLC' });
  const lines: string[] = [];
  const phases: string[] = [];
  const temp: number[] = [];
  const done = api.write(ACCT, (l) => lines.push(l), {
    onPhase: (s) => phases.push(s),
    check: () => {},
    onTempBytes: (k) => temp.push(k),
  });
  return { p, api, lines, phases, temp, done };
}

describe('XtreamApi', () => {
  it('writes the list in get.php order: head, channels, movies, series', async () => {
    const r = run({ ...ANSWERS });
    expect(await r.done).toBe(4);
    expect(r.lines).toEqual([
      '#EXTM3U url-tvg="http://srv.tld/xmltv.php?username=u&password=p"',
      '#EXTINF:-1 group-title="DE | TV",Das Erste',
      'http://srv.tld/live/u/p/1.ts',
      '#EXTINF:-1 group-title="DE | TV",ZDF',
      'http://srv.tld/live/u/p/2.ts',
      '#EXTINF:-1 group-title="Filme",Dune (2021)',
      'http://srv.tld/movie/u/p/8.mkv',
      '#EXTINF:-1 group-title="Sonstige",Dark S01E01',
      'http://srv.tld/series/u/p/44.xtser',
    ]);
    expect(r.phases).toEqual([
      'Zugang wird geprüft …',
      'Sender werden geladen …',
      'Filme werden geladen …',
      'Serien werden geladen …',
    ]);
    // Movies and series were requested before the channel list finished
    expect(r.p.calls.indexOf('get_vod_streams')).toBeLessThan(
      r.p.calls.indexOf('get_live_streams'),
    );
  });

  it('counts the waiting movies and series for the progress and takes them back when added', async () => {
    const r = run({ ...ANSWERS });
    await r.done;
    expect(Math.max(...r.temp)).toBeGreaterThan(0);
    expect(r.temp.reduce((s, k) => s + k, 0)).toBe(0);
  });

  it('refuses a rejected login or an answer that is no login', async () => {
    const no = run({ ...ANSWERS, '': { body: '{"user_info": {"auth": 0}}' } });
    await expect(no.done).rejects.toThrow(
      'Zugang abgelehnt. Benutzername, Passwort oder Abo prüfen.',
    );
    const html = run({ ...ANSWERS, '': { body: '<html>884</html>' } });
    await expect(html.done).rejects.toThrow(
      'Die Schnittstelle des Anbieters antwortet nicht wie erwartet.',
    );
    const http = run({ ...ANSWERS, '': { status: 403 } });
    await expect(http.done).rejects.toThrow('Zugang abgelehnt (403)');
  });

  it('fetches a part that failed in parallel again on its own after the channels', async () => {
    const r = run({
      ...ANSWERS,
      get_vod_streams: [{ status: 884 }, ANSWERS.get_vod_streams!],
      get_series: [{ body: '{"error": "busy"}' }, ANSWERS.get_series!],
    });
    expect(await r.done).toBe(4);
    expect(r.p.calls.filter((c) => c === 'get_vod_streams')).toHaveLength(2);
    expect(r.p.calls.filter((c) => c === 'get_series')).toHaveLength(2);
    expect(r.lines).toContain('http://srv.tld/movie/u/p/8.mkv');
    expect(r.temp.reduce((s, k) => s + k, 0)).toBe(0);
  });

  it('fails as incomplete when a list is missing although the provider has its categories', async () => {
    const r = run({ ...ANSWERS, get_vod_streams: { body: '{"error": "busy"}' } });
    const e = await r.done.catch((x: unknown) => x);
    expect(e).toBeInstanceOf(PlaylistError);
    expect((e as PlaylistError).incomplete).toBe(true);
    expect((e as Error).message).toMatch(/^Der Anbieter hat die Filmliste nicht geliefert/);
  });

  it('accepts a provider without series', async () => {
    const r = run({ ...ANSWERS, get_series: { body: '[]' } });
    expect(await r.done).toBe(3);
  });

  it('stops every request on cancel', async () => {
    const r = run({
      ...ANSWERS,
      get_live_streams: { hang: true },
      get_vod_streams: { hang: true },
    });
    await new Promise((res) => setTimeout(res, 10));
    expect(r.p.open()).toBeGreaterThan(0);
    r.api.cancel();
    await expect(r.done).rejects.toMatchObject({ name: 'AbortError' });
    await new Promise((res) => setTimeout(res, 0));
    expect(r.p.open()).toBe(0);
  });

  it('starts no request for movies or series once the channel list failed', async () => {
    const r = run({
      ...ANSWERS,
      get_vod_categories: { hang: true },
      get_series_categories: { hang: true },
      get_live_streams: { status: 500 },
    });
    await expect(r.done).rejects.toThrow('(500)');
    await new Promise((res) => setTimeout(res, 10));
    expect(r.p.calls).not.toContain('get_vod_streams');
    expect(r.p.calls).not.toContain('get_series');
    expect(r.p.open()).toBe(0);
  });

  it('reads the names of the live categories, empty on error', async () => {
    const ok = provider(ANSWERS);
    expect(await createXtreamApi({ stream: ok.stream, ua: 'x' }).liveCategoryNames(ACCT)).toEqual([
      'DE | TV',
    ]);
    const bad = provider({ get_live_categories: { body: 'oops' } });
    expect(await createXtreamApi({ stream: bad.stream, ua: 'x' }).liveCategoryNames(ACCT)).toEqual(
      [],
    );
  });
});

describe('XtreamApi.episodeList', () => {
  const list = (answers: Record<string, Answer | Answer[]>) => {
    const p = provider(answers);
    return { p, run: () => createXtreamApi({ stream: p.stream, ua: 'x' }).episodeList(ACCT, '44') };
  };

  it('reads episodes by season, sorted, the first of a repeated episode only', async () => {
    const r = list({
      get_series_info: {
        body: JSON.stringify({
          info: { name: 'Dark' },
          episodes: {
            '2': [{ id: 21, episode_num: 1, container_extension: 'mkv' }],
            '1': [
              { id: 12, episode_num: '2' },
              { id: 11, episode_num: 1, season: 1 },
              { id: 99, episode_num: 2 },
              'junk',
              { episode_num: 3 },
            ],
          },
        }),
      },
    });
    const eps = await r.run();
    expect(eps?.map((e) => [e.season, e.num, e.url, e.title])).toEqual([
      [1, 1, 'http://srv.tld/series/u/p/11.mp4', 'Episode 1'],
      [1, 2, 'http://srv.tld/series/u/p/12.mp4', 'Episode 2'],
      [2, 1, 'http://srv.tld/series/u/p/21.mkv', 'Episode 1'],
    ]);
    expect(r.p.calls).toEqual(['get_series_info']);
  });

  it('reads a plain list (season from the entry, else 1)', async () => {
    const r = list({
      get_series_info: {
        body: '{"episodes": [{"id": 5, "episode_num": 1, "season": 3}, {"id": 6, "episode_num": 2}]}',
      },
    });
    expect((await r.run())?.map((e) => [e.season, e.num])).toEqual([
      [1, 2],
      [3, 1],
    ]);
  });

  it('reads episodes nested one level deeper', async () => {
    const r = list({
      get_series_info: {
        body: '{"episodes": {"2": [[{"id": 5, "episode_num": 1}], {"id": 6, "episode_num": 2}]}}',
      },
    });
    expect((await r.run())?.map((e) => [e.season, e.num])).toEqual([
      [2, 1],
      [2, 2],
    ]);
  });

  it('tries a lost connection once more, but not an HTTP error or a refused answer', async () => {
    const lost = list({
      get_series_info: [{ error: new Error('connection reset') }, { body: '{"episodes": []}' }],
    });
    expect(await lost.run()).toEqual([]);
    expect(lost.p.calls).toHaveLength(2);
    const http = list({ get_series_info: { status: 500 } });
    expect(await http.run()).toBeNull();
    expect(http.p.calls).toHaveLength(1);
    const html = list({ get_series_info: { body: '[1]' } });
    expect(await html.run()).toBeNull();
    const twice = list({ get_series_info: { error: new Error('connection reset') } });
    expect(await twice.run()).toBeNull();
    expect(twice.p.calls).toHaveLength(2);
  });
});
