import { beforeEach, describe, expect, it, vi } from 'vitest';
import { httpStream, type HttpHead, type HttpRequest, type HttpSink } from '../platform/http';
import { memoryStore, type KeyValueStore } from '../platform/storage';
import { openPrefs } from './prefs';
import {
  agreePending,
  dismissPending,
  initTls,
  onPendingAsk,
  playUrl,
  providerStream,
} from './tls-fallback';

// Android `TlsFallback.kt` (1.4.8 `f4a0360`) over a fake HTTP layer. The mismatch text is
// what the JS service passes on from Node (checked on Node 24; Node 0.12 says "doesn't").

vi.mock('../platform/http', () => ({ httpStream: vi.fn() }));

const MISMATCH = new Error(
  "Hostname/IP does not match certificate's altnames: Host: p.example. is not cert's CN: other.example",
);
const head = (url: string): HttpHead => ({ status: 200, headers: {}, url, via: 'service' });

/** Each request answers by its address: an Error fails it, else it succeeds with a head. */
function answer(by: (url: string) => Error | null) {
  const mock = vi.mocked(httpStream);
  mock.mockImplementation((req: HttpRequest, sink: HttpSink) => {
    const e = by(req.url);
    if (e) return { done: Promise.reject(e), cancel: () => {} };
    sink.onHead?.(head(req.url));
    return { done: Promise.resolve(head(req.url)), cancel: () => {} };
  });
  return () => mock.mock.calls.map((c) => c[0].url);
}

const failHttps = (url: string) => (url.startsWith('https:') ? MISMATCH : null);
const sink = { onChunk: () => {} };
let store: KeyValueStore;
let asked: (string | null)[];

beforeEach(() => {
  vi.mocked(httpStream).mockReset();
  store = memoryStore();
  initTls(store);
  asked = [];
  onPendingAsk((h) => asked.push(h));
});

describe('TLS fallback', () => {
  it('asks once on a mismatch and sends nothing over http before the user agrees', async () => {
    const urls = answer(failHttps);
    await expect(providerStream({ url: 'https://P.example/get.php' }, sink).done).rejects.toBe(
      MISMATCH,
    );
    expect(asked).toEqual(['p.example']);
    expect(urls()).toEqual(['https://P.example/get.php']);
  });

  it('after "Connect without encryption" the host is stored in ipvio_tls and goes straight to http', async () => {
    const urls = answer(failHttps);
    await providerStream({ url: 'https://p.example/a' }, sink).done.catch(() => {});
    agreePending();
    expect(asked).toEqual(['p.example', null]);
    expect(openPrefs(store, 'ipvio_tls', 0).getStringSet('agreed')).toEqual(new Set(['p.example']));

    initTls(store); // a new start reads the stored choice
    const h = await providerStream({ url: 'https://p.example:443/b?x=1' }, sink).done;
    expect(h.url).toBe('http://p.example/b?x=1');
    expect(urls()).toEqual(['https://p.example/a', 'http://p.example/b?x=1']);
    expect(playUrl('https://p.example/live/1.ts')).toBe('http://p.example/live/1.ts');
    expect(playUrl('https://other.example/live/1.ts')).toBe('https://other.example/live/1.ts');
  });

  it('reads hosts stored in the Android format', async () => {
    openPrefs(store, 'ipvio_tls', 0).edit().putStringSet('agreed', ['p.example']).apply();
    initTls(store);
    const urls = answer(failHttps);
    await providerStream({ url: 'https://p.example/x' }, sink).done;
    expect(urls()).toEqual(['http://p.example/x']);
  });

  it('cancel asks again next time and stores nothing', async () => {
    answer(failHttps);
    await providerStream({ url: 'https://p.example/a' }, sink).done.catch(() => {});
    dismissPending();
    await providerStream({ url: 'https://p.example/a' }, sink).done.catch(() => {});
    expect(asked).toEqual(['p.example', null, 'p.example']);
    expect(openPrefs(store, 'ipvio_tls', 0).contains('agreed')).toBe(false);
  });

  it('other errors and plain http are never asked about', async () => {
    const offline = new Error('getaddrinfo ENOTFOUND p.example');
    answer(() => offline);
    await expect(providerStream({ url: 'https://p.example/' }, sink).done).rejects.toBe(offline);
    answer(() => MISMATCH);
    await expect(providerStream({ url: 'http://p.example/' }, sink).done).rejects.toBe(MISMATCH);
    expect(asked).toEqual([]);
  });

  it('a dialog mounted later still sees the host waiting for an answer', async () => {
    onPendingAsk(null);
    answer(failHttps);
    await providerStream({ url: 'https://p.example/' }, sink).done.catch(() => {});
    onPendingAsk((h) => asked.push(h));
    expect(asked).toEqual(['p.example']);
  });

  it('recognises the Node 0.12 wording', async () => {
    answer(
      () => new Error('Hostname/IP doesn\'t match certificate\'s altnames: "Host: p.example"'),
    );
    await providerStream({ url: 'https://p.example/' }, sink).done.catch(() => {});
    expect(asked).toEqual(['p.example']);
  });

  it('an error after the head is not retried (the body was already delivered)', async () => {
    vi.mocked(httpStream).mockImplementation((req, s) => {
      s.onHead?.(head(req.url));
      return { done: Promise.reject(MISMATCH), cancel: () => {} };
    });
    await expect(providerStream({ url: 'https://p.example/' }, sink).done).rejects.toBe(MISMATCH);
    expect(asked).toEqual([]);
  });
});
