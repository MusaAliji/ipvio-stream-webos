import { expect, it } from 'vitest';
import { engineFor } from './select';

it('picks the engine per format from the provisional T-012 table', () => {
  expect(engineFor('http://h/live/u/p/1.ts')).toBe('mpegts');
  expect(engineFor('http://h/timeshift/u/p/60/2026-12-09:20-00/1.TS?token=a')).toBe('mpegts');
  expect(engineFor('https://h/x/manifest.mpd')).toBe('dash');
  expect(engineFor('https://h/x/Manifest.MPD?a=1#t=5')).toBe('dash');
  expect(engineFor('http://h/live/u/p/1.m3u8')).toBe('native');
  expect(engineFor('http://h/movie/u/p/2.mkv')).toBe('native');
  expect(engineFor('http://h/u/p/12345')).toBe('native'); // no extension: native first (ADR 0008)
  expect(engineFor('http://h.ts/path/play.php?f=a.ts')).toBe('native'); // only the path counts
});
