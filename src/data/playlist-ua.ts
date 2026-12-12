import { PlaylistUaLogic } from '../logic/playlist-ua-logic';
import type { KeyValueStore } from '../platform/storage';
import { javaHashCode } from './java-hash';
import { openPrefs } from './prefs';

// Android `PlaylistStore.nativeUa` / `setNativeUa` / `uaFor`: a flag per playlist address
// in the unscoped `ipvio` file, keyed by `PlaylistStore.key` (hash of the trimmed address).
const prefs = (store: KeyValueStore) => openPrefs(store, 'ipvio', 0);
const keyOf = (url: string) => PlaylistUaLogic.prefKey(javaHashCode(url.trim()));

export function nativeUa(store: KeyValueStore, url: string): boolean {
  return prefs(store).getBoolean(keyOf(url), false);
}

export function setNativeUa(store: KeyValueStore, url: string, on: boolean): void {
  prefs(store).edit().putBoolean(keyOf(url), on).apply();
}

/** User-Agent for requests of the playlist at [url]; [appVersion] from `appinfo.json`. */
export function uaFor(store: KeyValueStore, url: string, appVersion: string): string {
  return PlaylistUaLogic.pick(nativeUa(store, url), appVersion);
}
