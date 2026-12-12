import { describe, expect, it } from 'vitest';
import { item, type Item, type Kind } from '../logic/models';
import type { HttpHead, HttpRequest, HttpSink } from '../platform/http';
import { type LargeStore, memoryLargeStore } from '../platform/large-store';
import { type KeyValueStore, memoryStore } from '../platform/storage';
import {
  createPlaylistStore,
  keyOf,
  MSG_CANCEL,
  MSG_INCOMPLETE,
  MSG_TOO_BIG,
  type ParserFactory,
  type PlaylistStoreDeps,
} from './playlist-store';
import { javaHashCode } from './java-hash';
import { ANSWERS, type Answer, provider } from './fake-provider.test-util';
import { candidates, markFailed, markWorking } from './host-failover';
import { createLazySeries } from './lazy-series';
import { createM3uParser } from './m3u-parser';
import { openPrefs } from './prefs';
import type { Secrets } from './secrets';

// Behaviour of Android `PlaylistStore.kt` (1.4.8 `f4a0360`) through the store's interface. Android
// has no test for the store; the M3U parser is T-020, so a line parser "KIND|lang|title|url" stands in.

const URL_A = 'http://h/get.php?username=u&password=p';
/** Not an Xtream login: no API fallback. */
const URL_M = 'http://h/list.m3u';
const LIST =
  [
    '#EXTM3U',
    'LIVE|de|Das Erste|http://h/1',
    'LIVE|tr|TRT 1|http://h/2',
    'MOVIE|de|Matrix|http://h/3',
    'SERIES|en|Lost|http://h/4',
  ].join('\n') + '\n';

const parser: ParserFactory = (hidden, check) => {
  const items: Item[] = [];
  const counts = new Map<string, number>();
  const bytes = new Map<string, number>();
  let n = 0;
  let shown = 0;
  return {
    line(l) {
      if (l === '' || l.startsWith('#')) return;
      const [kind, lang, title, url] = l.split('|') as [Kind, string, string, string];
      counts.set(lang, (counts.get(lang) ?? 0) + 1);
      bytes.set(lang, (bytes.get(lang) ?? 0) + l.length);
      if (!hidden.has(lang)) shown += l.length;
      if (++n % 2000 === 0) check(shown);
      if (!hidden.has(lang)) items.push(item({ id: url, kind, title, url, group: 'G', lang }));
    },
    end: () => ({ items, epgUrls: ['http://epg'], counts, bytes, catchup: new Map() }),
  };
};

const secrets = (canEncrypt = true): Secrets => ({
  plainFallback: !canEncrypt,
  encrypt: (s) => Promise.resolve(canEncrypt ? 'v1:' + s : null),
  decrypt: (t) =>
    Promise.resolve(t.startsWith('v1:') && !t.startsWith('v1:BAD') ? t.slice(3) : null),
});

interface Reply {
  status?: number;
  body?: string | Uint8Array;
  /** Content-Type; default audio/x-mpegurl. */
  type?: string;
  /** Content-Length to announce; default the body length, -1 = none. */
  length?: number;
  error?: Error;
  /** Never ends until cancelled. */
  hang?: boolean;
}

/** [replies] answer the list requests in turn; player_api.php goes to [api] (a fake provider, default all 404). */
function network(replies: Reply[], api: Record<string, Answer | Answer[]> = {}) {
  const calls: HttpRequest[] = [];
  const prov = provider(api);
  const stream = (req: HttpRequest, sink: HttpSink) => {
    if (req.url.includes('/player_api.php')) return prov.stream(req, sink);
    calls.push(req);
    const r = replies.shift() ?? { error: new Error('offline') };
    let cancel = () => {};
    const done = (async (): Promise<HttpHead> => {
      await Promise.resolve();
      if (r.error) throw r.error;
      const head: HttpHead = {
        status: r.status ?? 200,
        headers: { 'content-type': r.type ?? 'audio/x-mpegurl' },
        url: req.url,
        via: 'browser',
      };
      sink.onHead?.(head);
      const b =
        typeof r.body === 'string' || r.body === undefined
          ? new TextEncoder().encode(r.body ?? '')
          : r.body;
      for (let i = 0; i < b.length; i += 7) {
        sink.onChunk(b.subarray(i, i + 7));
        sink.onProgress?.(Math.min(i + 7, b.length), r.length ?? b.length);
      }
      if (r.hang)
        await new Promise((_, reject) => {
          cancel = () => reject(Object.assign(new Error('Cancelled'), { name: 'AbortError' }));
        });
      return head;
    })();
    return { done, cancel: () => cancel() };
  };
  return { stream, calls, api: prov };
}

interface Env {
  prefs: KeyValueStore;
  large: LargeStore;
}

function make(
  replies: Reply[],
  o: Partial<PlaylistStoreDeps> & { env?: Env; api?: Record<string, Answer | Answer[]> } = {},
) {
  const env = o.env ?? { prefs: memoryStore(), large: memoryLargeStore() };
  const net = network(replies, o.api);
  const reports: string[] = [];
  const store = createPlaylistStore({
    prefs: env.prefs,
    large: env.large,
    secrets: secrets(),
    parser,
    stream: net.stream,
    appVersion: '0.1.0',
    profile: 0,
    heap: () => null,
    gzip: true,
    sleep: () => Promise.resolve(),
    report: (m) => reports.push(m),
    ...o,
  });
  return { store, env, net, reports, prefs: () => openPrefs(env.prefs, 'ipvio', 0) };
}

const titles = (items: readonly Item[] | undefined) => (items ?? []).map((i) => i.title);
const hideLangs = (env: Env, hidden: string) =>
  openPrefs(env.prefs, 'ipvio_lang', 0).edit().putString('hidden', hidden).apply();

describe('playlist store', () => {
  it('adds a playlist: loads, saves it encrypted, stores counts and the cache', async () => {
    const { store, net, prefs } = make([{ body: LIST }]);
    expect(await store.load(URL_A, { save: true })).toBe(true);
    expect(titles(store.loaded?.items)).toEqual(['Das Erste', 'TRT 1', 'Matrix', 'Lost']);
    expect(store.lists).toEqual([{ name: 'h', url: URL_A }]);
    expect(store.active).toBe(0);
    expect(prefs().getString('lists_enc')).toBe(
      'v1:' + JSON.stringify([{ name: 'h', url: URL_A }]),
    );
    expect(prefs().getString('lists')).toBeNull();
    expect(await store.pending()).toBeNull();
    expect(store.typeCounts(URL_A)).toEqual({ live: 2, movies: 1, series: 1 });
    expect(store.loaded?.epg).toEqual(['http://epg', 'http://h/xmltv.php?username=u&password=p']);
    expect(net.calls[0]!.headers!['User-Agent']).toBe('VLC/3.0.21 LibVLC/3.0.21');
    expect(net.calls[0]!.timeoutMs).toBe(120_000);
    expect((await store.readHeader(URL_A))?.counts).toEqual(
      new Map([
        ['de', 2],
        ['tr', 1],
        ['en', 1],
      ]),
    );
  });

  it('the cache survives a restart and loads without network', async () => {
    const first = make([{ body: LIST }]);
    await first.store.load(URL_A, { save: true });
    const second = make([], { env: first.env });
    await second.store.init();
    expect(second.store.savedUrl()).toBe(URL_A);
    expect(await second.store.load(URL_A, { skipNetworkWhenCached: true })).toBe(true);
    expect(titles(second.store.loaded?.items)).toEqual(['Das Erste', 'TRT 1', 'Matrix', 'Lost']);
    expect(second.net.calls).toEqual([]);
  });

  it('hidden languages are not loaded but counted, and a changed selection re-parses the stored whole list', async () => {
    const { store, env, net } = make([{ body: LIST }]);
    hideLangs(env, 'tr');
    await store.load(URL_A, { save: true });
    expect(titles(store.loaded?.items)).toEqual(['Das Erste', 'Matrix', 'Lost']);
    expect(store.loaded?.counts.get('tr')).toBe(1);
    expect((await store.readHeader(URL_A))?.hidden).toEqual(new Set(['tr']));
    hideLangs(env, 'de,en');
    expect(await store.reapplyLanguages()).toBe(true);
    expect(titles(store.loaded?.items)).toEqual(['TRT 1']);
    expect(net.calls.length).toBe(1); // no second download
    expect((await store.readHeader(URL_A))?.hidden).toEqual(new Set(['de', 'en']));
  });

  it('a failed add stays remembered with its message; the list is unchanged', async () => {
    const { store } = make([{ status: 404 }]);
    expect(await store.load(URL_A, { save: true })).toBe(false);
    expect(store.state.error).toBe('Playlist nicht gefunden (404). Adresse prüfen.');
    expect(store.lists).toEqual([]);
    expect(await store.pending()).toEqual({
      url: URL_A,
      state: 'fail',
      attempts: 1,
      msg: 'Playlist nicht gefunden (404). Adresse prüfen.',
    });
  });

  it('a lost connection is retried from the start', async () => {
    const { store, net } = make([{ error: new Error('reset') }, { body: LIST }]);
    expect(await store.load(URL_A, { save: true })).toBe(true);
    expect(net.calls.length).toBe(2);
    expect(titles(store.loaded?.items).length).toBe(4);
  });

  it('a cut-off download is retried and never stored', async () => {
    const short = make([1, 2, 3].map(() => ({ body: LIST, length: LIST.length + 10 })));
    expect(await short.store.load(URL_M, { save: true })).toBe(false);
    expect(short.store.state.error).toBe(MSG_INCOMPLETE);
    expect(short.net.calls.length).toBe(3);
    expect(await short.store.readHeader(URL_M)).toBeNull();
    // without a size: the end shows the cut (an entry without its address)
    const cut = make([1, 2, 3].map(() => ({ body: LIST + '#EXTINF:-1,X\n', length: -1 })));
    expect(await cut.store.load(URL_M)).toBe(false);
    expect(cut.store.state.error).toBe(MSG_INCOMPLETE);
  });

  it('stops before memory runs out and asks next time', async () => {
    const big =
      '#EXTM3U\n' +
      Array.from({ length: 2500 }, (_, k) => `LIVE|de|S ${k}|http://h/${k}`).join('\n');
    const { store } = make([{ body: big }], {
      heap: () => ({ used: 900_000_000, limit: 1_000_000_000 }),
    });
    expect(await store.load(URL_A, { save: true })).toBe(false);
    expect(store.state.error).toBe(MSG_TOO_BIG);
    expect(store.askNext).toBe(true);
    expect(store.budget()).toBe(Math.trunc((1_000_000_000 * 0.4) / 2.3));
  });

  it('stops on the shown bytes when the heap reading is frozen (webOS 25)', async () => {
    const big =
      '#EXTM3U\n' +
      Array.from({ length: 2500 }, (_, k) => `LIVE|de|S ${k}|http://h/${k}`).join('\n');
    // budget 40,000 bytes; 2,000 lines are about 48,000
    const frozen = () => ({ used: 10_000_000, limit: 65_000 });
    const { store } = make([{ body: big }], { heap: frozen });
    expect(await store.load(URL_A, { save: true })).toBe(false);
    expect(store.state.error).toBe(MSG_TOO_BIG);
  });

  it('a cache too big for the budget is not read', async () => {
    // long enough for the guard to run on the stored whole list too
    const big =
      '#EXTM3U\n' +
      Array.from({ length: 2500 }, (_, k) => `LIVE|de|S ${k}|http://h/${k}`).join('\n');
    const first = make([{ body: big }]);
    await first.store.load(URL_A, { save: true });
    const small = make([], { env: first.env, heap: () => ({ used: 0, limit: 65_000 }) });
    await small.store.load(URL_A, { skipNetworkWhenCached: true });
    expect(small.store.loaded).toBeNull();
  });

  it('a list in another charset is stored as UTF-8 for the next language change', async () => {
    const latin1 = Uint8Array.from(
      '#EXTM3U\nLIVE|de|Gr\u00f6\u00dfe|http://h/1\nLIVE|tr|TRT|http://h/2\n',
      (c) => c.charCodeAt(0),
    );
    const { store, env } = make([{ body: latin1, type: 'audio/x-mpegurl; charset=ISO-8859-1' }]);
    await store.load(URL_A, { save: true });
    expect(titles(store.loaded?.items)).toEqual(['Größe', 'TRT']);
    hideLangs(env, 'tr');
    await store.reapplyLanguages();
    expect(titles(store.loaded?.items)).toEqual(['Größe']);
  });

  it('a failed refresh keeps the stored whole list', async () => {
    const { store, env } = make([{ body: LIST }, { body: '#EXTM3U\n' }]);
    await store.load(URL_A, { save: true });
    expect(await store.load(URL_A)).toBe(false);
    expect(titles(store.loaded?.items).length).toBe(4); // the old list stays on screen
    expect(store.state.refreshError).toBe('Keine Sender in der Playlist gefunden.');
    hideLangs(env, 'de');
    await store.reapplyLanguages();
    expect(titles(store.loaded?.items)).toEqual(['TRT 1', 'Lost']);
  });

  it('cancel while the cache is read resolves with the cancel message', async () => {
    // The guard runs every 2,000 entries
    const big =
      '#EXTM3U\n' +
      Array.from({ length: 2500 }, (_, k) => `LIVE|de|S ${k}|http://h/${k}`).join('\n');
    const first = make([{ body: big }]);
    await first.store.load(URL_A, { save: true });
    let open = () => {};
    const gate = new Promise<void>((r) => (open = r));
    const slow: LargeStore = {
      ...first.env.large,
      get: async <T>(k: string) => {
        if (k.includes('/')) await gate;
        return first.env.large.get<T>(k);
      },
    };
    const { store } = make([], { env: { prefs: first.env.prefs, large: slow } });
    const loading = store.load(URL_A, { skipNetworkWhenCached: true });
    await new Promise((r) => setTimeout(r, 0));
    store.cancel();
    open();
    expect(await loading).toBe(false);
    expect(store.state.error).toBe(MSG_CANCEL);
  });

  it('cancel stops the download; the job is remembered as cancelled', async () => {
    const { store } = make([{ body: LIST, hang: true }]);
    const loading = store.load(URL_A, { save: true });
    await new Promise((r) => setTimeout(r, 0));
    store.cancel();
    expect(await loading).toBe(false);
    expect(store.state.error).toBe(MSG_CANCEL);
    expect((await store.pending())?.msg).toBe(MSG_CANCEL);
  });

  it('keeps an undecryptable saved list and reports it', async () => {
    const env = { prefs: memoryStore(), large: memoryLargeStore() };
    openPrefs(env.prefs, 'ipvio', 0).edit().putString('lists_enc', 'v1:BAD').apply();
    const { store, reports, prefs } = make([{ body: LIST }], { env });
    await store.load(URL_A, { save: true });
    expect(reports).toEqual(['The saved playlist list could not be decrypted']);
    expect(prefs().getString('lists_enc_unreadable')).toBe('v1:BAD');
    expect(store.lists.length).toBe(1);
  });

  it('adopts an old plain-text list and falls back to plain text without a key', async () => {
    const env = { prefs: memoryStore(), large: memoryLargeStore() };
    openPrefs(env.prefs, 'ipvio', 0).edit().putString('url', URL_A).apply();
    const enc = make([], { env });
    await enc.store.init();
    expect(enc.store.lists).toEqual([{ name: 'h', url: URL_A }]);
    expect(enc.prefs().getString('url')).toBeNull();
    expect(enc.prefs().getString('lists_enc')).not.toBeNull();
    const plain = make([{ body: LIST }], { secrets: secrets(false) });
    await plain.store.load(URL_A, { save: true });
    expect(plain.prefs().getString('lists')).toBe(JSON.stringify([{ name: 'h', url: URL_A }]));
    expect(plain.prefs().getString('lists_enc')).toBeNull();
    expect(plain.prefs().getString('pending')).toBeNull();
  });

  it('remove deletes the stored files; leftovers of an unfinished write go at start', async () => {
    const { store, env } = make([{ body: LIST }]);
    await store.load(URL_A, { save: true });
    expect((await env.large.keys()).length).toBeGreaterThan(0);
    await store.remove(0);
    expect(store.lists).toEqual([]);
    expect(store.loaded).toBeNull();
    expect(await env.large.keys()).toEqual([]);
    await env.large.set(`pl_${keyOf(URL_A)}.bin/123/0`, new Uint8Array(1));
    await make([], { env }).store.init();
    expect(await env.large.keys()).toEqual([]);
  });
});

describe('playlist store with the M3U parser', () => {
  const M3U = `#EXTM3U
#EXTINF:-1 tvg-id="ard" catchup="xc" catchup-days="7" group-title="DE",Das Erste
http://h.tv/live/u/p/1.ts
#EXTINF:-1 group-title="Filme",Matrix (1999)
http://h.tv/movie/u/p/3.mkv
`;
  const cuKey = `pl_${keyOf(URL_A)}.cu`;
  const m3u = (replies: Reply[], env?: Env) => make(replies, { parser: createM3uParser, env });

  it('loads an M3U address and stores its catch-up details (Android `pl_<hash>.cu`)', async () => {
    const { store, env } = m3u([{ body: M3U }]);
    expect(await store.load(URL_A, { save: true })).toBe(true);
    expect(titles(store.loaded?.items)).toEqual(['Das Erste', 'Matrix']);
    const ard = store.loaded!.items[0]!;
    expect(ard.id).toBe(String(javaHashCode('http://h.tv/live/u/p/1.ts')));
    expect(await env.large.get(cuKey)).toBe(`#cu1\n#xt\t0\n[m]\n${ard.id}\t1\t7\t\n[x]\n`);
  });

  it('a new parse keeps the Xtream archive details of the stored file', async () => {
    const env = { prefs: memoryStore(), large: memoryLargeStore() };
    await env.large.set(
      cuKey,
      '#cu1\n#tz\tEurope/Berlin\n#xt\t123\n[m]\nold\t4\t2\t\n[x]\n10\t5\n',
    );
    const { store } = m3u([{ body: M3U }], env);
    await store.load(URL_A, { save: true });
    const id = store.loaded!.items[0]!.id;
    expect(await env.large.get(cuKey)).toBe(
      `#cu1\n#tz\tEurope/Berlin\n#xt\t123\n[m]\n${id}\t1\t7\t\n[x]\n10\t5\n`,
    );
  });

  it('refuses an address that is not http(s), without a download', async () => {
    const { store, net } = m3u([]);
    expect(await store.load('ftp://h/list.m3u', { save: true })).toBe(false);
    expect(store.state.error).toBe(
      'Bitte eine gültige Adresse eingeben (beginnt mit http:// oder https://).',
    );
    expect(net.calls).toEqual([]);
    expect(await store.pending()).toBeNull();
  });

  it('an unknown host is not retried', async () => {
    const { store, net } = m3u([{ error: new Error('getaddrinfo ENOTFOUND h') }, { body: M3U }]);
    expect(await store.load(URL_A, { save: true })).toBe(false);
    expect(store.state.error).toBe('Server nicht gefunden. Adresse und Internetverbindung prüfen.');
    expect(net.calls).toHaveLength(1);
  });
});

describe('playlist store with an Xtream login', () => {
  const M3U = '#EXTM3U\n#EXTINF:-1 group-title="DE | TV",Das Erste\nhttp://h/live/u/p/1.ts\n';
  const API_TITLES = ['Das Erste', 'ZDF', 'Dune', 'Dark'];
  const xt = (replies: Reply[], api: Record<string, Answer | Answer[]>, env?: Env) =>
    make(replies, { parser: createM3uParser, api, env });
  const marker = `xt_api_${keyOf(URL_A)}`;

  it('get.php refused: the list comes from the API, and the login keeps using it', async () => {
    const first = xt([{ status: 884 }], ANSWERS);
    expect(await first.store.load(URL_A, { save: true })).toBe(true);
    expect(titles(first.store.loaded?.items)).toEqual(API_TITLES);
    expect(first.store.loaded!.items[3]!.episodes[0]!.url).toBe('http://h/series/u/p/44.xtser');
    expect(first.prefs().getBoolean(marker, false)).toBe(true);
    // The provider's category order
    expect(first.store.loaded!.order).toEqual(
      new Map([
        ['Filme', 0],
        ['DE | TV', 0],
      ]),
    );
    const again = xt([], ANSWERS, first.env);
    expect(await again.store.load(URL_A)).toBe(true);
    expect(again.net.calls).toEqual([]);
    expect(titles(again.store.loaded?.items)).toEqual(API_TITLES);
  });

  it('a get.php answer that is no list, or a cut one, goes to the API at once', async () => {
    const html = xt([{ body: '<html>884</html>' }], ANSWERS);
    expect(await html.store.load(URL_A)).toBe(true);
    expect(titles(html.store.loaded?.items)).toEqual(API_TITLES);
    const cut = xt([{ body: M3U, length: M3U.length + 10 }], ANSWERS);
    expect(await cut.store.load(URL_A)).toBe(true);
    expect(cut.net.calls).toHaveLength(1);
    expect(titles(cut.store.loaded?.items)).toEqual(API_TITLES);
  });

  it('when the API fails too the get.php error is shown, a refused login instead', async () => {
    const both = xt([{ status: 404 }], {});
    expect(await both.store.load(URL_A)).toBe(false);
    expect(both.store.state.error).toBe('Playlist nicht gefunden (404). Adresse prüfen.');
    expect(both.prefs().getBoolean(marker, false)).toBe(false);
    const refused = xt([{ status: 404 }], { '': { body: '{"user_info": {"auth": 0}}' } });
    expect(await refused.store.load(URL_A)).toBe(false);
    expect(refused.store.state.error).toBe(
      'Zugang abgelehnt. Benutzername, Passwort oder Abo prüfen.',
    );
  });

  it('an incomplete API list drops the marker and loads get.php once', async () => {
    const env = { prefs: memoryStore(), large: memoryLargeStore() };
    openPrefs(env.prefs, 'ipvio', 0).edit().putBoolean(marker, true).apply();
    const r = xt([{ body: M3U }], { ...ANSWERS, get_vod_streams: { body: '{}' } }, env);
    expect(await r.store.load(URL_A)).toBe(true);
    expect(titles(r.store.loaded?.items)).toEqual(['Das Erste']);
    expect(r.prefs().getBoolean(marker, false)).toBe(false);
  });

  it('a get.php list without a size that lacks most live categories is loaded from the API', async () => {
    const cats = ['DE | TV', 'AT', 'CH', 'UK', 'US', 'FR'].map(
      (n, i) => `{"category_id": "${i + 1}", "category_name": "${n}"}`,
    );
    const api = { ...ANSWERS, get_live_categories: { body: `[${cats.join(',')}]` } };
    const unsized = xt([{ body: M3U, length: -1 }], api);
    expect(await unsized.store.load(URL_A)).toBe(true);
    expect(titles(unsized.store.loaded?.items)).toEqual(API_TITLES);
    // With a known size the list is taken as it is
    const sized = xt([{ body: M3U }], api);
    expect(await sized.store.load(URL_A)).toBe(true);
    expect(titles(sized.store.loaded?.items)).toEqual(['Das Erste']);
  });

  it('progress keeps growing while the list is built from the API', async () => {
    const many = (n: number, f: (i: number) => string) =>
      `[${Array.from({ length: n }, (_, i) => f(i)).join(',')}]`;
    const api = {
      ...ANSWERS,
      get_live_streams: {
        body: many(3000, (i) => `{"stream_id": ${i}, "name": "Sender ${i}", "category_id": "1"}`),
      },
      get_vod_streams: {
        body: many(3000, (i) => `{"stream_id": ${i}, "name": "Film ${i}", "category_id": "5"}`),
      },
    };
    const r = xt([{ status: 884 }], api);
    const seen: number[] = [];
    const phases = new Set<string>();
    r.store.subscribe(() => {
      seen.push(r.store.state.bytesRead);
      phases.add(r.store.state.phase);
    });
    expect(await r.store.load(URL_A)).toBe(true);
    expect(r.store.loaded!.items).toHaveLength(6001);
    const during = seen.slice(seen.lastIndexOf(0)).filter((b) => b > 0);
    expect(during.length).toBeGreaterThan(3);
    for (let i = 1; i < during.length; i++)
      expect(during[i]).toBeGreaterThanOrEqual(during[i - 1]!);
    expect(phases).toContain('Sender werden geladen …');
    expect(phases).toContain('Filme werden geladen …');
    expect(phases).toContain('Serien werden geladen …');
  });

  it('a list from the API is stored whole, so another language selection needs no network', async () => {
    const r = xt([{ status: 884 }], ANSWERS);
    await r.store.load(URL_A, { save: true });
    hideLangs(r.env, 'de');
    expect(await r.store.reapplyLanguages()).toBe(true);
    expect(titles(r.store.loaded?.items)).toEqual(['Dune', 'Dark']);
  });

  it('cancel stops the API requests', async () => {
    const r = xt([{ status: 884 }], { ...ANSWERS, get_live_streams: { hang: true } });
    const loading = r.store.load(URL_A, { save: true });
    await new Promise((res) => setTimeout(res, 10));
    expect(r.net.api.open()).toBeGreaterThan(0);
    r.store.cancel();
    expect(await loading).toBe(false);
    expect(r.store.state.error).toBe(MSG_CANCEL);
    expect(r.net.api.open()).toBe(0);
  });

  it('a lazy series loads its seasons on opening (LazySeries)', async () => {
    const r = xt([{ status: 884 }], {
      ...ANSWERS,
      get_series_info: {
        body: '{"episodes": {"1": [{"id": 7, "episode_num": 1}], "2": [{"id": 8, "episode_num": 1}]}}',
      },
    });
    await r.store.load(URL_A, { save: true });
    const lazy = createLazySeries({ episodeList: r.store.episodeList });
    const dark = r.store.merged.visible().find((i) => i.title === 'Dark')!;
    expect(lazy.isStub(dark)).toBe(true);
    const full = await lazy.load(dark);
    expect(full?.episodes.map((e) => [e.season, e.num, e.url])).toEqual([
      [1, 1, 'http://h/series/u/p/7.mp4'],
      [2, 1, 'http://h/series/u/p/8.mp4'],
    ]);
  });
});

describe('playlist store backup servers', () => {
  const key = `xt_backup_${keyOf(URL_A)}`;
  const LIVE = 'http://h/live/u/p/1.ts';

  it('are saved with the main server, and failover applies while the playlist is added', async () => {
    const { store, prefs } = make([]);
    await store.setBackups(URL_A, ['b1.tld', '', 'http://H', 'b2.tld/']);
    expect(JSON.parse(prefs().getString(key)!)).toEqual([
      'http://h',
      'http://b1.tld',
      'http://b2.tld',
    ]);
    expect(store.backups(URL_A)).toEqual(['http://b1.tld', 'http://b2.tld']);
    expect(candidates(LIVE)).toEqual([
      LIVE,
      'http://b1.tld/live/u/p/1.ts',
      'http://b2.tld/live/u/p/1.ts',
    ]);
    // A cancelled or failed add drops its group
    await store.clearPending();
    expect(candidates(LIVE)).toEqual([LIVE]);
    await store.setBackups(URL_A, ['', ' ']);
    expect(prefs().getString(key)).toBeNull();
    expect(store.backups(URL_A)).toEqual([]);
  });

  it('a saved playlist gets its group at start; remove drops it', async () => {
    const first = make([{ body: LIST }]);
    await first.store.setBackups(URL_A, ['b1.tld']);
    await first.store.load(URL_A, { save: true });
    const again = make([], { env: first.env });
    await again.store.activate(0);
    expect(candidates(LIVE)).toEqual([LIVE, 'http://b1.tld/live/u/p/1.ts']);
    await again.store.remove(0);
    expect(again.prefs().getString(key)).toBeNull();
    expect(candidates(LIVE)).toEqual([LIVE]);
  });

  it('downServers lists the servers that were not reachable last time', async () => {
    const { store } = make([]);
    await store.setBackups(URL_A, ['b1.tld', 'b2.tld']);
    markFailed('http://b2.tld/live/u/p/1.ts');
    markWorking('http://h/x');
    expect(store.downServers(URL_A)).toEqual(['http://b2.tld']);
  });

  it('an M3U playlist has no backup servers', async () => {
    const { store, prefs } = make([]);
    await store.setBackups(URL_M, ['b1.tld']);
    expect(prefs().getString(`xt_backup_${keyOf(URL_M)}`)).toBeNull();
    expect(candidates('http://h/list.m3u')).toEqual(['http://h/list.m3u']);
  });
});

describe('playlist store "Also show" and content modes', () => {
  const URL_N = 'http://k/list.m3u';
  const ep = (host: string, n: string) =>
    `#EXTINF:-1 group-title="Serien",Lost S01E0${n}\nhttp://${host}/series/lost${n}.mkv\n`;
  const L1 =
    '#EXTM3U\n#EXTINF:-1 group-title="DE",Das Erste\nhttp://a.tv/1.ts\n' +
    '#EXTINF:-1 group-title="Filme",Matrix (1999)\nhttp://a.tv/movie/3.mkv\n' +
    ep('a.tv', '1') +
    ep('a.tv', '2');
  const L2 =
    '#EXTM3U\n#EXTINF:-1 group-title="DE",Das Erste\nhttp://b.tv/1.ts\n' +
    '#EXTINF:-1 group-title="Filme",Matrix (1999)\nhttp://b.tv/movie/3.mkv\n' +
    '#EXTINF:-1 group-title="Filme",Dune (2021)\nhttp://b.tv/movie/4.mkv\n' +
    ep('b.tv', '2') +
    ep('b.tv', '3');
  const of = (items: readonly Item[], kind: Kind) => items.filter((i) => i.kind === kind);

  /** M3U then URL_N added; URL_N is active, URL_M shown as well. */
  async function two(o: Partial<PlaylistStoreDeps> & { env?: Env } = {}, more: Reply[] = []) {
    const r = make([{ body: L1 }, { body: L2 }, ...more], { parser: createM3uParser, ...o });
    await r.store.load(URL_M, { save: true });
    await r.store.load(URL_N, { save: true });
    await r.store.setShown(0, true);
    return r;
  }

  it('two playlists combined show each title once, an episode of both as variants', async () => {
    const { store, net, prefs } = await two();
    expect(await store.applyMulti()).toBe(true);
    expect(net.calls).toHaveLength(2); // the shown playlist came from its cache
    expect(store.sourceNames).toEqual(['k', 'h']);
    expect(store.shownIndex(0)).toBe(1);
    expect(prefs().getString('multi')).toBe(String(keyOf(URL_M)));
    const all = store.merged.visible();
    expect(of(all, 'LIVE').map((i) => [i.url, i.src])).toEqual([
      ['http://b.tv/1.ts', 0],
      ['http://a.tv/1.ts', 1],
    ]);
    // Matrix of the second playlist is hidden in "All", but is its copy in the source filter
    expect(of(all, 'MOVIE').map((i) => i.url)).toEqual([
      'http://b.tv/movie/3.mkv',
      'http://b.tv/movie/4.mkv',
    ]);
    const matrix = of(all, 'MOVIE')[0]!;
    expect(store.twin(matrix, 1)?.url).toBe('http://a.tv/movie/3.mkv');
    expect(titles(of(store.bySource(1), 'MOVIE'))).toEqual(['Matrix']);
    const series = of(all, 'SERIES');
    expect(series).toHaveLength(1);
    expect(store.inSource(series[0]!, 1)).toBe(true);
    expect(
      series[0]!.episodes.map((e) => [e.num, e.url, e.variants.map((v) => `${v.label}:${v.url}`)]),
    ).toEqual([
      [1, 'http://a.tv/series/lost1.mkv', []],
      [
        2,
        'http://b.tv/series/lost2.mkv',
        [':http://b.tv/series/lost2.mkv', 'h:http://a.tv/series/lost2.mkv'],
      ],
      [3, 'http://b.tv/series/lost3.mkv', []],
    ]);
    expect(store.epgUrls).toEqual([]);
  });

  it('the selection survives a restart; both playlists come from the cache', async () => {
    const first = await two();
    await first.store.applyMulti();
    const second = make([], { parser: createM3uParser, env: first.env });
    await second.store.init();
    expect(await second.store.load(URL_N, { skipNetworkWhenCached: true })).toBe(true);
    expect(second.net.calls).toEqual([]);
    expect(second.store.merged.items).toHaveLength(first.store.merged.items.length);
    await second.store.setShown(0, false);
    await second.store.applyMulti();
    expect(second.store.sourceNames).toEqual(['k']);
    expect(second.store.merged.shadow.size).toBe(0);
  });

  it('switchTo makes another playlist the main list from its cache, without network', async () => {
    const { store, net } = await two();
    const seen: boolean[] = [];
    store.subscribe(() => seen.push(store.state.loading));
    await store.switchTo(0);
    expect(store.active).toBe(0);
    expect(store.loaded?.url).toBe(URL_M);
    expect(store.sourceNames[0]).toBe('h');
    expect(net.calls).toHaveLength(2);
    // The loading state comes before the list is emptied (no "No channels yet" frame)
    expect(seen[0]).toBe(true);
    expect(store.state.loading).toBe(false);
  });

  it('switchTo right after another load starts leaves the active list alone', async () => {
    const { store } = await two({}, [{ hang: true }]);
    const running = store.load(URL_N);
    await store.switchTo(0);
    expect(store.active).toBe(1);
    expect(store.loaded?.url).toBe(URL_N);
    store.cancel();
    await running;
  });

  it('rename tells the subscribers', async () => {
    const { store } = await two();
    let calls = 0;
    store.subscribe(() => calls++);
    await store.rename(0, 'Home');
    expect(store.lists[0]!.name).toBe('Home');
    expect(calls).toBeGreaterThan(0);
  });

  it('a refresh renews the shown playlists from the server too', async () => {
    const { store, net } = await two({}, [
      { body: L2 },
      { body: L1.replace('Matrix (1999)', 'Heat (1995)') },
      { body: L2 },
    ]);
    await store.applyMulti();
    expect(await store.load(URL_N)).toBe(true);
    expect(net.calls.map((c) => c.url)).toEqual([URL_M, URL_N, URL_N, URL_M]);
    expect(titles(of(store.merged.visible(), 'MOVIE'))).toEqual(['Matrix', 'Dune', 'Heat']);
    // Its server gone: the stored copy of the shown playlist stays, without a notice
    expect(await store.load(URL_N)).toBe(true);
    expect(store.extraError).toBeNull();
    expect(titles(of(store.merged.visible(), 'MOVIE'))).toEqual(['Matrix', 'Dune', 'Heat']);
  });

  it('content mode: applied at once from memory, and when parsing again', async () => {
    const { store, env } = await two();
    await store.applyMulti();
    store.setMode(URL_M, 1); // Live TV only
    expect(store.mode(URL_M)).toBe(1);
    expect(openPrefs(env.prefs, 'ipvio_plmode', 0).getInt(`m_${javaHashCode(URL_M)}`, 0)).toBe(1);
    store.applyMode();
    expect(store.bySource(1).map((i) => i.kind)).toEqual(['LIVE']);
    expect(store.merged.shadow.size).toBe(0);
    expect(await store.reapplyLanguages()).toBe(true);
    expect((await store.readHeader(URL_M))?.hidden).toEqual(new Set(['~vod']));
    expect(store.bySource(1).map((i) => i.kind)).toEqual(['LIVE']);
    // Movies & series only, for the active playlist
    store.setMode(URL_N, 2);
    await store.reapplyLanguages();
    expect(of(store.bySource(0), 'LIVE')).toEqual([]);
  });

  it('remove drops the playlist from "Also show" and from the shown list', async () => {
    const { store, prefs } = await two();
    await store.applyMulti();
    await store.activate(1);
    await store.remove(0);
    expect(store.sourceNames).toEqual(['k']);
    expect(prefs().getString('multi')).toBe('');
  });

  it('a further playlist that does not fit next to the active one is not loaded', async () => {
    let heap = { used: 0, limit: 1e12 };
    const { store } = await two({ heap: () => heap });
    // The heap reading is frozen (webOS 25): the active list's bytes count against the budget
    heap = { used: 0, limit: 10 };
    await store.applyMulti();
    expect(store.extraError).toBe('Zu wenig Speicher für eine weitere Playlist auf diesem Gerät.');
    expect(store.sourceNames).toEqual(['k']);
    heap = { used: 7e11, limit: 1e12 }; // Android `heapTight(0.6)`
    await store.applyMulti();
    expect(store.extraError).toBe('Zu wenig Speicher für eine weitere Playlist auf diesem Gerät.');
  });

  it('a further playlist that fails names itself and the active one stays', async () => {
    const { store, env } = await two();
    await env.large.delete(`pl_${keyOf(URL_M)}.bin`);
    await env.large.delete(`pl_${keyOf(URL_M)}.m3u.gz`);
    await store.applyMulti(); // nothing stored and the network has no more answers
    expect(store.extraError).toMatch(/^h: /);
    expect(store.sourceNames).toEqual(['k']);
    expect(store.merged.items.length).toBeGreaterThan(0);
  });
});
