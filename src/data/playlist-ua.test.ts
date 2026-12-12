import { describe, expect, it } from 'vitest';
import { memoryStore } from '../platform/storage';
import { openPrefs } from './prefs';
import { nativeUa, setNativeUa, uaFor } from './playlist-ua';

// Android `PlaylistStore.nativeUa` / `setNativeUa` / `uaFor` (1.4.8 `f4a0360`): flag in the
// unscoped `ipvio` file under `ua_native_<String.hashCode() of the trimmed address>`.

const URL = 'http://h.example/get.php?username=u&password=p';

describe('playlist user-agent', () => {
  it('defaults to VLC', () => {
    expect(uaFor(memoryStore(), URL, '0.1.0')).toBe('VLC/3.0.21 LibVLC/3.0.21');
  });

  it('stores the opt-in under the key Android uses and picks the app identifier', () => {
    const store = memoryStore();
    setNativeUa(store, ` ${URL} `, true);
    // "http://h.example/get.php?username=u&password=p".hashCode() in Java
    expect(openPrefs(store, 'ipvio', 0).all()).toEqual({ ua_native_1042522922: true });
    expect(nativeUa(store, URL)).toBe(true);
    expect(uaFor(store, URL, '0.1.0')).toBe('IPVIOStream/0.1.0');
  });
});
