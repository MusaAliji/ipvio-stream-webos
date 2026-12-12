# T-019 Playlist store and cache

**Status:** in review (branch `feat/T-019-playlist-store`, PR #107)  
**Issue:** #19  
**Milestone:** M2 Sources

## What to build

Port `PlaylistStore` and the cache format (`pl_<hash>`, `.cu` catch-up info) into IndexedDB, with counts, added dates and a memory budget for very large playlists (`Mem.kt`). Parsing streams line by line (`LinePump`) so 200 MB lists never sit in memory as one string.

Saved playlists use the secrets module from T-009 like Android `PlaylistStore.kt`: `lists_enc` (encrypted) with `lists` (plain text) as the fallback, `pending_enc`/`pending` for the remembered load job, `lists_enc_unreadable` to keep an undecryptable list, and a Diagnostics report when `lists_enc` cannot be decrypted.

## Acceptance criteria

- [ ] A 100,000-item playlist loads on the 55UR80 within a documented time and memory budget.
- [ ] Cache survives app restart.
- [ ] Ported tests pass.

## Decisions (maintainer, 2026-12-12)

- Split with T-020: this task ports the data types of `Models.kt` (`src/logic/models.ts`), `LangTagLogic` (+ test) and the `TitleText` functions the cache reader needs, because the cache format writes and reads them. The `M3uParser`-based tests (`PlaylistCacheTest` parsing cases, the parser cases of `LoadLogicTest`, `liveAddressStaysLiveInMovieCategory`) and the full download → parse timing on the TV move to T-020. Here the 100,000-entry budget is measured with a synthetic list (dev page `#playlist`).
- Cache form: Android's v6 bytes (big-endian, `DataOutputStream` layout), v3–v5 still read, stored in IndexedDB as chunks of about 1 MiB.
- Download: parsed while it arrives (one pass through `providerStream`'s `onChunk`), no raw file and no Range resume; an interrupted download starts again from zero (`docs/PARITY.md`).
- Whole-list copy: gzipped with `CompressionStream` where the TV has it; without it (Chromium < 80, webOS 4 to 6) there is no copy and a language change downloads again (`docs/PARITY.md`).

## Done

- `src/logic/models.ts`: `Kind`, `Variant`, `Episode`, `Item` (+ `item()` with Android's defaults), `ParsedPlaylist`, `ParseStop`, `StringPool`. `EpisodeTable` (compact episodes) and `pickVariant` come with the parser in T-020.
- `src/logic/lang-tag-logic.ts` (+ `LangTagLogicTest`), `src/logic/title-text.ts` (`decode`, `title`, + the `TitleTextTest` cases), `src/logic/parental-logic.ts` (`isAdult` only, + its test cases; PIN in T-056), `src/logic/playlist-logic.ts` (`PlaylistError`, `httpError`; the rest of `PlaylistLogic` in T-020).
- `src/logic/playlist-cache-io.ts`: `PlaylistCacheIO` byte for byte, writes chunks, reads chunk by chunk (a value that runs past the loaded chunks is read again after the next chunk arrives), hidden languages skipped without building entries; tests ported from `PlaylistCacheTest`, `PlaylistCacheAddedTest` and the cache case of `LoadLogicTest`, plus chunk borders, a cut cache and the 2,000-entry check.
- `src/logic/load-logic.ts`: `LoadLogic` (budget, estimate, preselection, device language, remembered load job with Java form encoding, `xtreamParts`, cut-tail and category checks) and `LoadFun`, with the `LoadLogicTest` and `PlaylistCompletenessTest` cases that need no parser. Not ported: resume (`resumeHeaders`, `resumeAction`, `PartInfo`; decision above) and `retriesSequentially` (T-021).
- `src/logic/playlist-count-logic.ts` (+ test), `src/logic/line-pump.ts` (+ test; `TextDecoder` in stream mode, line ends as `readLine`).
- `src/platform/memory.ts`: the JS heap from `performance.memory` (`Mem.kt` `maxMemory`, `heapTight`).
- `src/data/playlist-store.ts` (`createPlaylistStore`): saved lists `lists_enc`/`lists` with `lists_enc_unreadable` and the Diagnostics report (`console.warn` until T-058), the old `url` adopted, `active`; `pending_enc`/`pending` written before the download, failed or cancelled jobs kept with their message; `cnt_<hash>`; cache `pl_<hash>.bin` (written chunk by chunk) and whole list `pl_<hash>.m3u.gz` (UTF-8 text, as on Android; replaced only after the cache is written); `pl_<hash>.cu` deleted with the playlist; download with `uaFor` User-Agent, 120 s timeout, two retries from the start, incomplete check (size or cut tail); the memory guard (heap over 85 % stops with "too big") and `budget`/`fits`; `load` (cache first, the start refresh delay, `sig`), `reapplyLanguages` (from the gzipped copy, old selection restored if the new one fails), `cancel`, `activate`, `rename`, `remove`, `clear`. The parser is a dependency (`ParserFactory`) filled in by T-020; 14 tests with a stand-in line parser.
- `src/data/chunk-file.ts`: large files in IndexedDB as a manifest `{gen, n}` plus chunks `<name>/<gen>/<i>`; a new version under a new generation, the manifest switched last (Android's tmp-then-rename), leftovers of an unfinished write removed at start.
- Dev page `#playlist` (`src/ui/playlist-page.tsx`): builds 100,000 synthetic entries and stores the cache (Red), reads it, also after a restart (Green, key 1 hides Turkish), runs the same list as M3U text through the line pump and gzip (Yellow), deletes it (0).

## Review (two-axis, 2026-12-12)

- Fixed: the gzipped whole list held the raw bytes of a non-UTF-8 list but was read back as UTF-8 (now re-encoded, as Android writes it through a UTF-8 writer); it was committed before the empty-list check and the cache (now after the cache, as `commitGz`); a cancel during the cache read rejected `load` instead of resolving with the cancel message; the cache read had no heap guard (Android `guard(askable = false)`); the whole cache was built in memory before the first write (now one chunk at a time); `PlaylistCountLogic.decode` accepted numbers past the int range. Tests added for the first three.
- Restructured: the chunked-file layer moved to `src/data/chunk-file.ts`; `load` passes its options object on; one `begin` for a starting load.
- Not changed: `friendly`, `retryable` and `epgFor` stay private in the store until T-020 ports `PlaylistLogic` with `PlaylistLogicTest` (note in T-020). Chunks are 1 MiB, not "a few MiB": a smaller chunk keeps the reader's peak lower, and 100 MB is still only 100 values. `sig` is 32-bit where Android's is a Long (only a higher collision chance). Members with no caller yet (`xtreamParts`, `preselect`, `LoadFun`, `stripDashTag`) come with their ported tests, as whole-file ports (ADR 0002).
- Open: the T-015 note (`saveProgress` `listed`) needs the app's store instance, which T-020 creates with the parser; moved there.

## Notes from T-011

- The loading screen is ported as a display component: `LoadingOverlay` in `src/ui/loading-overlay.tsx` (`PlaylistLoadingOverlay` and `SlowHint`). Feed it `phase`, `bytesRead`, `totalBytes`, `done`, `onCancel`, and decide `quote`, `slowHint` and `askRequested` here: port `LoadFun.kt` (quotes from 5 min, sayings from 10 min, hint from 15 min) and the language picker of very large playlists (`LangPicker`, `LangIntro`, `LangSelect`, `LangTile` in `LoadingOverlay.kt`) with this task or T-024.

## Notes from T-015

- The player calls `saveProgress(…, listed, …)` (`src/data/watch.ts`) with `listed = false` (`shortcut:` in `src/ui/player-screen.tsx`). Pass whether the playing item is in the loaded playlist (Android `seriesItem != null`, `LazySeries.full`), so episodes get their progress and listed movies do not, as on Android.

## Notes from T-017

- Download with `httpStream` (`src/platform/http.ts`) and the User-Agent from `uaFor(store, url, appinfo.version)` (`src/data/playlist-ua.ts`); pass `timeoutMs: 120_000` (Android `PlaylistStore` read timeout). Resume headers (`Range`, `If-Range`) go through `headers`; `onHead` sees the status and `Content-Range` before the body and can throw to stop. `onChunk` is synchronous and the service waits for its acknowledgement, so parsing inside `onChunk` slows the download instead of piling up chunks. Progress total is -1 for a gzip body, as on Android.

## Notes from T-018

- Requests to the provider go through `providerStream` (`src/data/tls-fallback.ts`), not `httpStream`, as Android adds `TlsFallback.interceptor()` to these clients.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`PlaylistStore.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistStore.kt)
- [`PlaylistCacheIO.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistCacheIO.kt)
- [`PlaylistCountLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistCountLogic.kt)
- [`LinePump.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/LinePump.kt)
- [`Mem.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Mem.kt)
- [`LoadLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/LoadLogic.kt)

## Android tests to port

- [`PlaylistCacheTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/PlaylistCacheTest.kt)
- [`PlaylistCacheAddedTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/PlaylistCacheAddedTest.kt)
- [`PlaylistCompletenessTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/PlaylistCompletenessTest.kt)
- [`PlaylistCountLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/PlaylistCountLogicTest.kt)
- [`LoadLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/LoadLogicTest.kt)

## Risks

High: memory on TVs.

## Blocked by

- #8 (T-008) Storage layer: SharedPreferences mirror, IndexedDB, Java hashCode
- #17 (T-017) HTTP layer: browser first, service fallback

## Test results

- PC: typecheck, lint, Vitest (52 files, 493 tests), `npm run package` pass.
- 55UR80 (webOS 25, Chrome 120 engine, 2026-12-12), installed with `npm run deploy` on the maintainer's request, driven by the agent through `ares-inspect` (keys through the DevTools protocol, the page log read back). Device steps 1–7 pass. Budget for 100,000 synthetic entries (40 % live, 45 % movies, 15 % series with 8 episodes; cache 26 MiB):
  - Cache write: 8.0–9.0 s. Cache read: 6.4–7.6 s with the app warm, 8.9 s right after a cold start; with one of five languages hidden (80,000 entries) 7.1–7.2 s.
  - Memory of the entries read: 38 MB of JS heap for 100,000, 29 MB for 80,000 (`Runtime.getHeapUsage` after a forced GC; the empty page uses 1.3 MB). The heap limit is 364 MB, so `LoadLogic.budget` is 224 MB of list.
  - The cache survives closing and relaunching the app (`ares-launch --close`).
  - Line pump and gzip: 15.1 MB of M3U text, 200,001 lines in 1.7 s; gzip available (`CompressionStream`).
- Found on the TV and fixed: the first build wrote in 51 s and read in 25 s. `TextEncoder.encode` costs about 80 µs and `TextDecoder.decode` about 38 µs per call on this TV, so the cache now codes UTF-8 itself (test against both added). The legacy build's core-js replaces `Array.prototype.push` on every Chrome (its V8 length check fails) with a version that reads the length descriptor on every call; the app now restores the native `push` at start (`index.html` saves it, `src/platform/native-push.ts` puts it back; maintainer, 2026-12-12). Garbage collection is still about 60 % of the read time.
- Found on the TV and fixed (maintainer, 2026-12-12): `performance.memory.usedJSHeapSize` stays at exactly 10,000,000 bytes whatever the app holds (the limit, 364 MB, is real), so the heap check (stop at 85 %) never fires on webOS 25. The guard now also stops when the bytes of the shown languages parsed so far pass `LoadLogic.budget` (the parser passes them to `check`), and a cache whose head says it does not fit is not read; tests added.
- After both fixes, on the 55UR80: `Array.prototype.push` is native again in the app and on `#playlist`, the app starts, 100,000 entries read in 5.9 s with 38 MB of heap, write 8.1 s.
- Not checked: a real provider list (T-020), a real remote. Emulator: **not run**.
- Emulator: **not run**.

## Device test steps (55UR80)

1. `npm run deploy`, open `index.html#playlist` (from `ares-inspect`: `location.hash='#playlist'; location.reload()`).
2. Red: the log shows "100000 items built in … ms, stored in … ms, N chunks of 1 MiB" and the heap; note the times and the heap.
3. Green: "100000 items (de 20000, en 20000, tr 20000, ar 20000, ? 20000) read in … ms"; note the time and the heap.
4. Key 1, Green: 80000 items, tr still counted 20000; note the time.
5. Close and relaunch the app (`ares-launch --close`, then open `#playlist` again), Green: the same 100000 items (the cache survives a restart).
6. Yellow: "… MB, 200001 lines in … ms, gzip … MB" (gzip "not available" would mean no `CompressionStream`); note the time.
7. Key 0: the keys are deleted; Green: "no cache".
