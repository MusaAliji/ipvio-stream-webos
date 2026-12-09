import { describe, expect, it } from 'vitest';
import { centerScroll, moveIndex, revealScroll, visibleRange } from './virtual-window';

// Lines are grid rows (or the cards of a row): 100 px each, a 350 px viewport.
describe('visibleRange', () => {
  it('renders the lines in view plus the overscan on each side', () => {
    // scrolled to 420: lines 4 (400-500) to 7 (700-800) touch the viewport 420-770
    expect(visibleRange(420, 350, 100, 1000, 1)).toEqual({ first: 3, end: 9 });
  });

  it('clamps at the start and the end of the list', () => {
    expect(visibleRange(0, 350, 100, 1000, 2)).toEqual({ first: 0, end: 6 });
    expect(visibleRange(99_650, 350, 100, 1000, 2)).toEqual({ first: 994, end: 1000 });
  });

  it('is empty for an empty list', () => {
    expect(visibleRange(0, 350, 100, 0, 2)).toEqual({ first: 0, end: 0 });
  });
});

describe('revealScroll', () => {
  it('keeps the scroll when the focused line is fully in view', () => {
    expect(revealScroll(420, 350, 100, 1000, 5)).toBe(420);
  });

  it('scrolls down only until the line is at the bottom edge', () => {
    // line 8 ends at 900; viewport 350 -> scroll 550
    expect(revealScroll(420, 350, 100, 1000, 8)).toBe(550);
  });

  it('scrolls up only until the line is at the top edge', () => {
    expect(revealScroll(420, 350, 100, 1000, 2)).toBe(200);
  });

  it('leaves a peek of the next line, like Android SmoothSpec (90 px)', () => {
    // line 8 ends at 900: 900 - 350 + 90 = 640
    expect(revealScroll(420, 350, 100, 1000, 8, 90)).toBe(640);
    // line 2 starts at 200: 200 - 90 = 110
    expect(revealScroll(420, 350, 100, 1000, 2, 90)).toBe(110);
    // never past the start
    expect(revealScroll(420, 350, 100, 1000, 0, 90)).toBe(0);
  });
});

describe('centerScroll', () => {
  it('puts the middle of the focused line in the middle of the viewport', () => {
    // line 10 spans 1000-1100, middle 1050; viewport 350 -> 875
    expect(centerScroll(350, 100, 60, 10)).toBe(875);
  });

  it('cannot scroll past the start or the end of the row', () => {
    expect(centerScroll(350, 100, 60, 0)).toBe(0);
    expect(centerScroll(350, 100, 60, 59)).toBe(5650);
  });
});

// 4 columns, 10 items: rows 0-3, 4-7, 8-9.
describe('moveIndex', () => {
  it('moves one cell, or one row up and down', () => {
    expect(moveIndex(5, 'left', 4, 10)).toBe(4);
    expect(moveIndex(5, 'right', 4, 10)).toBe(6);
    expect(moveIndex(5, 'up', 4, 10)).toBe(1);
    expect(moveIndex(5, 'down', 4, 10)).toBe(9);
  });

  it('leaves the grid (null) at its edges', () => {
    expect(moveIndex(4, 'left', 4, 10)).toBeNull();
    expect(moveIndex(7, 'right', 4, 10)).toBeNull();
    expect(moveIndex(9, 'right', 4, 10)).toBeNull();
    expect(moveIndex(2, 'up', 4, 10)).toBeNull();
    expect(moveIndex(8, 'down', 4, 10)).toBeNull();
  });

  it('goes to the last item when the row below is shorter', () => {
    expect(moveIndex(7, 'down', 4, 10)).toBe(9);
  });

  it('a row (one line of cards) moves left and right only', () => {
    expect(moveIndex(3, 'right', 60, 60)).toBe(4);
    expect(moveIndex(3, 'down', 60, 60)).toBeNull();
  });
});
