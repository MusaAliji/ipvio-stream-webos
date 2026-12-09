# T-013 Player engine interface and implementations

**Status:** in review (branch `feat/T-013-player-engine`)  
**Issue:** #13  
**Milestone:** M1 Playback

## What to build

Define one `PlayerEngine` interface (load, play, pause, seek, tracks, events, stats, release) and implement the engines chosen in T-012 (native, hls.js, mpegts.js, dash.js). Port the error and retry policy (custom LoadErrorPolicy, cross-protocol redirects), reconnect on network change, and the pure logic in `PlaybackLogic` and `PlayerLogic`.

## Acceptance criteria

- [x] Engine selection follows the T-012 matrix. Provisional table (maintainer, 2026-12-09) while the matrix is open; the one place to change it is `src/player/select.ts`.
- [x] Ported tests pass.
- [x] A stream that fails mid-play retries with the same policy as Android (counts and pauses of `PlayerScreen.kt`; loader pauses and the missing HTTP status of native and DASH differ, see `docs/PARITY.md`).
- [x] Only one engine instance holds the decoder at a time.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Playback.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Playback.kt)
- [`PlaybackLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaybackLogic.kt)
- [`PlayerLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerLogic.kt)
- [`PlayerNet.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerNet.kt)
- [`PlayerTech.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerTech.kt)

## Android tests to port

- [`PlaybackLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/PlaybackLogicTest.kt)
- [`PlayerLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/PlayerLogicTest.kt)
- [`PlayerBufferTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/PlayerBufferTest.kt)

## Risks

High.

## Blocked by

- #12 (T-012) Spike: playback capability matrix on the 55UR80

## Decisions (maintainer, 2026-12-09)

- Engine selection: a provisional table until the T-012 matrix is filled. Native for every format, dash.js for `.mpd`, mpegts.js for `.ts`. Links without an extension go to native; hls.js is built but not selected. ADR 0008 stays proposed.
- hls.js 1.7.5, mpegts.js 1.8.2 and dashjs 5.3.0 move from devDependencies to dependencies (same versions); dash.js stays its prebuilt ES5 script.
- Native `<video>` reports no HTTP status: every native error is retried as a network error, with a PARITY entry. dash.js's errors carry no status either and are handled the same way. Errors an engine reports as an unsupported codec (dash.js 23 / 35, mpegts.js `CodecUnsupported`, hls.js incompatible codecs) count as decoder errors and are not retried, as on Android.

## What was built

- `src/logic/playback-logic.ts` (`PlaybackLogic.kt`), `src/logic/player-logic.ts` (`PlayerLogic.kt`), `src/logic/buffer-logic.ts` (`BufferLogic.byteLimit` from `Round17Logic.kt`), each with the ported Android tests.
- `src/logic/retry-logic.ts`: the rules of `PlayerScreen.kt` as pure functions. Error retry: 3 (VOD, catch-up) or 50 (live) times, pause 1.5 s × n up to 15 s, none for 401/403/404/410/451 or a decoder error. The 5 s watchdog: more than 15 s (live) or 30 s of buffering reconnects, live without limit, otherwise twice. Live-end reconnect: after 800 ms, up to 30 times.
- `src/player/`: `engine.ts` (interface; "load" is the engine factory, which creates an engine for one stream, and `Player.load` on top, because an engine is thrown away after each stream), `select.ts`, `video.ts` (fresh `<video>` per stream, element events, tracks, stats), `native.ts`, `hls.ts` (6 attempts, `shouldRetry` like `IptvRetryRules`, 10 s to first byte), `mpegts.ts`, `dash.ts` (6 attempts, 1 s apart), `engines.ts` (lazy loading), `player.ts` (`createPlayer`). `src/platform/network.ts` (`online` event).
- Cross-protocol redirects: nothing to port; `<video>`, `fetch` and XHR follow http ↔ https redirects by themselves (the http → https case was checked in T-012).
- The probe page loads dash.js through `src/player/dash.ts`; otherwise it is unchanged, since it is still the T-012 measuring tool.

Left to later tasks (notes added there): retry and error messages and resume after standby (T-014), the audio-track fallback on a decoder error and `langLabel` (T-043), switching to another variant, dead links and stutter (T-046), tech info (T-048), buffer levels (T-053). The `pickVariant` assertion of `PlaybackLogicTest` waits for the `Models.kt` port; the other 8 `PlaybackLogicTest`/`SegLogicTest` cases and all of `PlayerLogicTest` and `PlayerBufferTest` are ported.

## Review (two-axis, this session)

- Fixed:
  - The decoder codes: Android's fourth code is `DECODING_FORMAT_EXCEEDS_CAPABILITIES` = 4004, checked in the Media3 1.8.0 jar. The code had 4006 (`DECODING_RESOURCES_RECLAIMED`).
  - The live-end counter now resets for each new stream, as Android's `liveEnds = 0` per URL does.
  - A resumed VOD that fails before its first frame now retries at the resume position, not at 0.
  - Named limits replace the repeated numbers 3 and 2.
  - The comments say "variant" instead of "source" (GLOSSARY).
- Not changed:
  - `epgSane` reads the clock as Android does.
  - The four engines share their `<video>` setup through `video.ts` and still repeat a 3-line release.
  - The `online` event fires only on an offline → online change, while Android's `onAvailable` also fires on a network switch. Device step 3 checks this; the `shortcut:` comment is in `network.ts`.

## Test results

- PC: typecheck, lint, Vitest (32 files, 333 tests), `npm run package` pass.
- Headless desktop Chrome 158 on the Vite dev server (not the built bundle): native MP4 (https and http), hls.js HLS VOD (TS, audio and subtitle tracks listed) and live, mpegts.js raw TS, dash.js DASH VOD (two audio tracks) and live all play; one `<video>` while playing, none after release. With 404 links, hls.js and mpegts.js report status 404 and do not retry; native reports MediaError 4. `createPlayer`: three overlapping loads never had more than one `<video>`; a native 404 retried at about 1.5, 3 and 4.5 s, then failed; a mpegts.js 404 failed at once.
- Not run: the built legacy bundle on Chromium 53, the 55UR80 and the webOS 4 emulator. No screen uses the player yet, so the built app cannot reach it; the device steps below run with T-014's debug screen.

## Device test steps (55UR80, with the T-014 debug screen)

1. Play one stream per engine (MP4 → native, `.mpd` → dash.js, `.ts` → mpegts.js, `.m3u8` → native): picture and sound; one `<video>` element (`document.querySelectorAll('video').length` in `ares-inspect`).
2. Zap between a `.ts` and an `.mpd` stream ten times quickly: never two `<video>` elements and no decoder error.
3. Unplug the network (or turn Wi-Fi off) during a live `.ts` stream: retries appear. Plug it back in: playback returns within seconds. This checks that webOS fires `online`.
4. A provider stream with a wrong password (401/403): through mpegts.js it fails at once; a native link retries 3 times first (PARITY).
