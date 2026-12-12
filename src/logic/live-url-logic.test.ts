import { describe, expect, it } from 'vitest';
import { LiveUrlLogic } from './live-url-logic';

// Ported from Android `LiveUrlLogicTest.kt` (1.4.8 `f4a0360`).

describe('LiveUrlLogic', () => {
  it('sees an Xtream and a Stalker live address as live', () => {
    expect(LiveUrlLogic.isLiveUrl('http://provider.example:8080/live/user/pass/123.ts')).toBe(true);
    expect(LiveUrlLogic.isLiveUrl('stalker://portal.example/live/abc')).toBe(true);
  });

  it('does not see movie, series or plain addresses as live', () => {
    expect(LiveUrlLogic.isLiveUrl('http://provider.example:8080/movie/user/pass/45.mkv')).toBe(
      false,
    );
    expect(LiveUrlLogic.isLiveUrl('http://provider.example:8080/series/user/pass/9.mp4')).toBe(
      false,
    );
    expect(LiveUrlLogic.isLiveUrl('http://provider.example/stream/123')).toBe(false);
  });

  it('sees an Xtream live address without the live segment as live', () => {
    expect(LiveUrlLogic.isLive('http://provider.example:8080/user/pass/12345')).toBe(true);
    expect(LiveUrlLogic.isLive('http://provider.example:8080/user/pass/12345.ts')).toBe(true);
    expect(LiveUrlLogic.isLive('http://provider.example/user/pass/12345.m3u8?token=x')).toBe(true);
  });

  it('never sees movie, series or file addresses as live by their tail', () => {
    expect(LiveUrlLogic.isLive('http://provider.example:8080/movie/user/pass/12345.mkv')).toBe(
      false,
    );
    expect(LiveUrlLogic.isLive('http://provider.example:8080/series/user/pass/12345.mp4')).toBe(
      false,
    );
    expect(LiveUrlLogic.isLive('http://provider.example:8080/user/pass/12345.mkv')).toBe(false);
    expect(LiveUrlLogic.isLive('http://provider.example/stream/123')).toBe(false);
    expect(LiveUrlLogic.isLive('http://provider.example/user/pass/film-123')).toBe(false);
    expect(LiveUrlLogic.isLive('http://provider.example/12345')).toBe(false);
  });
});
