# T-014 Player screen skeleton with basic controls

**Status:** in review (branch `feat/T-014-player-skeleton`)  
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

## Decisions (maintainer, 2026-12-09)

- Scope approved as proposed: a skeleton. Left/Right seek 10 s at once (no scrub batching, no hold speed-up); a minimal bar with Play/Pause, Aspect and a time line. The configurable seek step, scrub preview and turbo, digit jumps, zapping and the full OSD stay with T-041/T-042.
- `PlayReq` gets `title` and `url`; `General` reads the existing `aspect` key (read only). The dev placeholder lists the T-012 test streams (plus `dev_playback_streams`) instead of the "Play live"/"Play movie" buttons.

## What was built

- `src/logic/aspect-logic.ts`: `AspectLogic.box` and `sameShape` (ported with `AspectLogicTest`), `ASPECT_NAMES` (Android `General.ASPECT_NAMES`) and `area`, the video area per mode from `PlayerScreen.kt`. Fit, crop and stretch go through `box` once the ratio is known; zoom 115 % / 133 % enlarge the screen area with the video fitted; 4:3 is a full-height 4:3 area with the video stretched. Before the ratio is known, the `<video>` fits, covers or fills (Android FIT, ZOOM, FILL) via `object-fit`.
- `src/logic/retry-logic.ts`: `RetryLogic.message`, the reconnect messages of `PlayerScreen.kt`. `RetryReason` moved here from `player.ts` (re-exported).
- `src/ui/player-screen.tsx` and `.css`:
  - One stage for the engine's `<video>`, sized by `AspectLogic.area` from the video's `videoWidth`/`videoHeight`.
  - A spinner (accent 2) while loading or buffering without a message.
  - A message box with the retry texts and, on failure, `playbackErrorText` plus "Go back with the Back key.".
  - A centre flash (0.9 s) for play/pause, the seek target and the aspect mode. Crop or stretch on a 16:9 picture adds "The picture already has the shape of the TV".
  - A bottom bar with title, time line, Play/Pause and Aspect (option popup), hidden after 4 s without a key while playing or live.
- Keys:
  - VOD: OK toggles play (on pause the bar shows; OK within 1.5 s after a seek only plays). Left/Right and FF/Rewind seek 10 s, clamped to duration − 1 s. Up/Down/Menu show the bar.
  - Live: OK/Menu show the bar.
  - Play and Pause media keys always work. Held keys do nothing (`shortcut:`, T-041).
- Back closes the bar (or the popup). Otherwise the shell's `closePlayer` unmounts the screen, which calls `release()`; no `<video>` is left.
- Lifecycle (Android ON_PAUSE/ON_RESUME):
  - Hidden pauses, and blocks any reconnect from playing.
  - Shown again plays on if it was playing.
  - A failed stream reloads at its position with a fresh retry count.
  - Live always reloads, since the engine interface has no "seek to the live edge" (Android `seekToDefaultPosition`).
- A user pause survives a reconnect: the fresh `<video>` autoplays and is paused on ready, like ExoPlayer `playWhenReady`.
- `src/data/general.ts`: `aspect` (`ipvio_general`, clamped 0–5) goes through `App` to the player's start mode.
- `src/app/placeholder.tsx`: the test stream row. The T-010 "hidden: pause" log is gone, since the player now pauses for real.

## Review (two-axis, this session)

- Fixed:
  - A reconnect (or the first load) while the app was hidden played in the background. Hidden now pauses on ready, like Android's cleared `playWhenReady`.
  - FF/Rewind while the aspect popup was open closed the bar under the popup; these keys are ignored there now.
  - Held media keys repeated seeks. Held keys are now ignored (Android ignores repeats except for Left/Right fast seeking).
  - The failure text was translated twice. The message is now kept as German keys and translated at display.
  - The reconnect message moved to `RetryLogic.message`, with a test. One `engine()` helper for the current engine.
  - Found on the 55UR80: `document.hidden` is always false on webOS 23, so `onVisibility` now reads `visibilityState` (see Test results).
- Not changed:
  - The key handling stays in the screen. It grows with T-041/T-042, which should move it into a logic function once the full key table is ported.
  - Aspect modes stay bare indexes, because the saved value is the index; their names are in `ASPECT_NAMES`.
  - Live resume reloads instead of seeking to the live edge (see Lifecycle); PARITY entry, maintainer decision 2026-12-09.
  - A resume after an error that is still waiting for its retry plays on instead of reloading; the pending retry reconnects.
  - `App` gets `aspect` as its own prop beside `confirmExit`.

## Test results

- PC: typecheck, lint, Vitest (33 files, 343 tests), `npm run package` pass.
- Headless desktop Chrome 158 on the built bundle from `file://` (1920 × 1080, keys sent through the DevTools protocol): 26/26 pass.
  - HLS VOD plays from the dev list. Right seeks +10 s. OK pauses with the bar; Back closes the bar; OK plays.
  - The aspect popup opens. Zoom 133 % gives a 2553 × 1436 area. Crop on 16:9 shows the same-shape hint.
  - Hidden pauses, shown plays on. Hidden during the first load stays paused, then plays when shown.
  - Back leaves with no `<video>` left.
  - HLS live plays. OK shows the bar and keeps playing; the bar hides after 4 s; Back lands on Live TV.
  - A 404 link shows "Connection lost – retrying (1/3)" to "(3/3)", then "Playback not possible.  Go back with the Back key."; Back leaves.
- 55UR80 (webOS 23, 2026-12-09), driven by the agent through `ares-inspect` (keys sent through the DevTools protocol, state read from the page):
  - The same scripted pass as on the PC, without the 404 stream (your `dev_playback_streams` was left untouched): 23/23 pass. HLS VOD and HLS live play; seek, pause/bar/Back, the aspect popup, Zoom 133 % (2553 × 1436) and the crop hint work. The simulated hide pauses, and the simulated show plays on.
  - A real app switch (`ares-launch com.webos.app.home`, then relaunching the app) found a bug: on webOS 23, `document.hidden` stays `false` while `visibilityState` is `"hidden"` (and `webkitHidden` is `true`). The player's pause never ran; webOS paused and resumed the video by itself. `onVisibility` (`src/platform/lifecycle.ts`) now reads `visibilityState`. After the fix, our handler calls `pause()` when the app goes away and `play()` on return; the player stays open (`webOSRelaunch`).
  - Opening a stream and leaving with Back, 10 times: it played every time, and no `<video>` was left after each Back.
- Maintainer on the 55UR80 (2026-12-09): the aspect modes look right (step 3), and the real Home key on the remote pauses and resumes (step 4).
- Not run on the device: network unplug (step 7), FF/Rewind on a standard remote, the maintainer's own live `.ts`, and the T-013 device steps.
- Emulator: **not run**.

## Device test steps (55UR80)

1. Run `npm run deploy` and open the app. The second row of the dev screen lists the test streams.
2. Play "VOD: HLS TS Big Buck Bunny": a spinner, then the video.
   - Right/Left: +/−10 s, with the target time.
   - OK pauses and shows the bar; OK on the play button plays.
   - Rewind/FF (standard remote): ±10 s.
3. Bar → Aspect: try every mode (fit bars, crop fills, stretch, zoom 115/133, 4:3), with a 4:3 or cinema stream if you have one. On a 16:9 stream, Crop and Stretch show the same-shape hint.
4. Press Home while playing, then reopen the app: it stays paused while away and plays on when back.
5. Back closes the bar, then the player, back to the dev screen. Repeat steps 2 and 5 ten times; playback must start every time (decoder released).
6. Play "Live: HLS live (Unified)", and your own live `.ts` from `dev_playback_streams`. OK shows the bar; Back lands on Live TV (tab 3).
7. Unplug the network while a VOD plays: "Connection lost – retrying (n/3)" appears, then the error with the Back hint. Plug it back in before the third retry: it plays on.
8. Run the T-013 device steps (`docs/tasks/T-013-player-engine.md`) with this screen.
