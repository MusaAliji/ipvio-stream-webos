import type { VNode } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  centerScroll,
  moveIndex,
  revealScroll,
  visibleRange,
  type Arrow,
} from '../logic/virtual-window';
import { pointerMoved, useFocusable } from './focus';

/**
 * Virtualised grid and row for large lists (thousands of items), standing in
 * for the Android `LazyVerticalGrid`/`LazyColumn` of card rows and `LazyRow`.
 * Only the lines in view (plus `overscan`) are in the DOM, placed with
 * transforms, so a list of 20,000 items costs as much as one screen.
 *
 * The grid is one focusable: it moves its focused index with the arrows
 * itself and lets focus leave at its edges (`moveIndex`). A grid scrolls only
 * as far as needed to show the focused row (Compose bring-into-view); a row
 * keeps the focused card in the middle (Android `CenterFollow`). The Magic
 * Remote pointer focuses the card it hovers and presses it.
 *
 * shortcut: focus enters at the last focused item, not the one nearest to where it
 * came from (Compose focus search); revisit if a screen needs that.
 */

export interface VirtualGridProps {
  count: number;
  /** Columns; ignored for a row. */
  cols?: number;
  /** A single horizontal line of cards (Android `LazyRow`). */
  row?: boolean;
  /** Width of one card plus the gap, in CSS px. */
  cellWidth: number;
  /** Height of one card plus the gap, in CSS px. */
  cellHeight: number;
  /** Draws the item at `index`; `focused` for the focused one. */
  render: (index: number, focused: boolean) => VNode;
  onOk: (index: number) => void;
  /** `card` is the focused cell's element, to anchor a card menu below it. */
  onLongOk?: (index: number, card: HTMLElement | null) => void;
  onMenu?: (index: number, card: HTMLElement | null) => void;
  focusKey?: string;
  /** Space in CSS px kept inside the clipping edge, so an enlarged focused card is not cut (Android `contentPadding`). */
  pad?: number;
  /** Lines kept beyond the viewport on each side. */
  overscan?: number;
  class?: string;
}

/** Android `SmoothSpec`: a grid scrolls 90 px further than the focused row, so the next one peeks in. */
const PEEK = 90;
const ARROWS = ['up', 'down', 'left', 'right'];
const isArrow = (d: string): d is Arrow => ARROWS.indexOf(d) >= 0;

export function VirtualGrid(p: VirtualGridProps) {
  const cols = p.row ? Math.max(p.count, 1) : (p.cols ?? 1);
  // Lines along the scroll axis: grid rows, or the cards of a row.
  const lines = p.row ? p.count : Math.ceil(p.count / cols);
  const lineSize = p.row ? p.cellWidth : p.cellHeight;
  const pad = p.pad ?? 0;
  const [index, setIndex] = useState(0);
  const [scroll, setScroll] = useState(0);
  const [viewport, setViewport] = useState(0);
  // Read by the key handlers, which can run twice before a render.
  const now = useRef({ index: 0, scroll: 0 });
  const rtl = document.documentElement.dir === 'rtl';
  const cur = Math.min(index, Math.max(p.count - 1, 0));

  const go = (next: number) => {
    const line = p.row ? next : Math.floor(next / cols);
    const s = p.row
      ? centerScroll(viewport, lineSize, lines, line)
      : revealScroll(now.current.scroll, viewport, lineSize, lines, line, PEEK);
    now.current = { index: next, scroll: s };
    setIndex(next);
    setScroll(s);
  };

  const card = () =>
    ref.current?.querySelector<HTMLElement>(`[data-i="${now.current.index}"]`) ?? null;
  const { ref, focused } = useFocusable<HTMLDivElement>({
    focusKey: p.focusKey,
    onOk: () => p.onOk(now.current.index),
    onLongOk: p.onLongOk && (() => p.onLongOk!(now.current.index, card())),
    onMenu: p.onMenu && (() => p.onMenu!(now.current.index, card())),
    onArrow: (d) => {
      if (!isArrow(d) || p.count === 0) return true;
      // In Arabic the first card is on the right, so Left goes forward.
      const a = rtl && d === 'left' ? 'right' : rtl && d === 'right' ? 'left' : d;
      const next = moveIndex(now.current.index, a, cols, p.count);
      if (next === null) return true;
      go(next);
      return false;
    },
  });

  // Measured after every render, so a display-size change or a late layout is followed.
  useLayoutEffect(() => {
    const el = ref.current;
    const size = el ? (p.row ? el.clientWidth : el.clientHeight) - 2 * pad : 0;
    if (size !== viewport) setViewport(size);
  });
  // A shorter list (a filter) or a new size: keep the focused item and the scroll inside the list.
  useLayoutEffect(() => {
    if (p.count > 0) go(Math.min(now.current.index, p.count - 1));
  }, [p.count, viewport]);

  const range = visibleRange(scroll, viewport || lineSize, lineSize, lines, p.overscan ?? 2);
  const cells: VNode[] = [];
  for (let line = range.first; line < range.end; line++) {
    const from = p.row ? line : line * cols;
    const to = p.row ? line + 1 : Math.min(from + cols, p.count);
    for (let i = from; i < to; i++) {
      const x = (p.row ? i : i - from) * p.cellWidth;
      const y = p.row ? 0 : line * p.cellHeight;
      cells.push(
        <div
          key={i}
          data-i={i}
          class="vgrid__cell"
          style={{ transform: `translate(${rtl ? -x : x}px, ${y}px)`, [rtl ? 'right' : 'left']: 0 }}
          // Pointer: a card under a moving pointer becomes the focused one; the grid's own
          // pointer handling (useFocusable) then focuses the grid and presses the card.
          onMouseMove={(e) => {
            if (!pointerMoved(e) || now.current.index === i) return;
            now.current.index = i;
            setIndex(i);
          }}
        >
          {p.render(i, focused && i === cur)}
        </div>,
      );
    }
  }

  const shift = p.row ? `translate(${rtl ? scroll : -scroll}px, 0)` : `translate(0, ${-scroll}px)`;
  return (
    <div ref={ref} class={`vgrid ${p.class ?? ''}`}>
      <div class="vgrid__content" style={{ transform: shift, top: pad, left: pad, right: pad }}>
        {cells}
      </div>
    </div>
  );
}
