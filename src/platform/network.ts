/**
 * Network state. Android registers a `ConnectivityManager.NetworkCallback`;
 * the browser's `online` event is the counterpart.
 */

/** Calls [cb] when the device is online again. Returns the unsubscribe. */
// shortcut: whether webOS fires `online` after a Wi-Fi or cable drop is unverified (55UR80 test step); if not, subscribe to Luna `com.webos.service.connectionmanager/getStatus` once the Luna adapter exists.
export function onOnline(cb: () => void): () => void {
  window.addEventListener('online', cb);
  return () => window.removeEventListener('online', cb);
}
