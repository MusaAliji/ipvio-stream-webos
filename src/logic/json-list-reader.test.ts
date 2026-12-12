import { describe, expect, it } from 'vitest';
import { createJsonListReader } from './json-list-reader';

// What Android `XtreamApi.stream` and `flat` (1.4.8 `f4a0360`) read from a provider list.

function read(chunks: string[]) {
  const out: Record<string, string>[] = [];
  const r = createJsonListReader((f) => out.push(Object.fromEntries(f)));
  for (const c of chunks) r.push(c);
  return { listed: r.end(), out };
}

const LIST =
  '﻿ [ {"stream_id": 12, "name": "Das \\"Erste\\" [HD] {x}", "rating": 7.5, "adult": false,' +
  ' "category_ids": [3, 4], "tags": ["a"], "info": {"x": 1}, "logo": null},\n' +
  ' 5, "x", [1, 2], {"name": "Zwei", "category_id": " ", "category_ids": ["9"]} ]  trailing';

describe('createJsonListReader', () => {
  it('reads each object as flat text fields', () => {
    const { listed, out } = read([LIST]);
    expect(listed).toBe(true);
    expect(out).toEqual([
      {
        stream_id: '12',
        name: 'Das "Erste" [HD] {x}',
        rating: '7.5',
        adult: 'false',
        category_ids: '3',
        category_id: '3',
        tags: 'a',
      },
      { name: 'Zwei', category_id: '9', category_ids: '9' },
    ]);
  });

  it('gives the same result however the text is split', () => {
    const whole = read([LIST]).out;
    for (let i = 1; i < LIST.length; i++) {
      expect(read([LIST.slice(0, i), LIST.slice(i)]).out).toEqual(whole);
    }
    expect(read(LIST.split('')).out).toEqual(whole);
  });

  it('reports an answer that is not a list', () => {
    expect(read(['{"user_info": {"auth": 0}}'])).toEqual({ listed: false, out: [] });
    expect(read(['null'])).toEqual({ listed: false, out: [] });
    expect(read(['[]'])).toEqual({ listed: true, out: [] });
  });

  it('fails on an empty, cut-off or broken answer like a lost connection', () => {
    expect(() => read(['  '])).toThrow('End of input');
    expect(() => read(['[{"a": 1}, {"b"'])).toThrow('End of input');
    const broken = () => read(['[{"a": 1,}]']);
    expect(broken).toThrow(Error);
    try {
      broken();
    } catch (e) {
      expect((e as Error).name).toBe('Error'); // not a SyntaxError: PlaylistLogic retries it
    }
  });

  it('calls check every 1000 entries', () => {
    let checks = 0;
    const r = createJsonListReader(
      () => {},
      () => checks++,
    );
    r.push('[' + Array.from({ length: 2500 }, (_, i) => `{"id":${i}}`).join(',') + ']');
    expect(r.end()).toBe(true);
    expect(checks).toBe(2);
  });
});
