/**
 * Windowing for virtualised grids and rows (T-011): which lines to render and
 * where to scroll for the focused one. A line is a grid row, or one card of a
 * row. Sizes are in px along the scroll axis, the size including the gap.
 * Android gets this from `LazyColumn`/`LazyRow`; here it is pure so it can be tested.
 */

/** Lines `first` (inclusive) to `end` (exclusive). */
export interface LineRange {
  first: number;
  end: number;
}

/** The lines that touch the viewport, plus `overscan` lines on each side. */
export function visibleRange(
  scroll: number,
  viewport: number,
  lineSize: number,
  count: number,
  overscan: number,
): LineRange {
  const first = Math.max(0, Math.floor(scroll / lineSize) - overscan);
  const end = Math.min(count, Math.ceil((scroll + viewport) / lineSize) + overscan);
  return { first: Math.min(first, end), end };
}

/** Highest scroll offset: the end of the last line at the bottom of the viewport. */
function maxScroll(viewport: number, lineSize: number, count: number): number {
  return Math.max(0, count * lineSize - viewport);
}

/**
 * Grid: the smallest scroll that shows line `index` whole, plus `peek` px of
 * the next line (Android `SmoothSpec`, 90 px); unchanged when it is in view.
 */
export function revealScroll(
  scroll: number,
  viewport: number,
  lineSize: number,
  count: number,
  index: number,
  peek = 0,
): number {
  const top = index * lineSize;
  let next = scroll;
  if (top < scroll) next = top - peek;
  else if (top + lineSize > scroll + viewport) next = top + lineSize - viewport + peek;
  return Math.min(Math.max(0, next), maxScroll(viewport, lineSize, count));
}

/**
 * Row: the scroll that keeps line `index` in the middle of the viewport, held
 * at the start and end of the row (Android `CenterFollow`).
 */
export function centerScroll(
  viewport: number,
  lineSize: number,
  count: number,
  index: number,
): number {
  const centred = index * lineSize + lineSize / 2 - viewport / 2;
  return Math.min(Math.max(0, centred), maxScroll(viewport, lineSize, count));
}

export type Arrow = 'up' | 'down' | 'left' | 'right';

/**
 * The index an arrow moves to in a grid of `cols` columns, or null when focus
 * leaves the grid at that edge. Down into a shorter last row lands on the last
 * item, as in a Compose grid. A row is a grid with `cols` = its length.
 */
export function moveIndex(index: number, arrow: Arrow, cols: number, count: number): number | null {
  const col = index % cols;
  switch (arrow) {
    case 'left':
      return col > 0 ? index - 1 : null;
    case 'right':
      return col < cols - 1 && index + 1 < count ? index + 1 : null;
    case 'up':
      return index >= cols ? index - cols : null;
    case 'down': {
      const rowStart = index - col + cols;
      return rowStart < count ? Math.min(index + cols, count - 1) : null;
    }
  }
}
