import { afterEach, describe, expect, it, vi } from 'vitest';
import { httpStream, httpText } from './http';

// The HTTP layer with a fake `fetch` and a fake Luna bridge standing in for the JS
// service (whose own behaviour is tested in scripts/service-http.test.ts).

const enc = new TextEncoder();
const b64 = (s: string) => btoa(s); // ASCII test bodies

/** A fetch answering [body] (strings are sent as separate chunks). */
function fakeFetch(chunks: string[], init: ResponseInit = {}) {
  const fn = vi.fn((...args: [string, RequestInit?]) => {
    void args;
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (const s of chunks) c.enqueue(enc.encode(s));
        c.close();
      },
    });
    return Promise.resolve(new Response(stream, init));
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

interface Call {
  uri: string;
  params: Record<string, unknown>;
  cancelled: boolean;
  answer(o: object): void;
}

/** A Luna bridge whose `http` subscription answers with [script] (acks are answered at once). */
function fakeService(script: object[] | null) {
  const calls: Call[] = [];
  class FakeBridge {
    onservicecallback: ((msg: string) => void) | null = null;
    private rec!: Call;
    call(uri: string, params: string) {
      this.rec = {
        uri,
        params: JSON.parse(params) as Record<string, unknown>,
        cancelled: false,
        answer: (o) => this.onservicecallback?.(JSON.stringify(o)),
      };
      calls.push(this.rec);
      const answers = uri.endsWith('/httpAck') ? [{ returnValue: true }] : script;
      if (answers) setTimeout(() => answers.forEach((a) => this.rec.answer(a)));
    }
    cancel() {
      this.rec.cancelled = true;
    }
  }
  vi.stubGlobal('PalmServiceBridge', FakeBridge);
  return calls;
}

const serviceOk = (body: string, headers: Record<string, string> = {}) => [
  { returnValue: true, id: 7, status: 200, headers, url: 'http://h/final' },
  { returnValue: true, data: b64(body) },
  { returnValue: true, end: true },
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('routing', () => {
  it('uses fetch when no header needs the service', async () => {
    const fetch = fakeFetch(['#EXT', 'M3U'], { headers: { 'Content-Type': 'text/plain' } });
    const calls = fakeService(serviceOk('no'));
    const res = await httpText({ url: 'http://h/a', headers: { Accept: '*/*' } });
    expect(res).toMatchObject({ status: 200, text: '#EXTM3U', via: 'browser' });
    expect(res.headers['content-type']).toBe('text/plain');
    expect(fetch.mock.calls[0]?.[1]?.headers).toEqual({ Accept: '*/*' });
    expect(calls).toEqual([]);
  });

  it('sends a request with User-Agent, Referer or Cookie to the service', async () => {
    for (const name of ['User-Agent', 'referer', 'Cookie']) {
      const fetch = fakeFetch(['no']);
      const calls = fakeService(serviceOk('#EXTM3U'));
      const res = await httpText({
        url: 'http://h/a',
        headers: { [name]: 'x' },
        timeoutMs: 120_000,
      });
      expect(res).toMatchObject({
        status: 200,
        text: '#EXTM3U',
        via: 'service',
        url: 'http://h/final',
      });
      expect(fetch).not.toHaveBeenCalled();
      expect(calls[0]?.uri).toBe('luna://com.ipvio.stream.webos.service/http');
      expect(calls[0]?.params).toEqual({
        url: 'http://h/a',
        headers: { [name]: 'x' },
        timeoutMs: 120_000,
        subscribe: true,
      });
      expect(calls[0]?.cancelled).toBe(true); // ended, so the service can exit
      vi.unstubAllGlobals();
    }
  });

  it('retries through the service when fetch fails (CORS looks like a network error)', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    fakeService(serviceOk('ok'));
    await expect(httpText({ url: 'http://h/a' })).resolves.toMatchObject({
      text: 'ok',
      via: 'service',
    });
  });

  it('off the TV, a failed fetch keeps its own error', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(httpText({ url: 'http://h/a' })).rejects.toThrow('Failed to fetch');
  });
});

describe('streaming', () => {
  it('reports progress against Content-Length, chunk by chunk', async () => {
    fakeFetch(['abc', 'de'], { headers: { 'Content-Length': '5' } });
    const progress: [number, number][] = [];
    const chunks: string[] = [];
    await httpStream(
      { url: 'http://h/a' },
      {
        onChunk: (b) => chunks.push(new TextDecoder().decode(b)),
        onProgress: (r, t) => progress.push([r, t]),
      },
    ).done;
    expect(chunks).toEqual(['abc', 'de']);
    expect(progress).toEqual([
      [3, 5],
      [5, 5],
    ]);
  });

  it('has no total for a gzip body (Content-Length counts the packed bytes)', async () => {
    fakeService(serviceOk('abc', { 'content-length': '20', 'content-encoding': 'gzip' }));
    const progress: [number, number][] = [];
    await httpStream(
      { url: 'http://h/a', headers: { 'User-Agent': 'x' } },
      { onChunk: () => {}, onProgress: (r, t) => progress.push([r, t]) },
    ).done;
    expect(progress).toEqual([[3, -1]]);
  });

  it('acknowledges every service chunk with the request id', async () => {
    const calls = fakeService([
      { returnValue: true, id: 7, status: 200, headers: {}, url: 'u' },
      { returnValue: true, data: b64('a') },
      { returnValue: true, data: b64('b') },
      { returnValue: true, end: true },
    ]);
    await httpText({ url: 'http://h/a', headers: { Cookie: 'c' } });
    const acks = calls.filter((c) => c.uri.endsWith('/httpAck'));
    expect(acks.map((c) => c.params)).toEqual([{ id: 7 }, { id: 7 }]);
  });

  it('a service error rejects with its text', async () => {
    fakeService([{ returnValue: false, errorText: 'getaddrinfo ENOTFOUND h' }]);
    await expect(httpText({ url: 'http://h/a', headers: { Referer: 'r' } })).rejects.toThrow(
      'getaddrinfo ENOTFOUND h',
    );
  });

  it('decodes text in the charset of the Content-Type', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(new Uint8Array([0x47, 0x72, 0xfc, 0xdf, 0x65]), {
          headers: { 'Content-Type': 'text/plain; charset=ISO-8859-1' },
        }),
      ),
    );
    await expect(httpText({ url: 'http://h/a' })).resolves.toMatchObject({ text: 'Grüße' });
  });

  it('an onHead that throws cancels with its error', async () => {
    fakeFetch(['x'], { status: 404 });
    const onChunk = vi.fn();
    const t = httpStream(
      { url: 'http://h/a' },
      {
        onHead: (h) => {
          if (h.status !== 200) throw new Error(`HTTP ${h.status}`);
        },
        onChunk,
      },
    );
    await expect(t.done).rejects.toThrow('HTTP 404');
    expect(onChunk).not.toHaveBeenCalled();
  });
});

describe('cancel and timeout', () => {
  it('cancel stops a browser download and rejects with AbortError', async () => {
    let cancelled = false;
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(
          new ReadableStream({
            pull: (c) => c.enqueue(new Uint8Array(1024)),
            cancel: () => void (cancelled = true),
          }),
        ),
      ),
    );
    const t = httpStream({ url: 'http://h/a' }, { onChunk: () => t.cancel() });
    await expect(t.done).rejects.toMatchObject({ name: 'AbortError' });
    expect(cancelled).toBe(true);
  });

  it('cancel ends the service subscription', async () => {
    const calls = fakeService(null);
    const t = httpStream({ url: 'http://h/a', headers: { Cookie: 'c' } }, { onChunk: () => {} });
    t.cancel();
    await expect(t.done).rejects.toMatchObject({ name: 'AbortError' });
    expect(calls[0]?.cancelled).toBe(true);
  });

  it('fails when nothing arrives for timeoutMs', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    const t = httpStream({ url: 'http://h/a', timeoutMs: 1000 }, { onChunk: () => {} });
    vi.advanceTimersByTime(999);
    vi.advanceTimersByTime(1);
    await expect(t.done).rejects.toThrow('Timed out');
  });

  it('every chunk restarts the timeout', async () => {
    vi.useFakeTimers();
    const calls = fakeService(null);
    const t = httpStream(
      { url: 'http://h/a', headers: { Cookie: 'c' }, timeoutMs: 1000 },
      { onChunk: () => {} },
    );
    const sub = calls[0]!;
    vi.advanceTimersByTime(900);
    sub.answer({ returnValue: true, id: 1, status: 200, headers: {}, url: 'u' });
    vi.advanceTimersByTime(900);
    sub.answer({ returnValue: true, data: b64('a') });
    vi.advanceTimersByTime(900);
    sub.answer({ returnValue: true, end: true });
    await expect(t.done).resolves.toMatchObject({ status: 200 });
  });
});

describe('sink errors', () => {
  it('without AbortController (Chromium 53), an onHead error still cancels the body', async () => {
    vi.stubGlobal('AbortController', undefined);
    let cancelled = false;
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(
          new ReadableStream({
            pull: (c) => c.enqueue(new Uint8Array(1)),
            cancel: () => void (cancelled = true),
          }),
          { status: 500 },
        ),
      ),
    );
    const t = httpStream(
      { url: 'http://h/a' },
      {
        onHead: () => {
          throw new Error('HTTP 500');
        },
        onChunk: () => {},
      },
    );
    await expect(t.done).rejects.toThrow('HTTP 500');
    await new Promise((r) => setTimeout(r));
    expect(cancelled).toBe(true);
  });

  it('an onChunk error on the service path rejects with that error and sends no ack', async () => {
    const calls = fakeService(serviceOk('abc'));
    const t = httpStream(
      { url: 'http://h/a', headers: { Cookie: 'c' } },
      {
        onChunk: () => {
          throw new Error('parse failed');
        },
      },
    );
    await expect(t.done).rejects.toThrow('parse failed');
    expect(calls.filter((c) => c.uri.endsWith('/httpAck'))).toEqual([]);
    expect(calls[0]?.cancelled).toBe(true);
  });
});
