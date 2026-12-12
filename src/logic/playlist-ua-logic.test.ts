import { describe, expect, it } from 'vitest';
import { PlaylistUaLogic } from './playlist-ua-logic';

// Ported from Android `PlaylistUaLogicTest.kt` (1.4.8 `f4a0360`), issue 90: the default
// user-agent stays VLC; the app identifier is used only when a playlist opted in.

describe('PlaylistUaLogic', () => {
  it('default is the unchanged VLC value', () => {
    expect(PlaylistUaLogic.pick(false, '1.4.3')).toBe('VLC/3.0.21 LibVLC/3.0.21');
  });

  it('native opt-in uses the app identifier with the version', () => {
    expect(PlaylistUaLogic.pick(true, '1.4.3')).toBe('IPVIOStream/1.4.3');
  });

  it('a blank version gets a placeholder', () => {
    expect(PlaylistUaLogic.pick(true, ' ')).toBe('IPVIOStream/unknown');
  });

  it('prefKey is stable and per address', () => {
    expect(PlaylistUaLogic.prefKey(42)).toBe('ua_native_42');
    expect(PlaylistUaLogic.prefKey(1)).not.toBe(PlaylistUaLogic.prefKey(2));
  });
});
