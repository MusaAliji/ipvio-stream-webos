/**
 * webOS app lifecycle (LG "App Lifecycle Management" guide). The Android
 * counterparts: `onStop`/`onStart` = `visibilitychange`, `onRestart` after the
 * Home key = `webOSRelaunch`, `finishAffinity` = `window.close()`.
 */

/** Calls [cb] with `true` when the app is hidden and `false` when shown again. Returns the unsubscribe. */
export function onVisibility(cb: (hidden: boolean) => void): () => void {
  // `document.hidden` stays false on webOS 23 (55UR80) while `visibilityState` is "hidden".
  const h = () => cb(document.visibilityState === 'hidden');
  document.addEventListener('visibilitychange', h);
  return () => document.removeEventListener('visibilitychange', h);
}

/**
 * Calls [cb] when the user opens the app again while it runs in the background
 * (launcher, `ares-launch`). `handlesRelaunch` is off in `appinfo.json`, so
 * webOS brings the app to the front by itself.
 */
export function onRelaunch(cb: () => void): () => void {
  document.addEventListener('webOSRelaunch', cb);
  return () => document.removeEventListener('webOSRelaunch', cb);
}

/** Quits the app (after the app's own exit confirmation, as LG asks for). */
export function exitApp(): void {
  window.close();
}

/** Restarts the app so every store loads again (Android `Profiles.restart`). */
export function restartApp(): void {
  location.reload();
}
