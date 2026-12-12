# T-086 HTTP connect timeout

**Status:** ready-for-agent  
**Issue:** #111  
**Milestone:** M2 Sources

## What to build

Give the HTTP layer (`src/platform/http.ts`) a connect timeout next to its idle timeout, as OkHttp has on Android (`Net.kt`: `connectTimeout` and `readTimeout`). Today a request has only one timer, the idle timeout (`timeoutMs`), so a server that never answers (its packets are dropped) fails only after the full idle time: 120 s for the playlist. With backup servers (T-022) that is 120 s per request before the next server is tried; Android gives up after 20 s.

- `HttpRequest` gets a connect timeout: no answer head for this long fails the request. Default 10 s (Android `Net.base`).
- Both paths: `fetch` and the JS service (`service/http.js`, Node's socket connect).
- Callers use Android's values: the playlist store 20 s (`Net.withTimeouts(20, 120)`), the Xtream API as its Android client, the others the default.
- The failover (`withFailover`, `src/data/host-failover.ts`) then moves on after the connect timeout.

## Acceptance criteria

- [ ] A request to a host that drops packets fails after the connect timeout, not the idle timeout (Vitest with fake timers, and on the 55UR80).
- [ ] A slow server that answers its head in time still gets the full idle timeout for the body.
- [ ] With a backup server, the playlist loads from the backup about 20 s after the main server stops answering (55UR80, T-022 device steps 1–3).

## Notes from T-022

- Found in the T-022 device run on the 55UR80 (2026-12-12): main server a closed port whose packets the PC's firewall drops; the backup took over after 120 s for every request. Maintainer decision: a follow-up task, not part of T-022.
- Streams are not covered: the engines open them themselves (the TV's `<video>` gave up after about 80 s, mpegts.js after about 130 s). Look at the engines' own timeouts (hls.js and mpegts.js loader settings) as a separate question; Android's ExoPlayer uses its own `DefaultHttpDataSource` timeouts.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Net.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Net.kt)
- [`PlaylistStore.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistStore.kt) (`client`)

## Android tests to port

None.

## Risks

Low. A connect timeout that is too short fails slow but working servers; keep Android's values.

## Blocked by

- –

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
