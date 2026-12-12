# T-073 Google sign-in by code (OAuth device flow)

**Status:** ready-for-agent  
**Issue:** #73  
**Milestone:** M10 Google Drive sync

## What to build

Port the device flow (`device/code`, `token`, refresh) with scope `drive.file`, through the service if CORS blocks; client id and secret from CI secrets, Drive hidden without them.

The refresh token (`rt`) is stored only encrypted through `secrets` from T-009, like Android `DriveSync.kt`: without a key, sign-in fails ("keystore") instead of storing the token in plain text.

## Acceptance criteria

- [ ] Sign-in works on the 55UR80 with the Android Google Cloud project.
- [ ] No credentials in the repository.

## Notes from T-017

- webOS 25 applies no CORS to the packaged app (measured on the 55UR80, T-017): Google endpoints work through `fetch` there. On webOS 4 this is unverified; `src/platform/http.ts` falls back to the JS service when `fetch` fails.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`DriveUi.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/DriveUi.kt)
- [`DriveSync.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/DriveSync.kt) (auth parts)
- [`docs/GOOGLE_DRIVE.md`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/docs/GOOGLE_DRIVE.md)

## Android tests to port

- None.

## Risks

Medium.

## Blocked by

- #17 (T-017) HTTP layer: browser first, service fallback
- #68 (T-068) Storage settings tile

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
