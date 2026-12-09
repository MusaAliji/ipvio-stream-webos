# T-041 Player controls and OSD parity

**Status:** ready-for-agent  
**Issue:** #41  
**Milestone:** M5 Full player (v0.1.0)

## What to build

Port the full OSD and panels: seek with configurable steps, digits jump to 0–90 %, panels, player icons and theme.

## Acceptance criteria

- [ ] Matches Android screenshots.
- [ ] Key behaviour equals README "Good to know: remote control".

## Notes from T-014

- The skeleton is `src/ui/player-screen.tsx`: keys in `keys.current`, a minimal bar (`RoundButton` = `PRoundButton`, title, time line), the centre flash, aspect popup. Replace the bar with the full OSD and move the key table into a logic function.
- To port: `stepSeek`/`repeatSeek` (jumps collected, executed after a pause, OK confirms, `ScrubCard`), turbo on a held Left/Right (held keys are ignored now, `shortcut:`), the `seek_step` setting (fixed 10 s now, `STEP_SEC`), digits 0–9 jump to 0–90 %, `handleBack` order (scrub, panel, bar, …), Down in the bar hides it, the Aspect entry in the menu panel (`Panel.ASPECT`, label without " (…)").

## Notes from T-015

- Right presses in quick succession lose steps on the TV (20 presses 0.9 s apart moved about 12 steps on "HLS TS Big Buck Bunny"); likely the TV's own HLS player reports the old position until a seek lands, and the T-014 seek starts from `position()` (unverified). Android avoids this with its scrub target (T-041). Batch the presses into a target like Android's `stepSeek`/`scrubTarget` instead of seeking from `position()` on every press.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`PlayerControls.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerControls.kt)
- [`PlayerPanels.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerPanels.kt)
- [`PlayerTheme.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerTheme.kt)
- [`PlayerIcons.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerIcons.kt)

## Android tests to port

- None.

## Risks

Low.

## Blocked by

- #14 (T-014) Player screen skeleton with basic controls

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
