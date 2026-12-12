# T-030 Home screen

**Status:** ready-for-agent  
**Issue:** #30  
**Milestone:** M3 Main UI

## What to build

Port Home: rotating billboard, home block builder, rows (Continue watching, Top 10 today, Because you watched, new episodes), sort rules.

## Acceptance criteria

- [ ] Matches Android screenshots with the same playlist.
- [ ] Billboard rotation timing equals Android.

## Notes from T-011

- Port the shared `Visuals.kt` pieces T-011 did not need: `EmptyState` (icon, title, text, optional action for an empty or failed area) and `screenEnter` (screen fade-in by motion level), into `src/ui/`. Cards, rows and grids are in `src/ui/cards.tsx` and `src/ui/virtual-grid.tsx` (`VirtualGrid`, `pad` for Android `contentPadding`).

## Notes from T-015

- "Continue watching" row: `watchStore(store, profile).entries()` (`src/data/watch.ts`), read when Home opens; play with `startMs: e.pos` (Android `onResume`), after T-032 through `WatchStore.target`. The menu key on a card calls `remove(itemId)`. Movie cards start at 0 (Android `onVod`).
- "Recently added": `RecentSortLogic.newestFirst` (`src/logic/recent-sort-logic.ts`) is ported with its test.

## Notes from T-023

- Home shows `store.merged.visible()`; Android `HomeScreen` filters by the area's playlist with `AreaSource.filter` (`src/logic/area-source.ts`).

## Android reference (1.4.8, pinned to `f4a0360`)

- [`HomeScreen.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/HomeScreen.kt)
- [`HomeParts.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/HomeParts.kt)
- [`HomeLayout.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/HomeLayout.kt)
- [`Billboard.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Billboard.kt)
- [`RecentSortLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/RecentSortLogic.kt)

## Android tests to port

- None.

## Risks

Medium: performance of many rows with posters.

## Blocked by

- #29 (T-029) Metadata core: TMDB, OMDb, matching, cache
- #15 (T-015) Playback positions and resume
- #27 (T-027) Sidebar and menu rules

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
