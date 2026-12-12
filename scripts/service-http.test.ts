/// <reference types="node" />
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// The service's request code (service/http.js) against a local server: what reaches
// the server, and the messages the app receives over the Luna subscription.

interface Msg {
  status?: number;
  headers?: Record<string, string>;
  url?: string;
  data?: string;
  end?: boolean;
  error?: string;
}
interface Handle {
  ack(): void;
  cancel(): void;
}
const { request } = createRequire(import.meta.url)('../service/http.js') as {
  request(params: object, send: (m: Msg) => void): Handle;
};

let server: Server;
let base = '';
let route: (req: IncomingMessage, res: ServerResponse) => void = () => {};

beforeAll(async () => {
  server = createServer((req, res) => route(req, res));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

/** Runs one request to the end, acknowledging every chunk, and returns all messages. */
function run(params: object): Promise<Msg[]> {
  return new Promise((resolve) => {
    const msgs: Msg[] = [];
    const h = request(params, (m) => {
      msgs.push(m);
      if (m.data !== undefined) h.ack();
      if (m.end || m.error !== undefined) resolve(msgs);
    });
  });
}
const body = (msgs: Msg[]) =>
  Buffer.concat(msgs.filter((m) => m.data).map((m) => Buffer.from(m.data!, 'base64')));

describe('service http request', () => {
  it('sends the custom User-Agent and streams the body after the head', async () => {
    route = (req, res) => res.end(JSON.stringify(req.headers));
    const msgs = await run({
      url: `${base}/echo`,
      headers: { 'User-Agent': 'VLC/3.0.21 LibVLC/3.0.21' },
    });
    expect(msgs[0]).toMatchObject({ status: 200, url: `${base}/echo` });
    expect(JSON.parse(body(msgs).toString())).toMatchObject({
      'user-agent': 'VLC/3.0.21 LibVLC/3.0.21',
    });
    expect(msgs[msgs.length - 1]).toEqual({ end: true });
  });

  it('follows redirects like OkHttp and reports the final address', async () => {
    route = (req, res) => {
      if (req.url === '/a') res.writeHead(302, { Location: '/b' }).end();
      else if (req.url === '/b') res.writeHead(301, { Location: `${base}/c` }).end();
      else res.end(`${req.method} ${req.url} ${req.headers['user-agent']}`);
    };
    const msgs = await run({ url: `${base}/a`, headers: { 'User-Agent': 'UA' } });
    expect(msgs[0]).toMatchObject({ status: 200, url: `${base}/c` });
    expect(body(msgs).toString()).toBe('GET /c UA');
  });

  it('asks for gzip and unpacks it', async () => {
    route = (req, res) => {
      res.writeHead(200, { 'Content-Encoding': 'gzip' });
      res.end(gzipSync(`#EXTM3U ${req.headers['accept-encoding']}`));
    };
    expect(body(await run({ url: `${base}/gz` })).toString()).toBe('#EXTM3U gzip');
  });

  it('keeps a caller’s Accept-Encoding and passes the body through', async () => {
    route = (req, res) => res.end(String(req.headers['accept-encoding']));
    const msgs = await run({ url: `${base}/id`, headers: { 'accept-encoding': 'identity' } });
    expect(body(msgs).toString()).toBe('identity');
  });

  it('pauses after 8 unacknowledged chunks and goes on when the app acknowledges', async () => {
    route = (_req, res) => res.end(Buffer.alloc(4 << 20, 'x'));
    const msgs: Msg[] = [];
    const h = request({ url: `${base}/big` }, (m) => msgs.push(m));
    await new Promise((r) => setTimeout(r, 300));
    expect(msgs.filter((m) => m.data)).toHaveLength(8);
    let acked = 0;
    const done = new Promise<void>((r) => {
      const poll = setInterval(() => {
        const unacked = msgs.filter((m) => m.data).length - acked;
        for (let i = 0; i < unacked; i++, acked++) h.ack();
        if (msgs[msgs.length - 1]?.end) r(clearInterval(poll));
      }, 5);
    });
    await done;
    expect(body(msgs).length).toBe(4 << 20);
    // Pieces are gathered to at least 64 KB per message (the last may be smaller), so a
    // 100 MB download is at most ~1,600 bus messages. Piece sizes differ per OS, counts too.
    const sizes = msgs.filter((m) => m.data).map((m) => Buffer.from(m.data!, 'base64').length);
    expect(sizes.slice(0, -1).every((n) => n >= 65536)).toBe(true);
  });

  it('cancel aborts the request and sends nothing more', async () => {
    let closed!: () => void;
    const serverSawClose = new Promise<void>((r) => (closed = r));
    route = (req, res) => {
      req.on('close', closed);
      res.write('partial');
    };
    const msgs: Msg[] = [];
    const h = request({ url: `${base}/hang` }, (m) => {
      msgs.push(m);
      if (m.data) h.cancel();
    });
    await serverSawClose;
    await new Promise((r) => setTimeout(r, 50));
    expect(msgs.map((m) => Object.keys(m)[0])).toEqual(['status', 'data']);
  });

  it('fails when the server goes quiet for longer than the timeout', async () => {
    route = (_req, res) => res.write('x');
    const msgs = await run({ url: `${base}/quiet`, timeoutMs: 100 });
    expect(msgs[msgs.length - 1]).toEqual({ error: 'Timed out' });
  });

  it('refuses addresses that are not http or https with a host', async () => {
    for (const url of [undefined, 'abc', 'ftp://h/x', 'file:///etc/passwd', 'http:///x']) {
      expect(await run({ url })).toEqual([{ error: 'Bad address' }]);
    }
  });

  it('refuses a redirect to another scheme', async () => {
    route = (_req, res) => res.writeHead(302, { Location: 'file:///etc/passwd' }).end();
    expect(await run({ url: `${base}/r` })).toEqual([{ error: 'Bad address' }]);
  });

  it('does not ask for gzip with a Range header, like OkHttp', async () => {
    route = (req, res) => res.end(String(req.headers['accept-encoding']));
    const msgs = await run({ url: `${base}/r`, headers: { Range: 'bytes=10-' } });
    expect(body(msgs).toString()).toBe('undefined');
  });

  it('drops Content-Encoding and Content-Length of an unpacked body, like OkHttp', async () => {
    route = (_req, res) => {
      const gz = gzipSync('abc');
      res.writeHead(200, { 'Content-Encoding': 'gzip', 'Content-Length': gz.length });
      res.end(gz);
    };
    const msgs = await run({ url: `${base}/gz` });
    expect(msgs[0]?.headers).not.toHaveProperty('content-encoding');
    expect(msgs[0]?.headers).not.toHaveProperty('content-length');
  });

  it('joins several Set-Cookie values with newlines', async () => {
    route = (_req, res) =>
      res
        .writeHead(200, { 'Set-Cookie': ['a=1; Expires=Wed, 21 Oct 2026 07:28:00 GMT', 'b=2'] })
        .end();
    const msgs = await run({ url: `${base}/c` });
    expect(msgs[0]?.headers?.['set-cookie']).toBe(
      'a=1; Expires=Wed, 21 Oct 2026 07:28:00 GMT\nb=2',
    );
  });

  it('a redirect to GET drops the body headers, another host drops Authorization', async () => {
    const other = `http://localhost:${base.split(':')[2]}`;
    route = (req, res) => {
      if (req.url === '/post') res.writeHead(303, { Location: `${other}/got` }).end();
      else
        res.end(
          JSON.stringify([
            req.method,
            req.headers['content-type'],
            req.headers.authorization,
            req.headers.cookie,
          ]),
        );
    };
    const msgs = await run({
      url: `${base}/post`,
      method: 'POST',
      body: 'x=1',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: 'Bearer t',
        Cookie: 'c=1',
      },
    });
    expect(JSON.parse(body(msgs).toString())).toEqual(['GET', null, null, 'c=1']);
  });

  it('gives up after 20 redirects', async () => {
    route = (_req, res) => res.writeHead(302, { Location: '/loop' }).end();
    const msgs = await run({ url: `${base}/loop` });
    expect(msgs).toEqual([{ error: 'Too many redirects' }]);
  });
});
