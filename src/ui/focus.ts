import { createContext } from 'preact';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  ROOT_FOCUS_KEY,
  SpatialNavigation,
  type KeyPressDetails,
} from '@noriginmedia/norigin-spatial-navigation-core';
import { LongOk } from '../logic/long-ok';
import { KEY } from '../platform/keys';

/**
 * Spatial navigation (Norigin core) with a small Preact hook, modelled on
 * Norigin's React `useFocusable` (ADR 0001). Adds the Android key handling of
 * `Keys.kt`: a short OK runs on release like a Compose click, a long OK
 * (350 ms) and the Menu key run their own actions. The Magic Remote pointer
 * moves focus on hover, and its press works like OK (short or long).
 */

/** Focus key of the parent; wrap children in its Provider (Norigin `FocusContext`). */
export const FocusContext = createContext(ROOT_FOCUS_KEY);

export interface FocusableOptions {
  /** Fixed key, for `setFocus` or `preferredChildFocusKey`; otherwise generated. */
  focusKey?: string;
  /** Short OK or a pointer press. */
  onOk?: () => void;
  /** OK held for 350 ms, run on release (Android `onLong`). Without it a long OK is an OK. */
  onLongOk?: () => void;
  /**
   * Menu key on this element or a focused descendant (Android `onMenu` in
   * `onPreviewKeyEvent`); `favKeys` passes the long-OK action here too.
   */
  onMenu?: () => void;
  /**
   * Arrow key on this element, before Norigin moves focus: return false when
   * handled here (a virtual grid moving inside itself), true to let focus move.
   */
  onArrow?: (direction: string) => boolean;
  /** Child that gets focus on entry (Android `enterTo`, `FocusCompat.kt`). */
  preferredChildFocusKey?: string;
  /** Focus cannot leave this container by arrows (Android `exitTo` that stays). */
  isFocusBoundary?: boolean;
}

/** Registered elements, for the Menu key to walk from the focused one up. */
const menuTargets = new Map<string, { parent: string; opts: { current: FocusableOptions } }>();
let lastOk = { by: '', at: 0 };
let nextId = 0;

// shortcut: webOS may send both a key OK and a pointer press for one OK while
// the pointer is shown (not in LG's docs); the second within 300 ms is
// dropped. Confirm on the 55UR80 and remove if only one arrives.
function runOk(by: 'key' | 'pointer', run: () => void): void {
  const now = Date.now();
  if (lastOk.by !== by && now - lastOk.at < 300) return;
  lastOk = { by, at: now };
  run();
}

/** The action for a press decided by `LongOk`: long OK, else OK, or none. */
function okAction(press: 'short' | 'long' | null, o: FocusableOptions): (() => void) | undefined {
  if (press === 'long' && o.onLongOk) return o.onLongOk;
  return press ? o.onOk : undefined;
}

let pointerAt = '';

/**
 * True when the pointer really moved. Chromium also sends mouse events when
 * content scrolls under a still pointer (focus scrolling a list); those must
 * not take focus back. Element handlers run before the window listener below
 * stores the position, so all of them see the same answer for one move.
 */
export function pointerMoved(e: MouseEvent): boolean {
  return `${e.screenX},${e.screenY}` !== pointerAt;
}

/** Starts spatial navigation and the Menu key; call once before rendering. */
export function initFocus(): void {
  SpatialNavigation.init();
  window.addEventListener('mousemove', (e) => {
    pointerAt = `${e.screenX},${e.screenY}`;
  });
  window.addEventListener('keydown', (e) => {
    if (e.keyCode !== KEY.Menu) return;
    for (let k = SpatialNavigation.getCurrentFocusKey(); k;) {
      const t = menuTargets.get(k);
      const menu = t?.opts.current.onMenu;
      if (menu) {
        e.preventDefault();
        menu();
        return;
      }
      k = t?.parent ?? '';
    }
  });
}

/** Flips Left and Right for a right-to-left language (Arabic). */
export function setRtl(rtl: boolean): void {
  SpatialNavigation.updateRtl(rtl);
}

/** Key of the focused element, to give focus back when an overlay closes. */
export function currentFocusKey(): string {
  return SpatialNavigation.getCurrentFocusKey();
}

/**
 * Scrolls the nearest scrolling ancestors just enough to show the element
 * (Compose bring-into-view on focus). `scrollIntoViewIfNeeded` is WebKit's,
 * present in every webOS Chromium; the standard options form needs Chrome 61.
 */
export function reveal(el: Element): void {
  (
    el as Element & { scrollIntoViewIfNeeded?: (center?: boolean) => void }
  ).scrollIntoViewIfNeeded?.(false);
}

/**
 * Takes focus into the container `key` on open and gives it back to the
 * element that had it on close, like an Android window or dialog.
 */
export function useFocusTrap(key: string): void {
  useEffect(() => {
    const before = currentFocusKey();
    // Next task: the container can register before its children (Android also waits, `delay(100)`).
    const t = setTimeout(() => setFocus(key), 0);
    return () => {
      clearTimeout(t);
      if (before) setFocus(before);
    };
  }, [key]);
}

/** Stops (or restarts) arrow and OK handling, while a text input has the keys. */
export function pauseNav(paused: boolean): void {
  if (paused) SpatialNavigation.pause();
  else SpatialNavigation.resume();
}

/** Moves focus one step, like an arrow key (Android `FocusManager.moveFocus`). */
export function moveFocus(direction: 'up' | 'down' | 'left' | 'right'): void {
  void SpatialNavigation.navigateByDirection(direction, {});
}

/** Moves focus to the element or container with this key. */
export function setFocus(focusKey: string): void {
  void SpatialNavigation.setFocus(focusKey);
}

export function useFocusable<E extends HTMLElement = HTMLElement>(opts: FocusableOptions = {}) {
  const ref = useRef<E>(null);
  const [focused, setFocused] = useState(false);
  const parentFocusKey = useContext(FocusContext);
  const focusKey = useMemo(() => opts.focusKey ?? `sn:${++nextId}`, [opts.focusKey]);
  // Handlers read the latest options, so they stay stable for Norigin.
  const latest = useRef(opts);
  latest.current = opts;

  const longOk = useMemo(() => new LongOk(), []);
  const handlers = useMemo(
    () => ({
      onEnterPress: (details?: KeyPressDetails) => {
        if (details?.pressedKeys['enter'] === 1) longOk.press(Date.now());
      },
      onEnterRelease: () => {
        const run = okAction(longOk.release(Date.now()), latest.current);
        if (run) runOk('key', run);
      },
      onArrowPress: (direction: string) => latest.current.onArrow?.(direction) ?? true,
      onArrowRelease: () => {},
      onFocus: () => {},
      onBlur: () => {},
    }),
    [longOk],
  );

  useEffect(() => {
    const node = ref.current;
    if (!node) return; // the ref is not on an element
    menuTargets.set(focusKey, { parent: parentFocusKey, opts: latest });
    SpatialNavigation.addFocusable({
      ...handlers,
      focusKey,
      node,
      parentFocusKey,
      preferredChildFocusKey: opts.preferredChildFocusKey,
      saveLastFocusedChild: true,
      trackChildren: false,
      isFocusBoundary: opts.isFocusBoundary ?? false,
      autoRestoreFocus: true,
      forceFocus: false,
      focusable: true,
      onUpdateFocus: (f = false) => {
        setFocused(f);
        if (f) reveal(node);
      },
      onUpdateHasFocusedChild: () => {},
    });
    // Pointer only on elements with an action: hovering a container would
    // focus its last child first and make focus flicker.
    const pointer = Boolean(opts.onOk || opts.onLongOk || opts.onMenu);
    const hover = (e: MouseEvent) => {
      if (pointerMoved(e) && SpatialNavigation.getCurrentFocusKey() !== focusKey)
        setFocus(focusKey);
    };
    const down = () => longOk.press(Date.now());
    const up = () => {
      const run = okAction(longOk.release(Date.now()), latest.current);
      if (run) runOk('pointer', run);
    };
    if (pointer) {
      node.addEventListener('mousemove', hover);
      node.addEventListener('mousedown', down);
      node.addEventListener('mouseup', up);
    }
    return () => {
      node.removeEventListener('mousemove', hover);
      node.removeEventListener('mousedown', down);
      node.removeEventListener('mouseup', up);
      menuTargets.delete(focusKey);
      SpatialNavigation.removeFocusable({ focusKey });
    };
  }, [focusKey]);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    SpatialNavigation.updateFocusable(focusKey, {
      ...handlers,
      node,
      preferredChildFocusKey: opts.preferredChildFocusKey,
      isFocusBoundary: opts.isFocusBoundary ?? false,
      focusable: true,
    });
  }, [focusKey, handlers, opts.preferredChildFocusKey, opts.isFocusBoundary]);

  return { ref, focused, focusKey };
}
