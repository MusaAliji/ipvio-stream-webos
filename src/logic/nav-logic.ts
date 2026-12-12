/**
 * Screen routing of the app shell, ported from `AppContent` in Android
 * `MainActivity.kt`: which screen is shown (a fixed priority, not a router),
 * the detail back stack, and what Back does at screen level.
 *
 * Pure state rules; the shell (`src/app/App.tsx`) holds the state and the
 * screens call these when they leave.
 */

/** Tab ids of the sidebar used here (Android `MenuLogic`). */
export const TAB_HOME = 0;
export const TAB_LIVE = 3;
export const TAB_SEARCH = 4;
export const TAB_SETTINGS = 5;

/** Back twice within this time on the home screen quits (Android `HomeScreen.kt`). */
export const EXIT_CONFIRM_MS = 2500;

export type Screen =
  'player' | 'person' | 'detail' | 'browse' | 'categories' | 'add' | 'boomer' | 'search' | 'home';

/** A detail or person page; the item itself joins with the detail screen (T-032). */
export interface TopPage {
  kind: 'detail' | 'person';
  id: string;
}

/**
 * What plays (Android `PlayReq`, as far as the player uses it). TMDB id,
 * variants, note and catch-up join with their tasks.
 */
export interface PlayReq {
  title: string;
  url: string;
  /** Item id (the series id for an episode): the key of "Continue watching". */
  itemId: string;
  /** Live or catch-up (Android `p.live || p.archive != null`). */
  live: boolean;
  /** Resume position in ms (0 = from the start). */
  startMs: number;
  /** Episode of a series; 0, 0 for a movie or channel. */
  season: number;
  episode: number;
}

/** The screen state of `AppContent`. */
export interface Nav {
  play: PlayReq | null;
  /** Top detail or person page, with the pages under it in [trail]. */
  top: TopPage | null;
  trail: TopPage[];
  /** `BrowseState`, joins with the browse screen (T-031). */
  browse: object | null;
  /** `CatReq`, joins with the categories screen (T-034). */
  cats: object | null;
  adding: boolean;
  tab: number;
}

/** State at the app start on [tab] (Android `SettingsLogic.resolveStartTab`, T-052). */
export function startNav(tab: number, adding = false): Nav {
  return { play: null, top: null, trail: [], browse: null, cats: null, adding, tab };
}

/** The screen shown for [n]: the first that applies, in Android's order. */
export function screenOf(n: Nav, boomer: boolean, hasList: boolean): Screen {
  if (n.play) return 'player';
  if (n.top) return n.top.kind;
  if (n.browse) return 'browse';
  if (n.cats) return 'categories';
  if (n.adding) return 'add';
  if (boomer) return 'boomer';
  if (n.tab === TAB_SEARCH && hasList) return 'search';
  return 'home';
}

/** Opens a detail or person page over the current one (Android `pushTop`). */
export function pushTop(n: Nav, page: TopPage): Nav {
  return { ...n, top: page, trail: n.top ? [...n.trail, n.top] : n.trail };
}

/** Closes the player; live and catch-up land in Live TV on the last channel. */
export function closePlayer(n: Nav): Nav {
  return { ...n, play: null, tab: n.play?.live ? TAB_LIVE : n.tab };
}

/**
 * Back that leaves [screen] (its outermost BackHandler: focus in the sidebar on
 * Home and Search, in the pills on Categories, in the filters on Browse; the
 * inner levels belong to the screens). Returns the new state, `'exit'` to quit
 * at once, `'confirmExit'` to quit as "Confirm exit" says ([exitNow]), or
 * `null` when Back is swallowed.
 */
export function back(
  n: Nav,
  screen: Screen,
  canCancelAdd: boolean,
): Nav | 'exit' | 'confirmExit' | null {
  switch (screen) {
    case 'player':
      return closePlayer(n);
    case 'person':
    case 'detail':
      return { ...n, top: n.trail[n.trail.length - 1] ?? null, trail: n.trail.slice(0, -1) };
    case 'browse':
      return { ...n, browse: null };
    case 'categories':
      return { ...n, cats: null };
    case 'add':
      // No BackHandler when nothing is loaded: Android's default Back quits.
      return canCancelAdd ? { ...n, adding: false } : 'exit';
    case 'boomer':
      return null;
    case 'search':
    case 'home':
      return n.tab !== TAB_HOME ? { ...n, tab: TAB_HOME } : 'confirmExit';
  }
}

/**
 * Back in the app after the Home key (Android `AppNav.homeSignal`): to the home
 * screen. A running playback and the add screen stay as they are.
 */
export function homeSignal(n: Nav): Nav {
  if (n.play || n.adding) return n;
  return { ...n, top: null, trail: [], browse: null, cats: null, tab: TAB_HOME };
}

/**
 * Whether Back on the home screen quits now: at once without "Confirm exit",
 * otherwise only within [EXIT_CONFIRM_MS] of the last Back ([lastBack], ms).
 */
export function exitNow(confirmExit: boolean, now: number, lastBack: number): boolean {
  return !confirmExit || now - lastBack < EXIT_CONFIRM_MS;
}
