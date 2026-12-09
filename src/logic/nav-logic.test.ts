import { describe, expect, it } from 'vitest';
import {
  TAB_HOME,
  TAB_LIVE,
  TAB_SEARCH,
  back,
  exitNow,
  homeSignal,
  pushTop,
  screenOf,
  startNav,
  type Nav,
} from './nav-logic';

const detail = { kind: 'detail', id: 'm1' } as const;
const person = { kind: 'person', id: 'p1' } as const;
const req = { itemId: '1', startMs: 0, season: 0, episode: 0 };
const movie = { ...req, title: 'Movie', url: 'http://example.com/m.mp4', live: false };
const channel = { ...req, title: 'Channel', url: 'http://example.com/c.ts', live: true };

/** Every screen open at once, as MainActivity can have it. */
const full: Nav = {
  ...startNav(TAB_SEARCH),
  play: movie,
  top: person,
  trail: [detail],
  browse: {},
  cats: {},
  adding: true,
};

describe('screenOf (MainActivity.kt screen priority)', () => {
  it('Player > Person > Detail > Browse > Categories > AddPlaylist > BoomerHome > Search > Home', () => {
    const steps: [Partial<Nav>, string][] = [
      [{}, 'player'],
      [{ play: null }, 'person'],
      [{ play: null, top: detail }, 'detail'],
      [{ play: null, top: null }, 'browse'],
      [{ play: null, top: null, browse: null }, 'categories'],
      [{ play: null, top: null, browse: null, cats: null }, 'add'],
    ];
    for (const [patch, screen] of steps)
      expect(screenOf({ ...full, ...patch }, true, true)).toBe(screen);
    const idle = { ...full, play: null, top: null, browse: null, cats: null, adding: false };
    expect(screenOf(idle, true, true)).toBe('boomer');
    expect(screenOf(idle, false, true)).toBe('search');
    expect(screenOf({ ...idle, tab: TAB_HOME }, false, true)).toBe('home');
  });

  it('Search needs a loaded list, otherwise Home shows', () => {
    expect(screenOf(startNav(TAB_SEARCH), false, false)).toBe('home');
  });

  it('every other tab is the home screen', () => {
    expect(screenOf(startNav(TAB_LIVE), false, true)).toBe('home');
  });
});

/** Presses Back until the app would quit or Back is swallowed; returns the screens passed. */
function walk(n: Nav, canCancelAdd = true): string[] {
  const seen: string[] = [];
  for (let i = 0; i < 20; i++) {
    const s = screenOf(n, false, true);
    seen.push(s);
    const next = back(n, s, canCancelAdd);
    if (next === null || typeof next === 'string') return seen;
    n = next;
  }
  throw new Error('Back never reached the exit');
}

describe('back (screen level, as the Android BackHandlers)', () => {
  it('retraces Movie -> Person -> Movie, then the home screen, then quits', () => {
    let n = startNav(TAB_HOME);
    n = pushTop(n, detail);
    n = pushTop(n, person);
    n = pushTop(n, { kind: 'detail', id: 'm2' });
    expect(walk(n)).toEqual(['detail', 'person', 'detail', 'home']);
  });

  it('a live player returns to Live TV, then Home, then quits', () => {
    const live = { ...startNav(TAB_HOME), play: channel };
    expect(walk(live)).toEqual(['player', 'home', 'home']);
    const n = back(live, 'player', true);
    expect(typeof n === 'object' && n?.tab).toBe(TAB_LIVE);
  });

  it('a movie player returns to the detail page under it on the same tab', () => {
    const n = { ...pushTop(startNav(1), detail), play: movie };
    expect(walk(n)).toEqual(['player', 'detail', 'home', 'home']);
  });

  it('browse opened from categories goes back to the categories', () => {
    expect(walk({ ...startNav(1), browse: {}, cats: {} })).toEqual([
      'browse',
      'categories',
      'home',
      'home',
    ]);
  });

  it('Search goes back to Home', () => {
    expect(walk(startNav(TAB_SEARCH))).toEqual(['search', 'home']);
  });

  it('the add screen closes only when it can be cancelled, else Back quits', () => {
    expect(walk(startNav(TAB_HOME, true))).toEqual(['add', 'home']);
    expect(back(startNav(TAB_HOME, true), 'add', false)).toBe('exit');
  });

  it('Back on the home tab asks for the exit confirmation', () => {
    expect(back(startNav(TAB_HOME), 'home', true)).toBe('confirmExit');
  });

  it('Boomer mode swallows Back (never falls out of the app)', () => {
    expect(back(startNav(TAB_HOME), 'boomer', true)).toBeNull();
  });
});

describe('homeSignal (back in the app after the Home key)', () => {
  it('closes every page and returns to the home tab', () => {
    expect(homeSignal({ ...full, play: null, adding: false, tab: TAB_LIVE })).toEqual(
      startNav(TAB_HOME),
    );
  });

  it('keeps a running playback and the add screen as they are', () => {
    expect(homeSignal(full)).toBe(full);
    const adding = { ...full, play: null };
    expect(homeSignal(adding)).toBe(adding);
  });
});

describe('exitNow (confirm exit)', () => {
  it('quits at once when confirming is off', () => {
    expect(exitNow(false, 10000, 0)).toBe(true);
  });

  it('quits on the second Back within 2.5 s', () => {
    expect(exitNow(true, 10000, 0)).toBe(false);
    expect(exitNow(true, 12499, 10000)).toBe(true);
    expect(exitNow(true, 12500, 10000)).toBe(false);
  });
});
