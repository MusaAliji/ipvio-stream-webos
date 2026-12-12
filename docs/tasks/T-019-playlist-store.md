# T-019 Playlist store and cache

**Status:** ready-for-agent  
**Issue:** #19  
**Milestone:** M2 Sources

## What to build

Port `PlaylistStore` and the cache format (`pl_<hash>`, `.cu` catch-up info) into IndexedDB, with counts, added dates and a memory budget for very large playlists (`Mem.kt`). Parsing streams line by line (`LinePump`) so 200 MB lists never sit in memory as one string.

Saved playlists use the secrets module from T-009 like Android `PlaylistStore.kt`: `lists_enc` (encrypted) with `lists` (plain text) as the fallback, `pending_enc`/`pending` for the remembered load job, `lists_enc_unreadable` to keep an undecryptable list, and a Diagnostics report when `lists_enc` cannot be decrypted.

## Acceptance criteria

- [ ] A 100,000-item playlist loads on the 55UR80 within a documented time and memory budget.
- [ ] Cache survives app restart.
- [ ] Ported tests pass.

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

_Filled in by the PR: checks run, device test on the 55UR80._
