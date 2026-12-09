# T-082 webOS 4 and 6 compatibility pass

**Status:** ready-for-agent  
**Issue:** #82  
**Milestone:** M12 Parity audit and v1.0.0

## What to build

Run the full app in the webOS 4 and webOS 6 emulators, fix breakages, and confirm or raise the minimum webOS version (planning decision Q11).

## Acceptance criteria

- [ ] Decision on the minimum version recorded in an ADR and in appinfo / README.

## Notes from T-016

- Open `index.html#service` on the webOS 4 emulator: it must show "Node v0.12.2" (LG's documented value) and answer pings, proving the ES5 service runs on Node 0.12. Record the measured version in `docs/ARCHITECTURE.md` section 6.

## Android reference (1.4.8, pinned to `f4a0360`)

- None (webOS-only work).

## Android tests to port

- None.

## Risks

Medium.

## Blocked by

- #81 (T-081) Parity audit against Android 1.4.8

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
