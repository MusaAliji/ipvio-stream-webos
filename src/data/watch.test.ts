import { describe, expect, it } from 'vitest';
import { ResumeLogic } from '../logic/resume-logic';
import { memoryStore } from '../platform/storage';
import { openPrefs } from './prefs';
import { epProgress, resumeLog, saveProgress, watchStore, type WatchEntry } from './watch';

// Behaviour of Android `WatchStore`, `EpProgress`, `ResumeLog` (`Store.kt`) and
// `PlayerScreen.saveProgress` (1.4.8 `f4a0360`); stored values in Android's format so backups carry them.

const NOW = new Date(2026, 11, 9, 23, 5, 7).getTime();
const entry = (o: Partial<WatchEntry> = {}): WatchEntry => ({
  itemId: '123456',
  title: 'Matrix',
  url: 'http://h/movie/1.mkv',
  pos: 600_000,
  dur: 8_160_000,
  ts: NOW,
  season: 0,
  ep: 0,
  next: false,
  ...o,
});
const raw = (store: ReturnType<typeof memoryStore>, file: string, key: string, profile = 0) =>
  openPrefs(store, file, profile).getString(key);

describe('watchStore (ipvio_watch)', () => {
  it('stores an entry as the JSON array Android writes under "e"', () => {
    const store = memoryStore();
    watchStore(store, 2).save(entry(), null, NOW);
    expect(raw(store, 'ipvio_watch', 'e', 2)).toBe(
      `[{"i":"123456","t":"Matrix","u":"http://h/movie/1.mkv","p":600000,"d":8160000,"ts":${NOW},"s":0,"e":0,"n":false}]`,
    );
    expect(watchStore(store, 0).entries()).toEqual([]);
    expect(watchStore(store, 2).entries()).toEqual([entry()]);
  });

  it('reads entries Android wrote, without the optional fields', () => {
    const store = memoryStore();
    openPrefs(store, 'ipvio_watch', 0)
      .edit()
      .putString(
        'e',
        '[{"i":"9","t":"Show S1E2","u":"http:\\/\\/h\\/2.mkv","p":40000,"d":0,"ts":5}]',
      )
      .commit();
    expect(watchStore(store, 0).entries()).toEqual([
      entry({ itemId: '9', title: 'Show S1E2', url: 'http://h/2.mkv', pos: 40000, dur: 0, ts: 5 }),
    ]);
  });

  it('keeps the entries before a broken one, and reads garbage as empty', () => {
    const store = memoryStore();
    const p = openPrefs(store, 'ipvio_watch', 0);
    p.edit()
      .putString('e', `[{"i":"1","t":"a","u":"u","p":1,"d":2,"ts":3},{"i":"2","t":"b"},${'{}'}]`)
      .commit();
    expect(
      watchStore(store, 0)
        .entries()
        .map((e) => e.itemId),
    ).toEqual(['1']);
    p.edit().putString('e', 'not json').commit();
    expect(watchStore(store, 0).entries()).toEqual([]);
  });

  it('puts the newest first and keeps at most 30', () => {
    const store = memoryStore();
    const w = watchStore(store, 0);
    for (let i = 0; i < 32; i++) w.save(entry({ itemId: `id${i}` }), null, NOW);
    w.save(entry({ itemId: 'id5', pos: 700_000 }), null, NOW);
    const ids = w.entries().map((e) => e.itemId);
    expect(ids).toHaveLength(30);
    expect(ids.slice(0, 3)).toEqual(['id5', 'id31', 'id30']);
    expect(ids).not.toContain('id1');
  });

  it('a short look changes nothing and is logged as skipped', () => {
    const store = memoryStore();
    const w = watchStore(store, 0);
    w.save(entry({ pos: 20_000 }), null, NOW);
    expect(w.entries()).toEqual([]);
    expect(resumeLog(store, 0).lines()).toEqual([
      '09.12. 23:05:07  übergangen: Matrix #3456 20s/8160s',
    ]);
    w.save(entry(), null, NOW);
    w.save(entry({ pos: 20_000 }), null, NOW);
    expect(w.entries()[0]!.pos).toBe(600_000);
  });

  it('a watched movie leaves Continue watching', () => {
    const store = memoryStore();
    const w = watchStore(store, 0);
    w.save(entry(), null, NOW);
    w.save(entry({ pos: 8_000_000 }), null, NOW);
    expect(w.entries()).toEqual([]);
    expect(resumeLog(store, 0).lines()[0]).toBe(
      '09.12. 23:05:07  fertig: Matrix #3456 8000s/8160s',
    );
  });

  it('a watched episode offers the next one from position 0', () => {
    const store = memoryStore();
    const w = watchStore(store, 0);
    const ep = entry({
      itemId: 's_show',
      title: 'Show S1E2',
      season: 1,
      ep: 2,
      pos: 1_400_000,
      dur: 1_440_000,
    });
    const next = entry({
      itemId: 's_show',
      title: 'Show S1E3',
      season: 1,
      ep: 3,
      pos: 0,
      dur: 0,
      next: true,
    });
    w.save(ep, { ...next, pos: 5, dur: 7 }, NOW);
    expect(w.entries()).toEqual([next]);
    expect(resumeLog(store, 0).lines()[0]).toBe(
      '09.12. 23:05:07  fertig: Show S1E2 #show 1400s/1440s  → als Nächstes S1E3',
    );
  });

  it('logs a remembered position only when it moved more than a minute', () => {
    const store = memoryStore();
    const w = watchStore(store, 0);
    w.save(entry(), null, NOW);
    w.save(entry({ pos: 650_000 }), null, NOW);
    w.save(entry({ pos: 720_000 }), null, NOW);
    expect(resumeLog(store, 0).lines()).toEqual([
      '09.12. 23:05:07  gemerkt: Matrix #3456 720s/8160s',
      '09.12. 23:05:07  gemerkt: Matrix #3456 600s/8160s',
    ]);
  });

  it('removes one title or several', () => {
    const store = memoryStore();
    const w = watchStore(store, 0);
    for (const id of ['a', 'b', 'c']) w.save(entry({ itemId: id }), null, NOW);
    w.remove('b');
    expect(w.entries().map((e) => e.itemId)).toEqual(['c', 'a']);
    w.removeAll(new Set(['a', 'c', 'x']));
    expect(w.entries()).toEqual([]);
  });
});

describe('resumeLog (ipvio_resumelog)', () => {
  it('keeps the 25 newest lines, joined by newlines under "l"', () => {
    const store = memoryStore();
    const log = resumeLog(store, 1);
    for (let i = 0; i < 27; i++) log.add(`m${i}`, NOW);
    expect(log.lines()).toHaveLength(25);
    expect(log.lines()[0]).toBe('09.12. 23:05:07  m26');
    expect(raw(store, 'ipvio_resumelog', 'l', 1)!.split('\n')[24]).toBe('09.12. 23:05:07  m2');
  });
});

describe('epProgress (ipvio_eprog)', () => {
  it('stores "time|s:e:pos:dur;…" per series, in seconds', () => {
    const store = memoryStore();
    const p = epProgress(store, 0);
    p.put('s_show', 1, 2, 600_500, 1_440_000, NOW);
    p.put('s_show', 1, 3, 30_000, 1_440_000, NOW + 1);
    expect(raw(store, 'ipvio_eprog', 's_show')).toBe(`${NOW + 1}|1:2:600:1440;1:3:30:1440`);
    expect(p.of('s_show').get(ResumeLogic.key(1, 2))).toEqual({ pos: 600, dur: 1440 });
  });

  it('once seen stays seen, and an unknown length is ignored', () => {
    const store = memoryStore();
    const p = epProgress(store, 0);
    p.put('m', 0, 0, 1_400_000, 1_440_000, NOW);
    p.put('m', 0, 0, 10_000, 1_440_000, NOW);
    p.put('m', 0, 0, 10_000, 0, NOW);
    expect(p.of('m').get(ResumeLogic.key(0, 0))).toEqual({ pos: 1400, dur: 1440 });
  });

  it('marks episodes watched by hand and back', () => {
    const store = memoryStore();
    const p = epProgress(store, 0);
    const k = [ResumeLogic.key(1, 1), ResumeLogic.key(1, 2)];
    p.mark('s_x', k, true, NOW);
    expect(raw(store, 'ipvio_eprog', 's_x')).toBe(`${NOW}|1:1:60:60;1:2:60:60`);
    p.mark('s_x', k, false, NOW);
    expect(openPrefs(store, 'ipvio_eprog', 0).contains('s_x')).toBe(false);
  });

  it('forgets the oldest series above 400', () => {
    const store = memoryStore();
    const e = openPrefs(store, 'ipvio_eprog', 0).edit();
    for (let i = 0; i < 401; i++) e.putString(`s${i}`, `${1000 + i}|0:0:1:9`);
    e.commit();
    epProgress(store, 0).put('new', 0, 0, 5000, 9000, NOW);
    const all = openPrefs(store, 'ipvio_eprog', 0).all();
    expect(Object.keys(all)).toHaveLength(401);
    expect(all['s0']).toBeUndefined();
    expect(all['new']).toBe(`${NOW}|0:0:5:9`);
  });

  it('clears everything', () => {
    const store = memoryStore();
    const p = epProgress(store, 0);
    p.put('m', 0, 0, 5000, 9000, NOW);
    p.clear();
    expect(openPrefs(store, 'ipvio_eprog', 0).all()).toEqual({});
  });
});

describe('saveProgress (PlayerScreen.saveProgress)', () => {
  const req = {
    title: 'Matrix',
    url: 'http://h/movie/1.mkv',
    itemId: '123456',
    live: false,
    season: 0,
    episode: 0,
  };

  it('a movie outside the playlist: progress under (0, 0) and the resume point', () => {
    const store = memoryStore();
    saveProgress(store, 0, req, false, 600_000, 8_160_000, NOW);
    expect(raw(store, 'ipvio_eprog', '123456')).toBe(`${NOW}|0:0:600:8160`);
    expect(watchStore(store, 0).entries()).toEqual([entry()]);
  });

  it('a movie in the playlist: only the resume point, as on Android', () => {
    const store = memoryStore();
    saveProgress(store, 0, req, true, 600_000, 8_160_000, NOW);
    expect(raw(store, 'ipvio_eprog', '123456')).toBeNull();
    expect(watchStore(store, 0).entries()).toEqual([entry()]);
  });

  it('an episode of a listed series: progress under its season and number', () => {
    const store = memoryStore();
    const ep = { ...req, title: 'Show S2E5', itemId: 's_show', season: 2, episode: 5 };
    saveProgress(store, 1, ep, false, 600_000, 1_440_000, NOW);
    expect(raw(store, 'ipvio_eprog', 's_show', 1)).toBeNull();
    saveProgress(store, 0, ep, true, 600_000, 1_440_000, NOW);
    expect(raw(store, 'ipvio_eprog', 's_show')).toBe(`${NOW}|2:5:600:1440`);
    expect(watchStore(store, 0).entries()[0]).toMatchObject({ itemId: 's_show', season: 2, ep: 5 });
  });

  it('an unknown length still remembers the position', () => {
    const store = memoryStore();
    saveProgress(store, 0, req, false, 600_000, 0, NOW);
    expect(watchStore(store, 0).entries()).toEqual([entry({ dur: 0 })]);
    expect(raw(store, 'ipvio_eprog', '123456')).toBeNull();
  });

  it('live and position 0 save nothing', () => {
    const store = memoryStore();
    saveProgress(store, 0, { ...req, live: true }, false, 600_000, 0, NOW);
    saveProgress(store, 0, req, false, 0, 8_160_000, NOW);
    expect(watchStore(store, 0).entries()).toEqual([]);
    expect(openPrefs(store, 'ipvio_eprog', 0).all()).toEqual({});
  });
});
