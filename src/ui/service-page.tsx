import { useEffect, useState } from 'preact/hooks';
import { KEY } from '../platform/keys';
import { onVisibility } from '../platform/lifecycle';
import { serviceCall } from '../platform/luna';

/**
 * Dev-only check of the JS service (T-016 acceptance) at `index.html#service`:
 * the service's Node version, and a ping log that shows how long the service
 * process lives. A ping answered by a new pid means webOS had stopped the
 * service in between. Pings on load, on OK, when the app is hidden and shown
 * again; Green runs the idle probe. English developer text, not UI strings
 * (CLAUDE.md section 4).
 */

// Idle gaps in seconds before each probe ping; webos-service exits after 5 s idle (LG JS service FAQ).
const GAPS = [3, 4, 5, 6, 8, 10, 15, 30, 60];

export function ServicePage() {
  const [version, setVersion] = useState('…');
  const [log, setLog] = useState<string[]>([]);

  useEffect(() => {
    let last: { pid: unknown; at: number } | null = null;
    const logLine = (s: string) =>
      setLog((l) => [`${new Date().toLocaleTimeString()} ${s}`, ...l].slice(0, 16));
    const ping = (why: string) => {
      const t0 = Date.now();
      return serviceCall('ping').then(
        (r) => {
          const since = last
            ? `${Math.round((t0 - last.at) / 1000)} s idle, ${r.pid === last.pid ? 'same process' : 'NEW process'}`
            : 'first call';
          logLine(
            `${why}: pid ${String(r.pid)}, uptime ${Number(r.uptime).toFixed(1)} s, ${Date.now() - t0} ms, ${since}`,
          );
          last = { pid: r.pid, at: Date.now() };
        },
        (e: unknown) => logLine(`${why}: error ${String(e)}`),
      );
    };
    const probe = (i: number) => {
      const gap = GAPS[i];
      if (gap === undefined) return logLine('Idle probe done');
      setTimeout(() => void ping(`probe ${gap} s`).then(() => probe(i + 1)), gap * 1000);
    };

    serviceCall('version').then(
      (r) => setVersion(`Node ${String(r.node)}, service ${String(r.service)}`),
      (e: unknown) => setVersion(`error ${String(e)}`),
    );
    void ping('load');
    const onKey = (e: KeyboardEvent) => {
      if (e.keyCode === KEY.OK) void ping('OK');
      else if (e.keyCode === KEY.Green) {
        logLine('Idle probe started');
        probe(0);
      }
    };
    window.addEventListener('keydown', onKey);
    const offVisibility = onVisibility((hidden) => void ping(hidden ? 'hidden' : 'shown'));
    return () => {
      window.removeEventListener('keydown', onKey);
      offVisibility();
    };
  }, []);

  return (
    <div style={{ padding: '96px', fontSize: '32px', lineHeight: 1.5 }}>
      <h1 style={{ margin: '0 0 24px' }}>JS service (T-016)</h1>
      <div>{version}</div>
      <div style={{ margin: '16px 0', opacity: 0.7 }}>OK: ping · Green: idle probe</div>
      {log.map((l, i) => (
        <div key={i}>{l}</div>
      ))}
    </div>
  );
}
