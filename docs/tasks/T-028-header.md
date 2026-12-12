# T-028 Header bar

**Status:** ready-for-agent  
**Issue:** #28  
**Milestone:** M3 Main UI

## What to build

Port the header: search pill, bell, clock, playlist switch, profile button.

## Acceptance criteria

- [ ] Matches Android screenshots.
- [ ] Clock follows the TV time and 12/24 h setting.

## Notes from T-023

- The playlist choice per area is `createAreaSource(store)` (`src/logic/area-source.ts`, Android `AreaSource` and `LiveSource`, tab 3 = Live TV); names from `store.sourceNames`, only with more than one shown playlist.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Header.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Header.kt)

## Android tests to port

- None.

## Risks

Low.

## Blocked by

- #27 (T-027) Sidebar and menu rules

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
