import { beforeEach, describe, expect, it } from 'vitest';
import type { HttpHead, HttpRequest, HttpSink, HttpTransfer } from '../platform/http';
import { memoryStore, type KeyValueStore } from '../platform/storage';
import {
  candidates,
  health,
  initHostFailover,
  markFailed,
  markWorking,
  setGroups,
  withFailover,
} from './host-failover';
import { openPrefs } from './prefs';

// Android `HostFailover` (1.4.8 `f4a0360`): the interceptor and the server state, over a fake
// HTTP layer.

const MAIN = 'http://main.tld:8080';
const B1 = 'http://b1.tld';
const B2 = 'http://b2.tld';
const head = (url: string, status = 200): HttpHead => ({
  status,
  headers: {},
  url,
  via: 'browser',
});

/** Each request answers by its address: a number is the status, an Error fails before the head. */
function fake(by: (url: string) => number | Error) {
  const calls: string[] = [];
  const inner = (req: HttpRequest, sink: HttpSink): HttpTransfer => {
    calls.push(req.url);
    const a = by(req.url);
    if (a instanceof Error) return { done: Promise.reject(a), cancel: () => {} };
    try {
      sink.onHead?.(head(req.url, a));
      sink.onChunk(new Uint8Array([1]));
    } catch (e) {
      return { done: Promise.reject(e as Error), cancel: () => {} };
    }
    return { done: Promise.resolve(head(req.url, a)), cancel: () => {} };
  };
  return { inner, calls };
}

const down = new Error('connect ECONNREFUSED');
const byHost = (m: Record<string, number | Error>) => (url: string) => m[new URL(url).host] ?? 200;

let store: KeyValueStore;
let reports: string[];
let heads: number[];
let sink: HttpSink;

beforeEach(() => {
  store = memoryStore();
  initHostFailover(store);
  setGroups([[MAIN, B1, B2]]);
  reports = [];
  heads = [];
  sink = { onHead: (h) => heads.push(h.status), onChunk: () => {} };
});

const run = (inner: ReturnType<typeof fake>['inner'], url = `${MAIN}/get.php?u=1`) =>
  withFailover(inner, (m) => reports.push(m))({ url }, sink).done;

describe('host failover', () => {
  it('a working main server is used alone, nothing reported', async () => {
    const f = fake(() => 200);
    await run(f.inner);
    expect(f.calls).toEqual([`${MAIN}/get.php?u=1`]);
    expect(reports).toEqual([]);
    expect(health(MAIN)?.ok).toBe(true);
  });

  it('a refused connection moves on to the next server and remembers it', async () => {
    const f = fake(byHost({ 'main.tld:8080': down }));
    await run(f.inner);
    expect(f.calls).toEqual([`${MAIN}/get.php?u=1`, `${B1}/get.php?u=1`]);
    expect(heads).toEqual([200]);
    expect(reports).toEqual(['Backup server used because the first one did not answer']);
    expect(health(MAIN)?.ok).toBe(false);
    expect(health(B1)?.ok).toBe(true);
    // The next request starts on the server that answered last
    expect(candidates(`${MAIN}/x`)[0]).toBe(`${B1}/x`);
  });

  it('5xx, 401, 403 and 404 move on; other 4xx are returned as they are', async () => {
    for (const status of [500, 503, 401, 403, 404]) {
      initHostFailover(memoryStore());
      const f = fake(byHost({ 'main.tld:8080': status }));
      await run(f.inner);
      expect(f.calls.length).toBe(2);
    }
    initHostFailover(memoryStore());
    const f = fake(byHost({ 'main.tld:8080': 410 }));
    await run(f.inner);
    expect(f.calls).toEqual([`${MAIN}/get.php?u=1`]);
    expect(heads).toEqual([200, 200, 200, 200, 200, 410]);
  });

  it('the last refusal is returned when no server works', async () => {
    const f = fake(byHost({ 'main.tld:8080': 401, 'b1.tld': down, 'b2.tld': down }));
    await expect(run(f.inner)).resolves.toMatchObject({ status: 401 });
    expect(heads).toEqual([401]);
    expect(f.calls.length).toBe(3);
  });

  it('the last server answers as it is when every server refuses', async () => {
    const f = fake(() => 503);
    await expect(run(f.inner)).resolves.toMatchObject({ status: 503, url: `${B2}/get.php?u=1` });
    expect(heads).toEqual([503]);
  });

  it('the last error is thrown when no server answers', async () => {
    const f = fake(() => down);
    await expect(run(f.inner)).rejects.toBe(down);
    expect(f.calls.length).toBe(3);
  });

  it('an error after the head is not retried on another server', async () => {
    const f = fake(() => 200);
    const broken = new Error('disk full');
    sink.onChunk = () => {
      throw broken;
    };
    await expect(run(f.inner)).rejects.toBe(broken);
    expect(f.calls.length).toBe(1);
  });

  it('a cancelled request tries no other server and marks none as down', async () => {
    let cancel = () => {};
    const inner = (req: HttpRequest): HttpTransfer => {
      calls.push(req.url);
      let rej: (e: Error) => void = () => {};
      const done = new Promise<HttpHead>((_, r) => (rej = r));
      cancel = () => rej(new Error('AbortError'));
      return { done, cancel: () => cancel() };
    };
    const calls: string[] = [];
    const t = withFailover(inner, () => {})({ url: `${MAIN}/x` }, sink);
    t.cancel();
    await expect(t.done).rejects.toThrow('AbortError');
    expect(calls).toEqual([`${MAIN}/x`]);
    expect(health(MAIN)).toBeNull();
  });

  it('an address outside every group goes to the inner layer unchanged', async () => {
    const f = fake(() => down);
    await expect(run(f.inner, 'http://other.tld/get.php')).rejects.toBe(down);
    expect(f.calls).toEqual(['http://other.tld/get.php']);
  });

  it('only changes of the state are saved, with the first failure time kept', () => {
    markFailed(`${MAIN}/a`);
    const first = health(MAIN)!.at;
    const saved = () => openPrefs(store, 'ipvio', 0).getString('xt_host_health');
    expect(JSON.parse(saved()!)).toEqual({ 'http://main.tld:8080': [0, first] });
    markFailed(`${MAIN}/b`);
    expect(health(MAIN)!.at).toBe(first);
    markWorking(`${B1}/c`);
    expect(JSON.parse(saved()!)).toMatchObject({ 'http://b1.tld': [1, expect.any(Number)] });
    // Loaded again at the next start
    initHostFailover(store);
    expect(health('http://MAIN.tld:8080/')).toEqual({ ok: false, at: first });
  });
});
