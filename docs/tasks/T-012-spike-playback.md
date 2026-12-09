# T-012 Spike: playback capability matrix on the 55UR80

**Status:** ready-for-human  
**Issue:** #12  
**Milestone:** M1 Playback

## What to build

Measure on the real TV, for native `<video>` and for hls.js / mpegts.js / dash.js: raw MPEG-TS live (Xtream `.ts`), HLS live and VOD, DASH, MP4 and MKV VOD, AC3 / E-AC3 / DTS audio, HEVC and HDR, audio and subtitle track listing and switching (`audioTracks`, `textTracks`), catch-up URLs, start time, zapping time, memory. Also test: MSE audio `timestampOffset` for audio delay, two `<video>` elements at once, behaviour behind HTTP redirects. Repeat the key cases in the webOS 4 emulator.

## Acceptance criteria

- [ ] `docs/spikes/playback.md` with a format × engine matrix and the chosen engine per format.
- [ ] Decision recorded for audio delay (T-045) and dual view (T-080).
- [ ] Test streams documented (public test streams, no private provider links).

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Playback.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Playback.kt)
- [`PlayerScreen.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerScreen.kt)
- [`PlayerNet.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerNet.kt)
- [`SoftAudio.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/SoftAudio.kt)
- [`PlayerSync.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerSync.kt)
- [`DualView.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/DualView.kt)

## Android tests to port

- [`Media3ContractTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/Media3ContractTest.kt) (read for expectations only)

## Risks

High: every player task depends on this result.

## Why ready-for-human

Needs a person at the TV to judge picture, sound, subtitle timing and zapping on real streams, and access to real provider streams.

## Blocked by

- #1 (T-001) Project scaffold: Vite, TypeScript, Preact, packaging

## Agent part (branch `feat/T-012-playback-probe`)

The measurements need a person at the TV; the agent built the tools and the
document to fill.

- Maintainer approved (2026-12-09) hls.js, mpegts.js and dash.js as pinned
  devDependencies for the spike: `hls.js` 1.7.5 (Apache-2.0), `mpegts.js`
  1.8.2 (Apache-2.0), `dashjs` 5.3.0 (BSD-3-Clause). They ship in the `.ipk`
  (lazy chunks, loaded only by the probe); licences in `THIRD_PARTY_NOTICES.md`
  and `licenses/`.
- Probe page `index.html#playback` (`src/ui/playback-page.tsx`), test streams
  and the parser for the maintainer's own streams (`src/ui/playback-streams.ts`,
  tested). How to use it: `docs/spikes/playback.md`.
- `docs/spikes/playback.md`: procedure, public test streams, the empty
  format × engine and feature matrices, codec table with the desktop baseline,
  PC findings, and the open decisions (engine per format, audio delay, dual view).

Acceptance criteria status: the document and the test streams exist; the
matrix, the chosen engine per format and the two decisions wait for the TV
results.

## Test results

- PC: typecheck, lint, Vitest (23 files, 262 tests), `npm run package` pass; after merging `dev` (T-011): 26 files, 282 tests, and the 9 headless cases pass again.
  `.ipk` 1.52 MB → 2.09 MB.
- Headless desktop Chrome 158 on the built bundle from `file://` (DevTools
  protocol, scratch script): 9/9 cases play: native MP4, native http → https
  redirect, hls.js HLS VOD with track listing and an audio offset shift,
  mpegts.js raw TS with an audio offset shift, dash.js two-audio VOD with track
  switching, dash.js four-subtitle VOD with subtitle switching, dash.js live,
  hls.js live, hls.js HLS with the second player on the same stream (hls.js
  transmux worker from `file://`). Capabilities lists
  all codecs and engines.
- 55UR80 (2026-12-09, maintainer): the probe page loads and plays streams (build `c1a9f75`). Per-format, per-engine results not recorded yet: the matrix in `docs/spikes/playback.md` is still open.
- webOS 4 emulator: **not run**.

## Device test steps (55UR80)

1. `npm run deploy`, then `ares-inspect -d lgtv com.ipvio.stream.webos --open`
   and run `location.hash = '#playback'; location.reload()` in the console.
2. Optional: save your own provider streams as shown in
   `docs/spikes/playback.md` (Xtream `.ts` live, HLS live, catch-up, a DTS file).
3. Press **Capabilities** and copy the lines into the codec table.
4. For each row of the matrix, choose the engine, start the stream, and note
   whether it plays, the "first playing" time, picture and sound quality, and
   any error lines.
5. On multi-track streams, press **Next audio** / **Next subs** and note whether
   the track changes and whether subtitles are in sync.
6. With an MSE engine playing, press **Audio +100 ms** several times and listen
   whether lip sync moves after a few seconds; note whether the offset shown
   under "SourceBuffers" stays.
7. Zap with channel up/down ten times per engine; note the start times and the
   JS heap before and after.
8. Press **2nd player** with a stream playing; note whether both play.
9. Repeat the key cases in the webOS 4 emulator (table in the spike document).
10. Fill the "Chosen" column and the three decisions in `docs/spikes/playback.md`.
