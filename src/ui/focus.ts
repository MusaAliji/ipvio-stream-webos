import { createContext } from 'preact';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  ROOT_FOCUS_KEY,
  SpatialNavigation,
  type KeyPressDetails,
} from '@noriginmedia/norigin-spatial-navigation-core';
import { KEY } from '../platform/keys';
import { LongOk } from './long-ok';

/**
 * Spatial navigation (Norigin core) with a small Preact hook, modelled on
 * Norigin's React `useFocusable` (ADR 0001). Adds the Android key handling of
 * `Keys.kt`: a short OK runs on release like a Compose click, a long OK
 * (350 ms) and the Menu key run their own actions. Pointer hover (Magic
 * Remote cursor) moves focus; a pointer click is an OK.
 */

/** Focus key of the parent; wrap children in its Provider (Norigin `FocusContext`). */
export const FocusContext = createContext(ROOT_FOCUS_KEY);

export interface FocusableOptions {
  /** Fixed key, for `setFocus` or `preferredChildFocusKey`; otherwise generated. */
  focusKey?: string;
  /** Short OK or a pointer click. */
  onOk?: () => void;
  /** OK held for 350 ms, run on release (Android `onLong`). Without it a long OK is an OK. */
  onLongOk?: () => void;
  /** Menu key (Android `onMenu`; `favKeys` passes the long-OK action here too). */
  onMenu?: () => void;
  onFocus?: () => void;
  /** Child that gets focus on entry (Android `enterTo`, `FocusCompat.kt`). */
  preferredChildFocusKey?: string;
  /** Focus cannot leave this container by arrows (Android `exitTo` that stays). */
  isFocusBoundary?: boolean;
  /** Re-entering this container focuses its last focused child (default true). */
  saveLastFocusedChild?: boolean;
  /** Report `hasFocusedChild` (default false). */
  trackChildren?: boolean;
}

const registered = new Map<string, { current: FocusableOptions }>();
let lastOk = { by: '', at: 0 };
let nextId = 0;

// shortcut: webOS may send both a key OK and a click for one press while the
// pointer is shown (not in LG's docs); the second within 300 ms is dropped.
// Confirm on the 55UR80 and remove if only one arrives.
function runOk(by: 'key' | 'pointer', run: () => void): void {
  const now = Date.now();
  if (lastOk.by !== by && now - lastOk.at < 300) return;
  lastOk = { by, at: now };
  run();
}

/** Starts spatial navigation and the Menu key; call once before rendering. */
export function initFocus(): void {
  SpatialNavigation.init();
  window.addEventListener('keydown', (e) => {
    if (e.keyCode !== KEY.Menu) return;
    const menu = registered.get(SpatialNavigation.getCurrentFocusKey())?.current.onMenu;
    if (menu) {
      e.preventDefault();
      menu();
    }
  });
}

/** Moves focus to the element or container with this key. */
export function setFocus(focusKey: string): void {
  void SpatialNavigation.setFocus(focusKey);
}

export function useFocusable<E extends HTMLElement = HTMLElement>(opts: FocusableOptions = {}) {
  const ref = useRef<E>(null);
  const [focused, setFocused] = useState(false);
  const [hasFocusedChild, setHasFocusedChild] = useState(false);
  const parentFocusKey = useContext(FocusContext);
  const focusKey = useMemo(() => opts.focusKey ?? `sn:${++nextId}`, [opts.focusKey]);
  // Handlers read the latest options, so they stay stable for Norigin.
  const latest = useRef(opts);
  latest.current = opts;

  const handlers = useMemo(() => {
    const longOk = new LongOk();
    return {
      onEnterPress: (details?: KeyPressDetails) => {
        if (details?.pressedKeys['enter'] === 1) longOk.press(Date.now());
      },
      onEnterRelease: () => {
        const press = longOk.release(Date.now());
        const o = latest.current;
        if (press === 'long' && o.onLongOk) runOk('key', o.onLongOk);
        else if (press && o.onOk) runOk('key', o.onOk);
      },
      onArrowPress: () => true,
      onArrowRelease: () => {},
      onFocus: () => latest.current.onFocus?.(),
      onBlur: () => {},
    };
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node) return; // the ref is not on an element
    registered.set(focusKey, latest);
    SpatialNavigation.addFocusable({
      ...handlers,
      focusKey,
      node,
      parentFocusKey,
      preferredChildFocusKey: opts.preferredChildFocusKey,
      saveLastFocusedChild: opts.saveLastFocusedChild ?? true,
      trackChildren: opts.trackChildren ?? false,
      isFocusBoundary: opts.isFocusBoundary ?? false,
      autoRestoreFocus: true,
      forceFocus: false,
      focusable: true,
      onUpdateFocus: (f = false) => setFocused(f),
      onUpdateHasFocusedChild: (f = false) => setHasFocusedChild(f),
    });
    const hover = () => {
      if (SpatialNavigation.getCurrentFocusKey() !== focusKey) setFocus(focusKey);
    };
    const click = () => {
      const run = latest.current.onOk;
      if (run) runOk('pointer', run);
    };
    node.addEventListener('mouseenter', hover);
    node.addEventListener('click', click);
    return () => {
      node.removeEventListener('mouseenter', hover);
      node.removeEventListener('click', click);
      registered.delete(focusKey);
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

  return { ref, focused, hasFocusedChild, focusKey, focusSelf: () => setFocus(focusKey) };
}
