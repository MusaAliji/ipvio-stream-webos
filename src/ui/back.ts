import { useEffect, useRef, useState } from 'preact/hooks';
import { KEY } from '../platform/keys';

/**
 * The Back key, handled like Android's `BackHandler`: of the enabled handlers,
 * the one composed last wins; a handler keeps its place while it is disabled.
 * When none is enabled, Back falls to the app default (Android finishes the
 * activity, so the app quits).
 */

/** Handlers by composition order; the highest enabled one runs. */
export class BackStack {
  private readonly entries = new Map<number, { enabled: boolean; run: () => void }>();

  set(order: number, enabled: boolean, run: () => void): void {
    this.entries.set(order, { enabled, run });
  }

  delete(order: number): void {
    this.entries.delete(order);
  }

  /** Runs the winning handler; `false` when no handler is enabled. */
  handle(): boolean {
    let best = -1;
    for (const [order, e] of this.entries) if (e.enabled && order > best) best = order;
    const e = this.entries.get(best);
    if (!e) return false;
    e.run();
    return true;
  }
}

const stack = new BackStack();
let composed = 0;

/**
 * Starts Back handling; [fallback] runs when no handler is enabled. Only the
 * app shell calls this, so the dev pages see Back as a plain key.
 */
export function initBack(fallback: () => void): void {
  window.addEventListener('keydown', (e) => {
    if (e.keyCode !== KEY.Back) return;
    e.preventDefault();
    if (!stack.handle()) fallback();
  });
}

/** Android `BackHandler(enabled) { run() }`. */
export function useBack(run: () => void, enabled = true): void {
  // Preact renders parents before children, so the render order is the composition order.
  const [order] = useState(() => ++composed);
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    stack.set(order, enabled, () => latest.current());
  }, [order, enabled]);
  useEffect(() => () => stack.delete(order), [order]);
}
