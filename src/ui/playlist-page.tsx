import { useEffect, useState } from 'preact/hooks';
import appinfo from '../../public/appinfo.json';
import { createM3uParser } from '../data/m3u-parser';
import { health, onHealth, withFailover } from '../data/host-failover';
import { createLazySeries } from '../data/lazy-series';
import { createPlaylistStore, keyOf, type Loaded } from '../data/playlist-store';
import { secrets } from '../data/secrets';
import { providerStream } from '../data/tls-fallback';
import { LinePump } from '../logic/line-pump';
import { PlaylistLogic } from '../logic/playlist-logic';
import { PlaylistModeLogic } from '../logic/playlist-mode-logic';
import { XtreamLogic } from '../logic/xtream-logic';
import { item, type Item, type Kind } from '../logic/models';
import { indexedDbLargeStore } from '../platform/indexed-db';
import { KEY, digitOf } from '../platform/keys';
import { heap } from '../platform/memory';
import { localStorageStore } from '../platform/storage';

/**
 * Dev-only check of the playlist store (T-019 acceptance) and the M3U parser (T-020) at
 * `index.html#playlist`, with a synthetic list of 100,000 entries. Red: build and store the
 * cache; Green: read it (also after an app restart); 1: toggle hiding Turkish while reading;
 * Yellow: 100,000 entries as M3U text through the line pump, the parser and gzip; Blue: download
 * and parse the list at `localStorage['dev_m3u_url']` (set it through `ares-inspect`) with the
 * store; 2: save the backup servers at `localStorage['dev_backups']` (comma-separated) for that
 * address (T-022; the servers' state and "Backup server used" show below); 3: "Also show" (T-023):
 * add `dev_m3u_url2` and `dev_m3u_url` as saved playlists (the first is active) and show the
 * second as well; 4: next content mode of the second; 5: open the first lazy series of the shown
 * list; 0: delete both caches.
 * English developer text, not UI strings (CLAUDE.md section 4).
 */

const URL = 'http://dev.invalid/get.php?username=synthetic&password=100k';
const N = 100_000;
const LANGS = ['de', 'en', 'tr', 'ar', '?'];

const mb = (n: number) => (n / 1048576).toFixed(1);
const heapText = () => {
  const h = heap();
  return h ? `${mb(h.used)} of ${mb(h.limit)} MB heap` : 'heap n/a';
};

/** A mix like a large provider: 40 % live, 45 % movies, 15 % series with 8 episodes. */
function synthetic(): Item[] {
  const out: Item[] = [];
  for (let k = 0; k < N; k++) {
    const kind: Kind = k % 20 < 8 ? 'LIVE' : k % 20 < 17 ? 'MOVIE' : 'SERIES';
    const lang = LANGS[k % LANGS.length]!;
    const group = `${lang.toUpperCase()} | ${kind === 'LIVE' ? 'News' : 'Action'} ${k % 40}`;
    const base = `http://provider.example:8080/${kind.toLowerCase()}/user/pass/`;
    out.push(
      item({
        id: String(k),
        kind,
        lang,
        group,
        title: `${kind === 'LIVE' ? 'Channel' : 'Title'} ${k}`,
        url: kind === 'SERIES' ? '' : `${base}${k}.${kind === 'LIVE' ? 'ts' : 'mkv'}`,
        logo: `http://img.example/${k}.png`,
        year: kind === 'MOVIE' ? 1980 + (k % 45) : null,
        tvgId: kind === 'LIVE' ? `ch${k}` : null,
        episodes:
          kind === 'SERIES'
            ? Array.from({ length: 8 }, (_, e) => ({
                season: 1,
                num: e + 1,
                title: `Episode ${e + 1}`,
                url: `${base}${k}${e}.mkv`,
                variants: [],
                quality: null,
              }))
            : [],
      }),
    );
  }
  return out;
}

function m3uText(items: readonly Item[]): string {
  return (
    '#EXTM3U\n' +
    items
      .map(
        (i) =>
          `#EXTINF:-1 tvg-id="${i.tvgId ?? ''}" tvg-logo="${i.logo ?? ''}" group-title="${i.group}",${i.title}\n${i.url || i.episodes[0]?.url}\n`,
      )
      .join('')
  );
}

export function PlaylistPage() {
  const [log, setLog] = useState<string[]>([]);
  const [progress, setProgress] = useState('');
  const [servers, setServers] = useState('');

  useEffect(() => {
    const logLine = (s: string) =>
      setLog((l) => [`${new Date().toLocaleTimeString()} ${s}`, ...l].slice(0, 16));
    const store = createPlaylistStore({
      prefs: localStorageStore(),
      large: indexedDbLargeStore(),
      secrets,
      parser: createM3uParser,
      stream: withFailover(providerStream, logLine),
      appVersion: appinfo.version,
      profile: 0,
      report: logLine,
    });
    // Reachable / not reachable since … per server of dev_m3u_url (Android `HostHealthLine`)
    const showServers = () => {
      const u = localStorage.getItem('dev_m3u_url');
      const base = u ? XtreamLogic.fromUrl(u)?.base : undefined;
      if (!u || !base) return setServers('');
      setServers(
        [base, ...store.backups(u)]
          .map((b) => {
            const h = health(b);
            const at = h ? new Date(h.at).toLocaleString() : '';
            return `${b}: ${!h ? 'never used' : h.ok ? 'reachable' : `not reachable since ${at}`}`;
          })
          .join(' · '),
      );
    };
    const offHealth = onHealth(showServers);
    // The saved server state loads with the store.
    void store.init().then(showServers);
    // The loading progress (T-021: it keeps growing while an Xtream list is built from the API)
    const unsubscribe = store.subscribe(() => {
      const s = store.state;
      setProgress(s.loading ? `${s.phase} ${mb(s.bytesRead)} MB` : '');
    });
    const lazy = createLazySeries({ episodeList: store.episodeList });
    const norm = (u: string) => PlaylistLogic.normalizeUrl(u) ?? u;
    const summary = () => {
      const m = store.merged;
      const kinds = store.sourceNames.map((n, k) => {
        const c = { LIVE: 0, MOVIE: 0, SERIES: 0 };
        for (const i of store.bySource(k)) c[i.kind]++;
        return `${n}: ${c.LIVE} live, ${c.MOVIE} movies, ${c.SERIES} series`;
      });
      const both = m.visible().find((i) => m.seriesSrc.has(i.id));
      const variants = both ? both.episodes.filter((e) => e.variants.length > 1).length : 0;
      return (
        `${m.items.length} titles, ${m.visible().length} in All, ${m.shadow.size} duplicate movies hidden, ` +
        `${m.seriesSrc.size} series from both (${both ? `"${both.title}": ${variants} of ${both.episodes.length} episodes with 2+ sources` : 'none'}); ` +
        kinds.join('; ') +
        (store.extraError ? `; notice: ${store.extraError}` : '')
      );
    };
    let hideTr = false;
    // The last list read stays in memory, so its size shows in a heap snapshot (DevTools `Runtime.getHeapUsage`).
    let kept: unknown = null;
    let busy = false;
    const run = (what: string, f: () => Promise<string>) => {
      if (busy) return;
      busy = true;
      logLine(`${what} … (${heapText()})`);
      // Let the line paint before the work blocks the page.
      setTimeout(() => {
        f()
          .then(
            (r) => logLine(`${what}: ${r} (${heapText()})`),
            (e: unknown) => logLine(`${what}: error ${String(e)}`),
          )
          .finally(() => (busy = false));
      }, 50);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.keyCode === KEY.Red)
        run('Build and store', async () => {
          const t0 = performance.now();
          const items = synthetic();
          const t1 = performance.now();
          const counts = new Map<string, number>();
          for (const i of items) counts.set(i.lang, (counts.get(i.lang) ?? 0) + 1);
          const l: Loaded = {
            url: URL,
            items,
            epg: [],
            order: new Map(),
            counts,
            bytes: new Map(),
            hidden: new Set(),
          };
          await store.writeCache(URL, l);
          const t2 = performance.now();
          const chunks = (await indexedDbLargeStore().keys()).filter((k) =>
            k.startsWith(`pl_${keyOf(URL)}.bin/`),
          ).length;
          return `${N} items built in ${Math.round(t1 - t0)} ms, stored in ${Math.round(t2 - t1)} ms, ${chunks} chunks of 1 MiB`;
        });
      else if (e.keyCode === KEY.Green)
        run(`Read cache${hideTr ? ' without tr' : ''}`, async () => {
          const t0 = performance.now();
          kept = null;
          const c = await store.readCache(URL, new Set(hideTr ? ['tr'] : []));
          kept = c;
          const t1 = performance.now();
          if (!c) return 'no cache';
          return `${c.items.length} items (${[...c.counts].map(([k, v]) => `${k} ${v}`).join(', ')}) read in ${Math.round(t1 - t0)} ms`;
        });
      else if (digitOf(e.keyCode) === 1) {
        hideTr = !hideTr;
        logLine(`Hide tr while reading: ${hideTr}`);
      } else if (e.keyCode === KEY.Yellow)
        run('Line pump, parser and gzip', async () => {
          const bytes = new TextEncoder().encode(m3uText(synthetic()));
          kept = null;
          const t0 = performance.now();
          let lines = 0;
          const parser = createM3uParser(new Set(), () => {});
          const pump = new LinePump((l) => {
            lines++;
            parser.line(l);
          });
          const gz =
            typeof CompressionStream !== 'undefined' ? new CompressionStream('gzip') : null;
          const w = gz?.writable.getWriter();
          let gzBytes = 0;
          const reading = gz
            ? (async () => {
                const r = gz.readable.getReader();
                for (;;) {
                  const { done, value } = await r.read();
                  if (done) return;
                  gzBytes += value.length;
                }
              })()
            : Promise.resolve();
          for (let i = 0; i < bytes.length; i += 65536) {
            const c = bytes.subarray(i, i + 65536);
            pump.push(c);
            void w?.write(c);
          }
          pump.end();
          const parsed = parser.end();
          kept = parsed;
          await w?.close();
          await reading;
          const t1 = performance.now();
          return `${mb(bytes.length)} MB, ${lines} lines, ${parsed.items.length} items in ${Math.round(t1 - t0)} ms, gzip ${gz ? `${mb(gzBytes)} MB` : 'not available'}`;
        });
      else if (e.keyCode === KEY.Blue)
        run('Download and parse', async () => {
          const url = localStorage.getItem('dev_m3u_url');
          if (!url) return "no localStorage['dev_m3u_url']";
          kept = null;
          const t0 = performance.now();
          const ok = await store.load(url);
          const t1 = performance.now();
          kept = store.loaded;
          const n = store.loaded?.items.length ?? 0;
          return ok
            ? `${n} items in ${Math.round(t1 - t0)} ms`
            : `failed: ${store.state.error ?? store.state.refreshError}`;
        });
      else if (digitOf(e.keyCode) === 2)
        run('Backup servers', async () => {
          const url = localStorage.getItem('dev_m3u_url');
          if (!url) return "no localStorage['dev_m3u_url']";
          await store.setBackups(url, (localStorage.getItem('dev_backups') ?? '').split(','));
          showServers();
          return `saved: ${store.backups(url).join(', ') || 'none'}`;
        });
      else if (digitOf(e.keyCode) === 3)
        run('Also show', async () => {
          const a = localStorage.getItem('dev_m3u_url');
          const b = localStorage.getItem('dev_m3u_url2');
          if (!a || !b) return "needs localStorage['dev_m3u_url'] and ['dev_m3u_url2']";
          kept = null;
          const t0 = performance.now();
          for (const u of [b, a])
            if (!(await store.load(u, { save: true, skipNetworkWhenCached: true })))
              return `${u}: ${store.state.error}`;
          await store.setShown(
            store.lists.findIndex((l) => l.url === norm(b)),
            true,
          );
          await store.applyMulti();
          kept = store.merged;
          return `${Math.round(performance.now() - t0)} ms; ${summary()}`;
        });
      else if (digitOf(e.keyCode) === 4)
        run('Content mode', async () => {
          const b = localStorage.getItem('dev_m3u_url2');
          if (!b) return "no localStorage['dev_m3u_url2']";
          const m = (store.mode(b) + 1) % 3;
          store.setMode(b, m);
          if (!(await store.reapplyLanguages())) store.applyMode();
          return `${PlaylistModeLogic.labels[m]}; ${summary()}`;
        });
      else if (digitOf(e.keyCode) === 5)
        run('Open a lazy series', async () => {
          const s = store.merged.visible().find((i) => lazy.isStub(i));
          if (!s) return 'no lazy series in the shown list';
          const t0 = performance.now();
          const full = await lazy.load(s);
          const ms = Math.round(performance.now() - t0);
          if (!full) return `"${s.title}": no answer from the provider`;
          const seasons = new Set(full.episodes.map((x) => x.season)).size;
          return `"${s.title}": ${seasons} seasons, ${full.episodes.length} episodes in ${ms} ms, kept: ${lazy.loaded(s)}`;
        });
      else if (digitOf(e.keyCode) === 0)
        run('Delete cache', async () => {
          const large = indexedDbLargeStore();
          const dev = localStorage.getItem('dev_m3u_url');
          const keys = (await large.keys()).filter(
            (k) =>
              k.startsWith(`pl_${keyOf(URL)}`) ||
              (dev !== null && k.startsWith(`pl_${keyOf(dev)}`)),
          );
          for (const k of keys) await large.delete(k);
          const released = kept !== null;
          kept = null;
          return `${keys.length} keys deleted${released ? ', the list read last released' : ''}`;
        });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      unsubscribe();
      offHealth();
    };
  }, []);

  return (
    <div style={{ padding: '96px', fontSize: '32px', lineHeight: 1.5 }}>
      <h1 style={{ margin: '0 0 24px' }}>
        Playlist store, M3U parser, backup servers, Also show (T-019 to T-023)
      </h1>
      <div style={{ opacity: 0.7 }}>
        Red: build and store 100k · Green: read cache · 1: hide tr while reading · Yellow: line
        pump, parser and gzip · Blue: download and parse dev_m3u_url · 2: backup servers from
        dev_backups · 3: also show dev_m3u_url2 · 4: its content mode · 5: open a lazy series · 0:
        delete
      </div>
      <div id="servers">{servers}</div>
      <div id="progress">{progress}</div>
      {log.map((l, i) => (
        <div key={i}>{l}</div>
      ))}
    </div>
  );
}
