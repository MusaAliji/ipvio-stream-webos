/**
 * webOS remote key codes (`KeyboardEvent.keyCode`). Arrows, OK, Back, colour
 * and media keys are from LG's Magic Remote guide; media keys exist only on
 * the standard remote.
 */
export const KEY = {
  Left: 37,
  Up: 38,
  Right: 39,
  Down: 40,
  OK: 13,
  Back: 461,
  Red: 403,
  Green: 404,
  Yellow: 405,
  Blue: 406,
  Play: 415,
  Pause: 19,
  Stop: 413,
  Rewind: 412,
  FastForward: 417,
  // Not in LG's guide; the 55UR80 Magic Remote sends PageUp/PageDown codes.
  ChannelUp: 33,
  ChannelDown: 34,
  // shortcut: LG remotes have no Menu key (long OK opens the menu, as on Android
  // remotes without one); 93 is the PC ContextMenu key. Replace if a remote sends one.
  Menu: 93,
} as const;

export type RemoteKey = keyof typeof KEY;

const NAMES = new Map<number, RemoteKey>(
  (Object.keys(KEY) as RemoteKey[]).map((name) => [KEY[name], name]),
);

/** Digit 0-9 of a number key (top row or numpad), or -1 (Android `digitOf`). */
export function digitOf(keyCode: number): number {
  if (keyCode >= 48 && keyCode <= 57) return keyCode - 48;
  if (keyCode >= 96 && keyCode <= 105) return keyCode - 96;
  return -1;
}

/** Name of a remote key ("0"-"9" for digits), or null for an unknown code. */
export function keyName(keyCode: number): RemoteKey | `${number}` | null {
  const d = digitOf(keyCode);
  return d >= 0 ? `${d}` : (NAMES.get(keyCode) ?? null);
}

/**
 * Calls [cb] when the webOS system keyboard appears (`true`) or disappears (`false`), LG's
 * `keyboardStateChange` event. Returns the unsubscribe.
 */
export function onKeyboardVisibility(cb: (visible: boolean) => void): () => void {
  const h = (e: Event) =>
    cb(Boolean((e as CustomEvent<{ visibility?: boolean } | null>).detail?.visibility));
  document.addEventListener('keyboardStateChange', h);
  return () => document.removeEventListener('keyboardStateChange', h);
}
