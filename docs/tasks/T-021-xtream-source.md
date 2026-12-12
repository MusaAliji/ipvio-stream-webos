# T-021 Xtream source

**Status:** in review (branch `feat/T-021-xtream-source`, PR #109)  
**Issue:** #21  
**Milestone:** M2 Sources

## What to build

Port the Xtream client: `get.php` with fallback to `player_api.php`, live / movie / series lists, progress reporting (as Android T-008), live URL building, account info.

## Acceptance criteria

- [ ] A real Xtream account loads live, movies and series on the 55UR80.
- [ ] Progress keeps growing during long loads.
- [ ] Ported tests pass.

## Decisions (maintainer, 2026-12-12)

- Movies and series, fetched while the channels load, wait in memory as M3U lines (Android: temporary files) and are fed to the parser in Android's order (channels, movies, series); `shortcut:` comment, IndexedDB chunks if large providers run out of heap.
- The provider's lists are read by an own streaming JSON reader (`src/logic/json-list-reader.ts`), never with `JSON.parse` of the whole answer; no new dependency.
- `ProviderInfo.kt` (fetching, needs `Meta`) and `ProviderLogic.sameName` (needs `MatchLogic`) move to T-029; `XtreamApi.episodeList`/`walkEpisodes` (only used by `LazySeries`) to T-023.
- Device run with a synthetic Xtream server on the LAN, run by the agent; the maintainer runs a real account from the device steps.
- Progress: a waiting part's bytes are taken back only after the part is parsed (Android: before it is copied), so the number keeps growing while the TV parses it; it ends above the list size (no total is shown for an API list).
- Both differences are rows in `docs/PARITY.md` (approved 2026-12-12).

## Done

- `src/logic/xtream-logic.ts`: Android `XtreamLogic` (`fromUrl`, `api`, live/movie/episode addresses, `header`, `liveEntry` with catch-up, `movieEntry` with year and `added`, `seriesOf`, `lazyEntry`/`parseLazy`/`lazyUrls`/`isLazy`, `episodeParts`/`episodeEntry`, `authOk`, `looksLikeM3u`). `PlaylistLogic`'s Java `URLEncoder` is exported as `urlEncode`.
- `src/logic/json-list-reader.ts`: Android `XtreamApi.stream` + `flat` as a push reader: finds each entry's bounds and gives it to `JSON.parse`; texts, numbers, booleans, the first value of a list, `category_ids` as fallback; an answer that is no list reports false, an empty, cut or broken one throws a plain `Error` (retried like a lost connection, as Java's `IOException`).
- `src/data/xtream-api.ts`: Android `XtreamApi` (`verify`, categories, `liveCategoryNames`, `write`): channels streamed into the list while movies and series load in parallel; a part that failed in parallel is fetched again on its own; incomplete errors when a list is missing although its categories exist; `onPhase`, `check`, `onTempBytes`. After a cancel or the end of `write` no request starts (Android `pool.shutdownNow()`).
- `src/logic/provider-logic.ts`: Android `ProviderLogic` without `sameName`.
- `src/data/playlist-store.ts`: Android `download`, `apiOrList`, `apiInstead`, `downloadApi`, `missesCategories`, `fetchOrder`. An Xtream get.php that fails (`PlaylistError`), arrives cut off, starts with something other than M3U, or (without a size) lacks most of the provider's live categories loads through the API; success sets `xt_api_<hash>` in `ipvio`, and an incomplete API list removes it and loads get.php once. A refused login from the API wins over the get.php error. The API list is parsed while it is built and gzipped like a download. The category order (`Loaded.order`) comes from the provider ("Sorting categories …"). get.php and the API list use the playlist's User-Agent, the category requests Android's browser User-Agent. Cancel stops every API request.
- Dev page `#playlist` shows the loading phase and bytes (`#progress`); Blue loads an Xtream get.php address too.
- Tests: `XtreamLogicTest` and `ProviderLogicTest` (without `titelVergleich`, T-029) ported; `LiveUrlLogicTest` was ported in T-020. New: lazy placeholder and `episodeParts` cases, the JSON reader (every split point), `XtreamApi` over a fake provider (`src/data/fake-provider.test-util.ts`), and the store's Xtream flow (fallback and marker, cut and non-M3U get.php, both failing, incomplete API, missing categories, growing progress, language change from the stored list, cancel). Existing store tests whose list had no `#EXTM3U` head now have one (as Xtream get.php answers they went to the API; two of them had passed without loading), and the retry test uses a plain M3U address (Android does not retry a cut Xtream get.php, it uses the API).

## Review (two-axis, 2026-12-12)

- Fixed: after a failed or cancelled `write`, a movie or series job could start new requests nobody stopped (the categories request swallowed the `AbortError`): the API now refuses new requests once stopped, and `categories` passes the cancel on (test added). A waiting part's lines are released as they are parsed, so the part and its titles are not in memory twice.
- Not changed: a get.php answer that is not M3U fails at its first line, before the cut and no-data checks, so the error shown when the API fails too can differ from Android's; JSON numbers come back as JavaScript prints them ("7.50" → "7.5", an id "1.0" → "1", which Android would refuse); JSON is read as UTF-8 whatever the header says; small duplicates (`isAbort`, the object check, the address shape, two Xtream address regexes as on Android); `fetchOrder` is wired only into the main load (the other Android callers come with T-023/T-025).

## Notes from T-018

- Requests to the provider go through `providerStream` (`src/data/tls-fallback.ts`), not `httpStream`, as Android adds `TlsFallback.interceptor()` to these clients.

## Notes from T-019

- `src/data/playlist-store.ts` has no category order (`fetchOrder`), no API fallback (`apiOrList`, `xt_api_<hash>`) and no cut-list check against the provider's categories (`missesCategories`); `LoadLogic.missingCategories`, `groupTitle` and `normGroup` are ported. `retriesSequentially` is not.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`XtreamApi.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/XtreamApi.kt)
- [`XtreamLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/XtreamLogic.kt)
- [`LiveUrlLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/LiveUrlLogic.kt)
- [`ProviderInfo.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/ProviderInfo.kt)
- [`ProviderLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/ProviderLogic.kt)

## Android tests to port

- [`XtreamLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/XtreamLogicTest.kt)
- [`LiveUrlLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/LiveUrlLogicTest.kt)
- [`ProviderLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/ProviderLogicTest.kt)

## Risks

Medium: provider User-Agent rules (needs T-017).

## Blocked by

- #19 (T-019) Playlist store and cache

## Test results

- PC: typecheck, lint, Vitest (61 files, 577 tests), `npm run package` pass.
- 55UR80 (webOS 25, 2026-12-12), installed with `npm run deploy`, driven by the agent through `ares-inspect`, against a synthetic Xtream server on the PC (get.php answers 884; player_api.php: 20,000 channels, 60,000 movies, 10,000 series, 30 MB of JSON sent in 64 KB pieces without a size):
  - get.php 884 → login check, categories, the three lists in parallel (VLC User-Agent), then the category order (browser User-Agent); 90,000 items in 27–31 s; peak 37.7–38.8 MB of JS heap, 35.4–35.5 MB kept after GC.
  - The next load goes to player_api.php at once (the `xt_api` marker).
  - Progress on the dev page: "Checking account …", "Loading channels …" 0.7 → 6.5 MB, "Loading movies …" 9.1 → 25.0 MB, "Loading series …" 25.9 MB, sampled every 0.5–1 s, never standing still before "Sorting categories …". (Before the progress decision it stood still at 15.3 MB for 4.5 s while the movies were parsed.)
  - Not run on the device: a real provider account, cancel during an API load, the cut-list check (covered by Vitest).
- Emulator: **not run**. Chromium 53 (webOS 4): the JSON reader and the parallel requests through Node 0.12 are unmeasured (T-082).

## Device test steps (55UR80)

1. `npm run deploy`, open `index.html#playlist` and set `localStorage['dev_m3u_url']` to a real Xtream get.php address (from `ares-inspect`; never in the repository or a log).
2. Key 0, then Blue: the progress line (German keys on the dev page) shows "Checking account …", then the channel, movie and series phases with a growing size; the log shows "Download and parse: N items in … ms". Note the time and the heap.
3. If the provider's get.php fails or is switched off: the API is used, and a second Blue (after 0) goes to player_api.php at once.
4. In DevTools, IndexedDB `ipvio`: `pl_<hash>.bin` and `pl_<hash>.m3u.gz` exist.
