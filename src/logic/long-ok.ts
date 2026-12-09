/**
 * Long-OK detection, port of `Keys.kt` (`longOkKeys`). The action is decided
 * on release, as on Android: a menu opened on press would otherwise get the
 * release as a click on its first entry. Android runs a 350 ms timer from the
 * press; comparing the press and release times gives the same answer.
 */

/** How long OK must be held to count as a long press (Android `LONG_OK_MS`). */
export const LONG_OK_MS = 350;

export class LongOk {
  private downAt: number | null = null;

  /** First key-down of OK (not a key repeat). A new press drops a stale one. */
  press(now: number): void {
    this.downAt = now;
  }

  /**
   * Release of OK. `null` when the press was not on this element (focus moved
   * while OK was held), so nothing runs.
   */
  release(now: number): 'short' | 'long' | null {
    const at = this.downAt;
    this.downAt = null;
    if (at === null) return null;
    return now - at >= LONG_OK_MS ? 'long' : 'short';
  }
}
