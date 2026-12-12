import { useEffect, useState } from 'preact/hooks';
import { initTls, providerStream } from '../data/tls-fallback';
import { PlaylistUaLogic } from '../logic/playlist-ua-logic';
import { httpStream, httpText, type HttpRequest, type HttpTransfer } from '../platform/http';
import { KEY, digitOf } from '../platform/keys';
import { localStorageStore } from '../platform/storage';
import { TlsConsentDialog } from './tls-consent-dialog';

/**
 * Dev-only check of the HTTP layer (T-017 acceptance) at `index.html#http`. Red: a
 * VLC User-Agent to a header echo; Green: a page without CORS; Yellow: 100 MB through
 * fetch; Blue: 100 MB through the service; OK: cancel; 1: a provider request to a host
 * whose certificate does not match (TLS fallback, T-018); 0: forget the agreed hosts. English developer text, not UI
 * strings (CLAUDE.md section 4). Requests go to public test servers.
 */

const ECHO = 'https://httpbin.org/headers';
const NO_CORS = 'https://example.com/';
const MISMATCH = 'https://wrong.host.badssl.com/';
// 100 MiB; Cloudflare's speed test refuses sizes this large (403).
const BIG = 'http://ipv4.download.thinkbroadband.com/100MB.zip';

const mb = (n: number) => (n / 1048576).toFixed(1);
// Chrome only; rounded unless Chrome runs with --enable-precise-memory-info.
const heapBytes = () =>
  (performance as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
const heap = () => {
  const used = heapBytes();
  return used === undefined ? 'heap n/a' : `${mb(used)} MB heap`;
};

export function HttpPage() {
  const [log, setLog] = useState<string[]>([]);
  const [progress, setProgress] = useState('');

  useEffect(() => {
    let current: HttpTransfer | null = null;
    const logLine = (s: string) =>
      setLog((l) => [`${new Date().toLocaleTimeString()} ${s}`, ...l].slice(0, 14));
    const text = (what: string, req: HttpRequest, show: (t: string) => string) => {
      const t0 = Date.now();
      logLine(`${what} …`);
      httpText(req).then(
        (r) => logLine(`${what}: ${r.status} via ${r.via}, ${Date.now() - t0} ms, ${show(r.text)}`),
        (e: unknown) => logLine(`${what}: error ${String(e)}`),
      );
    };
    const download = (what: string, req: HttpRequest) => {
      current?.cancel();
      const t0 = Date.now();
      let last = 0;
      let peak = 0;
      logLine(`${what} … (${heap()})`);
      const t = httpStream(req, {
        onChunk: () => {},
        onProgress: (read, total) => {
          const now = Date.now();
          if (now - last < 250) return;
          last = now;
          const used = heapBytes();
          if (used && used > peak) peak = used;
          const rate = read / 1048576 / ((now - t0) / 1000);
          setProgress(
            `${what}: ${mb(read)} / ${total < 0 ? '?' : mb(total)} MB, ${rate.toFixed(1)} MB/s, ${heap()}`,
          );
        },
      });
      current = t;
      t.done.then(
        (h) =>
          logLine(
            `${what}: ${h.status} via ${h.via}, ${((Date.now() - t0) / 1000).toFixed(1)} s, peak ${mb(peak)} MB heap`,
          ),
        (e: unknown) => logLine(`${what}: ${String(e)}`),
      );
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.keyCode === KEY.Red)
        text('UA echo', { url: ECHO, headers: { 'User-Agent': PlaylistUaLogic.VLC } }, (t) => {
          const ua = (JSON.parse(t) as { headers: Record<string, string> }).headers['User-Agent'];
          return `server saw User-Agent "${String(ua)}"`;
        });
      else if (e.keyCode === KEY.Green)
        text('No CORS', { url: NO_CORS }, (t) => `${t.length} chars`);
      else if (e.keyCode === KEY.Yellow) download('100 MB fetch', { url: BIG });
      else if (e.keyCode === KEY.Blue)
        download('100 MB service', {
          url: BIG,
          headers: { 'User-Agent': PlaylistUaLogic.VLC },
          timeoutMs: 120_000,
        });
      else if (e.keyCode === KEY.OK) current?.cancel();
      else if (digitOf(e.keyCode) === 1) {
        logLine('TLS mismatch …');
        let via = '';
        providerStream(
          { url: MISMATCH },
          { onHead: (h) => (via = h.url), onChunk: () => {} },
        ).done.then(
          (h) => logLine(`TLS mismatch: ${h.status} via ${h.via} from ${via}`),
          (e: unknown) => logLine(`TLS mismatch: ${String(e)}`),
        );
      } else if (digitOf(e.keyCode) === 0) {
        const store = localStorageStore();
        store.removeItem('ipvio_tls');
        initTls(store);
        logLine('TLS: agreed hosts forgotten');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      current?.cancel();
    };
  }, []);

  return (
    <div style={{ padding: '96px', fontSize: '32px', lineHeight: 1.5 }}>
      <h1 style={{ margin: '0 0 24px' }}>HTTP layer (T-017, T-018)</h1>
      <div style={{ opacity: 0.7 }}>
        Red: UA echo · Green: no CORS · Yellow: 100 MB fetch · Blue: 100 MB service · OK: cancel ·
        1: TLS mismatch · 0: forget TLS hosts
      </div>
      <div style={{ margin: '16px 0' }}>{progress}</div>
      {log.map((l, i) => (
        <div key={i}>{l}</div>
      ))}
      <TlsConsentDialog />
    </div>
  );
}
