# T-052 Menu and Customise home

**Status:** ready-for-agent  
**Issue:** #52  
**Milestone:** M6 Settings

## What to build

Port menu order / hide settings and the home block editor.

## Acceptance criteria

- [ ] Changes apply at once and persist.

## Notes from T-015

- Start-up resume of a movie or series (`General.resumeVod`): the `watchStore` entry of the last history item, started with `startMs: e.pos` (`src/data/watch.ts`).

## Android reference (1.4.8, pinned to `f4a0360`)

- [`MenuLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/MenuLogic.kt)
- [`HomeLayout.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/HomeLayout.kt)

## Android tests to port

- None.

## Risks

Low.

## Blocked by

- #50 (T-050) Settings hub, tabs and General
- #30 (T-030) Home screen

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
