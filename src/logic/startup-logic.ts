/**
 * Timing rules for the first seconds after a cold start, ported from Android
 * `StartupLogic.kt` (T-047 there). Used by the playlist refresh (T-025) and the
 * Xtream catch-up fetch (T-039).
 */

/** Wait before the background refresh of the playlist starts after the stored list is already on screen. */
export const REFRESH_DELAY_MS = 4000;

/** Wait before the archive details of an Xtream server are fetched (only needed for catch-up). */
export const CATCHUP_DELAY_MS = 5000;

/**
 * [shownFromStore] = the stored list is on screen now. [userStarted] = the user
 * reloaded, switched or added the list (no waiting). Only the silent refresh at a
 * start is moved back, so the first screens get the CPU and the network.
 */
export function refreshDelayMs(shownFromStore: boolean, userStarted: boolean): number {
  return shownFromStore && !userStarted ? REFRESH_DELAY_MS : 0;
}
