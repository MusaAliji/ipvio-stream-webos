# T-025 Playlist refresh plans and startup loading

**Status:** ready-for-agent  
**Issue:** #25  
**Milestone:** M2 Sources

## What to build

Port refresh plans without WorkManager: refresh on app start and while the app is open, following `PlaylistRefreshLogic` (planning decision: background refresh with the app closed is not possible).

## Acceptance criteria

- [ ] Refresh due at start runs once; a running app refreshes on schedule.
- [ ] Ported tests pass.

## Notes from T-019

- `load(url, { startup: true })` already waits `REFRESH_DELAY_MS` before the silent refresh when the stored list is on screen. Not ported: the read-ahead at start (`preread`), `refreshCacheOnly`, and the refresh plan cleanup in `remove`.

## Notes from T-024

- The edit window (`src/ui/playlist-edit-dialog.tsx`) has no refresh plan yet: port `RefreshEditor` (`PlaylistEditDialog.kt`) there, the `refresh` field of `PlaylistManageLogic.Draft` (`src/logic/playlist-manage-logic.ts`) and the refresh case of `PlaylistManageLogicTest` (`refreshPlanChangeIsDetected`); "Apply" then saves the plan and reschedules.
- The app does not load the saved playlist at start yet; closing the add screen already reloads it (`AddFlowLogic.shouldReloadAfterAddClosed` in `App.tsx`), and `hasList` in `App.tsx` is still false.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`PlaylistRefresh.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistRefresh.kt)
- [`PlaylistRefreshLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistRefreshLogic.kt)
- [`Updater.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Updater.kt)
- [`StartupLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/StartupLogic.kt)

## Android tests to port

- [`PlaylistRefreshLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/PlaylistRefreshLogicTest.kt)

## Risks

Low.

## Blocked by

- #19 (T-019) Playlist store and cache

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
