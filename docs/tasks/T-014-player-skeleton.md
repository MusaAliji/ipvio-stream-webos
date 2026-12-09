# T-014 Player screen skeleton with basic controls

**Status:** ready-for-agent  
**Issue:** #14  
**Milestone:** M1 Playback

## What to build

Fullscreen player screen on top of T-013: play/pause, seek, back, loading and error states, aspect ratio and zoom (`AspectLogic`). The full OSD comes in M5.

## Acceptance criteria

- [ ] A test URL list plays live and VOD from a debug screen.
- [ ] Aspect modes equal Android.
- [ ] Back returns to the previous screen and releases the decoder.
- [ ] Hiding the app (Home key, app switch) pauses playback (`onVisibility`, from T-010).

## Notes from T-010

- Pause when the app is hidden: subscribe to `onVisibility` (`src/platform/lifecycle.ts`) and pause on `hidden` (Android pauses in `onStop`). The shell keeps the player open across a relaunch (`homeSignal`).
- Back: register the player's Back with `useBack` (`src/ui/back.ts`); leaving calls `closePlayer` (`src/logic/nav-logic.ts`), which lands on Live TV for live and catch-up.

## Notes from T-013

- Play through `createPlayer(stage, callbacks)` (`src/player/player.ts`); controls and tracks go to `player.current()`, which changes on every reconnect. `release()` on leaving frees the decoder.
- Messages as Android `PlayerScreen.kt`: `onRetry("error", n, max)` = "Verbindung unterbrochen – neuer Versuch (n/3)" or "(n)" for live; `"stuck"` = "Verbindung hängt – neuer Versuch (n/2)" or "(n)"; `"ended"` = "Stream beendet – verbinde neu …"; `"online"` = "Verbindung wieder da – lade neu …". `onFail` shows `playbackErrorText` (`src/logic/player-logic.ts`) plus "Zurück mit der Zurück-Taste." unless T-046 switches source.
- Resume after standby (Android `ON_RESUME`): if the player failed while hidden, call `load` again (fresh retry count); for live, a reload starts at the live edge.
- Run the T-013 device test steps (`docs/tasks/T-013-player-engine.md`) with the debug screen.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`PlayerScreen.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerScreen.kt)
- [`PlayerControls.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerControls.kt)
- [`AspectLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/AspectLogic.kt)

## Android tests to port

- [`AspectLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/AspectLogicTest.kt)

## Risks

Medium.

## Blocked by

- #13 (T-013) Player engine interface and implementations
- #10 (T-010) App shell, screen routing and webOS lifecycle

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
