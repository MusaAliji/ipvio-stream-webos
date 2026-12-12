/**
 * User-Agent for playlist and Xtream requests (Android `PlaylistUaLogic.kt`, issue 90).
 * The default stays the VLC value existing playlists use; a playlist can opt into the
 * app's own identifier, because some providers reject the VLC value (HTTP 403).
 */
const VLC = 'VLC/3.0.21 LibVLC/3.0.21';

export const PlaylistUaLogic = {
  VLC,

  /** User-Agent for a request. [native] = the playlist opted into the app identifier. */
  pick(native: boolean, appVersion: string): string {
    return native ? 'IPVIOStream/' + (appVersion.trim() === '' ? 'unknown' : appVersion) : VLC;
  },

  /** Key in the `ipvio` preferences for one playlist address (urlKey = Java hash of the trimmed address). */
  prefKey(urlKey: number): string {
    return `ua_native_${urlKey}`;
  },
};
