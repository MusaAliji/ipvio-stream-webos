import type { HttpHead, HttpRequest, HttpSink } from '../platform/http';

// A fake Xtream provider for the tests of `xtream-api.ts` and `playlist-store.ts`.

export interface Answer {
  status?: number;
  body?: string;
  error?: Error;
  /** Never ends until cancelled. */
  hang?: boolean;
}

/** A provider: [answers] by action ("" = the login check); an array answers the calls in turn. */
export function provider(answers: Record<string, Answer | Answer[]>) {
  const calls: string[] = [];
  let open = 0;
  const stream = (req: HttpRequest, sink: HttpSink) => {
    const action = /&action=([a-z_]+)/.exec(req.url)?.[1] ?? '';
    calls.push(action);
    const a = answers[action];
    const r = (Array.isArray(a) ? a.shift() : a) ?? { status: 404 };
    let cancel = () => {};
    open++;
    const done = (async (): Promise<HttpHead> => {
      await Promise.resolve();
      if (r.error) throw r.error;
      const head: HttpHead = { status: r.status ?? 200, headers: {}, url: req.url, via: 'browser' };
      sink.onHead?.(head);
      const b = new TextEncoder().encode(r.body ?? '');
      for (let i = 0; i < b.length; i += 5) {
        sink.onChunk(b.subarray(i, i + 5));
        await Promise.resolve();
      }
      if (r.hang)
        await new Promise((_, reject) => {
          cancel = () => reject(Object.assign(new Error('Cancelled'), { name: 'AbortError' }));
        });
      return head;
    })().finally(() => open--);
    return { done, cancel: () => cancel() };
  };
  return { stream, calls, open: () => open };
}

export const ACCT = { base: 'http://srv.tld', user: 'u', pass: 'p' };
export const OK_LOGIN: Answer = { body: '{"user_info": {"auth": 1, "status": "Active"}}' };
export const ANSWERS: Record<string, Answer> = {
  '': OK_LOGIN,
  get_live_categories: { body: '[{"category_id": "1", "category_name": "DE | TV"}]' },
  get_live_streams: {
    body: '[{"stream_id": 1, "name": "Das Erste", "category_id": "1"}, {"stream_id": 2, "name": "ZDF", "category_id": "1"}]',
  },
  get_vod_categories: { body: '[{"category_id": 5, "category_name": "Filme"}]' },
  get_vod_streams: {
    body: '[{"stream_id": 8, "name": "Dune", "year": "2021", "category_id": "5", "container_extension": "mkv"}]',
  },
  get_series_categories: { body: '[]' },
  get_series: { body: '[{"series_id": 44, "name": "Dark"}]' },
};
