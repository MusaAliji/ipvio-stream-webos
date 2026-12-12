# T-026 Demo mode (try without a playlist)

**Status:** ready-for-agent  
**Issue:** #26  
**Milestone:** M2 Sources

## What to build

Port demo mode with its built-in sample content.

## Acceptance criteria

- [ ] Fresh install offers demo mode as on Android.

## Notes from T-024

- Add "Weiter ohne Playlist" ("Continue without playlist") to the add screen (`src/ui/add-playlist-screen.tsx`, the button row): shown instead of "Cancel" when no playlist exists; it clears the pending job and the error, enters demo mode and closes the screen (Android `AddPlaylistScreen.kt`).

## Android reference (1.4.8, pinned to `f4a0360`)

- [`DemoMode.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/DemoMode.kt)

## Android tests to port

- None.

## Risks

Low.

## Blocked by

- #19 (T-019) Playlist store and cache

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
