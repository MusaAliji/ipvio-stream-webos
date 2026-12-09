# Spike: playback capability matrix (T-012)

**Status:** probe ready and confirmed running on the 55UR80 (maintainer, 2026-12-09); TV measurements open. Cells marked `?` are filled in
from the 55UR80 (webOS 23) and the webOS 4 emulator. ADR 0008 stays
"proposed" until then.

The question: for each stream format, which engine plays it on the TV
(native `<video>`, hls.js, mpegts.js, dash.js), and what does each engine give
us for tracks, audio delay, start and zapping time, and memory. The answer
picks the engine per format for T-013 and decides audio delay (T-045) and dual
view (T-080).

## The probe

A dev page in the app, `index.html#playback` (`src/ui/playback-page.tsx`).

1. `npm run deploy` (installs and launches on `lgtv`).
2. `ares-inspect -d lgtv com.ipvio.stream.webos --open`, then in the console:
   `location.hash = '#playback'; location.reload()`.
3. Optional, own provider streams (Xtream `.ts` live, catch-up, DTS, redirects).
   In the same console:

   ```js
   localStorage.setItem('dev_playback_streams', JSON.stringify([
     { name: 'Xtream live', url: 'http://HOST/live/USER/PASS/ID.ts', live: true },
     { name: 'Xtream HLS live', url: 'http://HOST/live/USER/PASS/ID.m3u8', live: true },
     { name: 'Catch-up', url: 'http://HOST/timeshift/USER/PASS/60/2026-12-09:20-00/ID.ts' },
   ])); location.reload();
   ```

   They are listed above the public streams. They stay on the TV only; never
   put provider links in the repository, an issue or a PR.

Controls (remote or Magic Remote pointer):

- **Engine row:** native / hls.js / mpegts.js / dash.js, used by the next stream started.
- **Stream list:** OK starts the stream with the chosen engine. **Channel up/down** zaps to the next / previous stream (zapping time).
- **Stop**, **Next audio**, **Next subs** (cycles through the tracks, then off).
- **Audio −100 ms / +100 ms:** shifts `timestampOffset` of the engine's audio SourceBuffer (MSE engines only). Newly appended audio moves; listen whether lip sync changes after the buffer ahead has played out, and watch whether the offset shown stays (the engine may reset it).
- **2nd player:** plays the stream that is playing again, muted, in a small second `<video>` with the same engine, so a failure means a decoder limit rather than a format the engine cannot play. Its size, position and state show in the info panel. Mixing engines (native + MSE) is left to T-077.
- **Capabilities:** `canPlayType` and `MediaSource.isTypeSupported` for the codecs below, the `audioTracks` API, the HDR media query, engine versions, MSE support, user agent.

The info panel shows: start time (`loadedmetadata` and first `playing`,
measured from the OK or channel key, so a zap includes stopping the previous
engine), resolution, position, buffer end,
`readyState`, total and dropped frames, JS heap, the track lists with the
selected index, the live SourceBuffers with their `timestampOffset`, and the
last engine errors.

How to read the numbers:

- **Discard the first start per engine:** it includes loading the engine's code.
- **Memory:** `performance.memory` is coarse in Chromium (rounded, updated
  rarely) and covers only the JS heap, not MSE buffers or decoders. For the
  zap test use the `ares-inspect` DevTools (Memory panel, Performance
  monitor) and, if the installed ares-cli has it, its resource monitor
  (`ares-device --help`).
- **Audio ±100 ms:** a new offset leaves a gap or an overlap where new audio
  meets the audio already buffered. An engine may stall, skip or refetch
  there; that is not yet proof that audio delay fails. Wait a few seconds,
  or seek, before judging.
- **hls.js** runs its transmuxer in a Web Worker (`hls.worker.js`, shipped
  unchanged). If the worker cannot start from `file://` on the TV, hls.js
  falls back to the main thread, which costs zapping time and frames; check
  for a worker under Sources / Threads in `ares-inspect`.

Each stream gets a fresh `<video>` element: dash.js leaves its text tracks on
the element, and a stream started on the same element after dash.js stayed
paused (PC finding, see below).

## Test streams

Public streams only, all in `src/ui/playback-streams.ts`; checked reachable on 2026-12-09.

| Name in the probe | Format | Covers |
|---|---|---|
| HLS TS bipbop (AAC/AC-3/E-AC-3, subs) | HLS VOD, MPEG-TS segments | alternate audio groups AAC / AC-3 / E-AC-3, WebVTT subtitles, CEA-608 |
| HLS fMP4 HEVC bipbop | HLS VOD, fMP4 | HEVC, alternate audio, subtitles |
| HLS HDR / Dolby Vision + Atmos | HLS VOD, fMP4 | HEVC HDR10 (PQ), Dolby Vision (`dvh1`), AC-3 / E-AC-3 |
| HLS TS Big Buck Bunny | HLS VOD, MPEG-TS | plain H.264 + AAC |
| HLS TS Big Buck Bunny (http) | same, plain HTTP | providers mostly use http |
| HLS live (Unified) | HLS live, fMP4 | live HLS |
| Raw MPEG-TS file (10 s) | one `.ts` file | stand-in for Xtream `.ts` (not live) |
| DASH VOD Big Buck Bunny | DASH VOD | H.264 + AAC |
| DASH 2 audio (en/it) | DASH VOD | audio track switching |
| DASH 4 subtitles | DASH VOD | TTML subtitles in MP4 |
| DASH live (livesim2) | DASH live | live DASH |
| MP4 H.264 | progressive MP4 | H.264 + AAC |
| MP4 HEVC | progressive MP4 | HEVC |
| MKV | progressive MKV | Matroska |
| Redirect http to https (MP4) | HTTP 301 to HTTPS | cross-protocol redirect |

Provider streams from step 3 are needed for what no public stream covers:
raw MPEG-TS **live**, catch-up, DTS audio, AC-3 / HEVC inside raw TS or
DASH, and redirects in front of HLS or TS (the public redirect is an MP4;
check a redirected playlist with relative segment URLs, the usual provider case).

## Format × engine matrix

`✓` plays, `✗` fails (note the error), `—` engine cannot handle the format.
Start = first `playing` in ms. Fill one table per device.

### 55UR80, webOS 23

| Format | native | hls.js | mpegts.js | dash.js | Chosen |
|---|---|---|---|---|---|
| Raw MPEG-TS live (Xtream `.ts`) | ? | — | ? | — | ? |
| Raw MPEG-TS file | ? | — | ? | — | ? |
| HLS live | ? | ? | — | — | ? |
| HLS VOD (TS segments) | ? | ? | — | — | ? |
| HLS VOD (fMP4, HEVC) | ? | ? | — | — | ? |
| DASH VOD | ? | — | — | ? | ? |
| DASH live | ? | — | — | ? | ? |
| MP4 VOD | ? | — | — | — | ? |
| MKV VOD | ? | — | — | — | ? |
| Catch-up URL | ? | ? | ? | — | ? |
| Behind a redirect (http → https) | ? | ? | ? | ? | — |

| Feature | native | hls.js | mpegts.js | dash.js |
|---|---|---|---|---|
| AC-3 audio | ? | ? | ? | ? |
| E-AC-3 audio | ? | ? | ? | ? |
| DTS audio | ? | ? | ? | ? |
| HEVC | ? | ? | ? | ? |
| HDR10 / Dolby Vision (picture judged by eye) | ? | ? | — | ? |
| Audio tracks listed / switchable | ? | ? | ? | ? |
| Subtitles listed / switchable / timing | ? | ? | ? | ? |
| Audio delay via `timestampOffset` audible | — | ? | ? | ? |
| Zapping time, channel up/down (ms) | ? | ? | ? | ? |
| JS heap after 10 zaps | ? | ? | ? | ? |
| Two `<video>` at once | ? | ? | ? | ? |

### webOS 4 emulator (Chromium 53)

Key cases only: raw MPEG-TS with mpegts.js, HLS with native and hls.js, DASH
with dash.js, MP4, Capabilities. The emulator has no hardware decoders, so it
answers "does the engine run on Chromium 53", not codec support.

| Case | Result |
|---|---|
| Page loads, Capabilities lists all three engines | ? |
| hls.js HLS VOD | ? |
| mpegts.js raw TS | ? |
| dash.js DASH VOD | ? |
| native MP4 | ? |

## Codec support (Capabilities)

| Type | 55UR80 canPlayType / MSE | webOS 4 emulator | Desktop Chrome 158 (PC baseline) |
|---|---|---|---|
| `video/mp4; codecs="avc1.640028"` | ? | ? | probably / true |
| `video/mp4; codecs="hvc1.1.6.L120.90"` | ? | ? | probably / true |
| `video/mp4; codecs="hvc1.2.4.L153.B0"` (HEVC Main 10) | ? | ? | probably / true |
| `video/mp4; codecs="dvh1.05.06"` (Dolby Vision) | ? | ? | "" / false |
| `audio/mp4; codecs="mp4a.40.2"` | ? | ? | probably / true |
| `audio/mp4; codecs="ac-3"` | ? | ? | "" / false |
| `audio/mp4; codecs="ec-3"` | ? | ? | "" / false |
| `audio/mp4; codecs="dtsc"` / `"dtse"` | ? | ? | "" / false |
| `video/mp2t` | ? | ? | "" / true |
| `application/vnd.apple.mpegurl` | ? | ? | maybe / false |
| `application/dash+xml` | ? | ? | "" / false |
| `video/x-matroska` | ? | ? | maybe / false |
| `audioTracks` API on `<video>` | ? | ? | no |
| HDR media query `(dynamic-range: high)` | ? | ? | false |

## PC findings (headless desktop Chrome, not the TV)

Built bundle from `file://`, 2026-12-09. These show the probe works; they say
nothing about the TV's decoders.

- All four engines play their formats: native MP4 and the http → https
  redirect, native HLS (Chrome 158 has it), hls.js HLS VOD and live, mpegts.js
  raw TS, dash.js DASH VOD (two audio, four subtitles) and live.
- **dash.js must not be bundled from its modern build.** Babel's object-rest
  helper plus the minifier broke `dashjs` 5.3.0's `dist/modern/esm` build
  (`TypeError: t.indexOf is not a function` in `MediaPlayer.initialize`); the
  unminified build worked. The probe ships the prebuilt ES5 build
  `dist/legacy/umd/dash.all.min.js` unchanged as a script, which plays. T-013
  must keep that (or fix the build) and should re-check on Chromium 53.
- **dash.js leaves state on its `<video>`:** its text tracks stay after
  `destroy()`, and the next stream on that element did not start. T-013:
  a fresh element per engine change, or a reset that is tested.
- **hls.js lists only the audio tracks of the current variant's group.** The
  bipbop stream's AC-3 / E-AC-3 groups belong to other variants; with no AC-3
  in desktop MSE they never appear. On the TV, check whether AC-3 variants
  show up as tracks or only via level switching.
- **mpegts.js has no track API.** Audio and subtitle switching for raw TS
  depends on the element's `audioTracks` (desktop Chrome: none). If the TV's
  native pipeline lists them for `.ts`, native wins for multi-audio TS.
- **`timestampOffset` on the audio SourceBuffer can be changed** with hls.js
  (TS remuxed to two buffers), mpegts.js (two buffers) and dash.js (one per
  type). Whether the shift is audible and survives the engine's own offset
  handling (hls.js and dash.js set offsets themselves) is a TV check.

## Decisions

### Audio delay (T-045)

**Open: needs the TV results.** Proposed rule, as planned in `docs/PARITY.md`:
audio delay via the audio SourceBuffer `timestampOffset` for streams played by
an MSE engine; natively played streams show a hint to the TV's AV sync
setting. Confirm with the "Audio ±100 ms" rows above; if the engines overwrite
the offset, T-045 sets it on every append (`updateend`) instead.

### Dual view (T-080)

**Open: needs the TV results.** Decided by the "Two `<video>` at once" row:
if the 55UR80 decodes two streams at once with the chosen engines, T-077
continues with layouts and limits; if the second element fails or replaces
the first, dual view is a PARITY entry.

### Hardware audio decoding (PARITY)

**Open: needs the TV results.** `docs/PARITY.md` replaces Android's FFmpeg
software audio decoder (`SoftAudio.kt`) on the claim that the TV decodes
AC-3 / E-AC-3 / DTS itself, "verified in T-012". The AC-3, E-AC-3 and DTS
rows above are that check; if one fails, the PARITY entry changes.

### Engine per format (T-013, ADR 0008)

**Open: needs the TV results.** Fill the "Chosen" column; ADR 0008 moves to
"accepted" with the matrix as its evidence.

Until then T-013 uses a provisional table, approved by the maintainer on
2026-12-09, in `src/player/select.ts`: native for every format, dash.js for
DASH (`.mpd`), mpegts.js for raw MPEG-TS (`.ts`). Streams without an extension
(some Xtream and M3U links are raw TS) go to native. hls.js is built but not
selected. Change the table there when the matrix is filled.
