import { describe, expect, it } from 'vitest';
import { PUBLIC_STREAMS, parseStreams } from './playback-streams';

describe('parseStreams', () => {
  it('reads name, url and the live flag', () => {
    const raw = JSON.stringify([
      { name: 'Provider live', url: 'http://p.example/live/u/p/1.ts', live: true },
      { name: 'Provider VOD', url: 'https://p.example/movie/u/p/2.mkv' },
    ]);
    expect(parseStreams(raw)).toEqual([
      { name: 'Provider live', url: 'http://p.example/live/u/p/1.ts', live: true },
      { name: 'Provider VOD', url: 'https://p.example/movie/u/p/2.mkv', live: false },
    ]);
  });

  it('returns nothing for a missing, broken or non-array value', () => {
    expect(parseStreams(null)).toEqual([]);
    expect(parseStreams('{oops')).toEqual([]);
    expect(parseStreams('{"name":"a","url":"http://a"}')).toEqual([]);
  });

  it('skips entries without a name or an http(s) url', () => {
    const raw = JSON.stringify([
      null,
      { name: 'no url' },
      { name: 'script', url: 'javascript:alert(1)' },
      { name: 3, url: 'http://a.example' },
      { name: 'ok', url: 'HTTP://a.example/x.m3u8' },
    ]);
    expect(parseStreams(raw)).toEqual([
      { name: 'ok', url: 'HTTP://a.example/x.m3u8', live: false },
    ]);
  });
});

describe('PUBLIC_STREAMS', () => {
  it('has unique names and http(s) urls', () => {
    const names = PUBLIC_STREAMS.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    for (const s of PUBLIC_STREAMS) expect(s.url).toMatch(/^https?:\/\//);
  });
});
