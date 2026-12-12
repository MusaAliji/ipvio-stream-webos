# T-023 Several playlists at once, playlist modes, lazy series

**Status:** in review  
**Issue:** #23  
**Milestone:** M2 Sources

## What to build

Port "Also show" (combine playlists, same title only once), area sources, variants, playlist modes and lazy series loading.

## Acceptance criteria

- [x] Two playlists combined show each title once with variants (store tests; dev page `#playlist` key 3 on the 55UR80).
- [x] Lazy series load seasons on demand (`LazySeries` and store tests with a fake provider; key 5 on the 55UR80).

## Decisions (maintainer, 2026-12-12)

- Plan approved as proposed: pure logic (`MultiLogic`, `PlaylistMode` rules, `AreaSource` with `LiveSource`, `Item.mk` as `movieKey`), `episodeList`, `LazySeries`, `VariantPref`, the store side of "Also show" and content modes, dev page keys. The agent may install on the 55UR80.
- Storage keys as on Android: `multi` in `ipvio`; `ipvio_plmode` `m_<hash of the normalised address>` (not per profile); `ipvio_variants` per profile.
- Screens and callers come with their tasks (notes there): the "Also show" and mode controls (T-024, T-054), area filters (T-028, T-030, T-031, T-033), lazy series and the chosen variant on opening and playing (T-032, T-046, T-063), catch-up and TV guide of the further playlists (T-039, T-037), Stalker placeholders (T-062).

## Done

- `src/logic/multi-logic.ts` (+ test): `Merged` (`visible`, `inSource`), `merge`, `mergeEpisodes`, `mergeOrder`, `encodeKeys`/`decodeKeys`; `movieKey` in `models.ts`.
- `src/logic/playlist-mode-logic.ts` (+ test) and `src/logic/area-source.ts` (+ test).
- `src/data/xtream-api.ts`: `episodeList` (Android `episodeList`/`walkEpisodes`/`epList`: season object or list, nested lists, first of a repeated episode, a lost connection tried once more); `flat` exported from `json-list-reader.ts`.
- `src/data/lazy-series.ts` (+ test): `isStub`, `full`, `loaded`, `load` (30 min); `src/data/variant-pref.ts` (+ test).
- `src/data/playlist-store.ts`: `multi`, `setShown`, `applyMulti`, `isShown`, `shownIndex`; further playlists from cache → stored whole list → server (`fetchOrder`), renewed by a refresh, stored copy kept when that fails, `extraError`; `rebuild` (mode filter, merge, `twins`, `epgUrls`, `catOrder`); `merged`, `sourceNames`, `twin`, `inSource`, `bySource`; `mode`, `setMode`, `applyMode`; loads and `reapplyLanguages` use the playlist's mode and reload the further playlists; `remove`/`clear` drop "Also show" entries; `episodeList` with the active playlist's User-Agent. `fromLocal` split into `localList` (shared with the further playlists) and `fromLocal`.
- Dev page `#playlist`: keys 3 (also show `dev_m3u_url2`), 4 (its content mode), 5 (open a lazy series).

## Review (two-axis, 2026-12-12)

- Fixed: `episodeList` skipped episode lists nested one level deeper (Android `epList`); `PlaylistModeLogic` test; `bySource` marked `shortcut:` (Android's `shownOf`: parental T-056, dead links, ignored groups, not ported in the store yet); one `rethrowAbort` reuse.
- Decision after the review (maintainer, 2026-12-12): while any list is parsed, the shown bytes of the other lists in memory count against the budget, also for the active list's refresh and re-parse, not only for a further list (webOS 25 freezes the heap reading, so Android's heap checks never fire there). With further playlists shown, the active list can stop with "too big" where Android would load it. Kept as built.
- Not changed (deviations from Android):
  - A further playlist whose refresh fails takes its stored copy without a second download (Android downloads again when nothing is stored).
  - `remove` rebuilds the shown list at once (Android keeps a removed further playlist until the next rebuild).
  - `mergeOrder` inserts in map order, not value order (only the values are read); `episodeList` reads number-like season keys ascending (`JSON.parse`, `shortcut:`).
- Not changed (smells): repeated `Loaded` literals, the twin key built twice, the store's size; `LazySeries.clear` not ported (never called on Android).

## Notes from T-021

- `XtreamLogic.lazyEntry`, `parseLazy`, `lazyUrls`, `isLazy`, `episodeParts` and `episodeEntry` are ported (`src/logic/xtream-logic.ts`); a series from the Xtream API is one placeholder `…/series/<user>/<pass>/<id>.xtser` (S01E01). Port `XtreamApi.episodeList`/`walkEpisodes` here, in `src/data/xtream-api.ts` (`createXtreamApi`, the playlist's User-Agent): a `get_series_info` answer is one series, so `JSON.parse` of the whole answer is enough (the streaming reader only handles a list of flat objects). Also call the store's `fetchOrder` where Android does in `loadExtras`.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`MultiLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/MultiLogic.kt)
- [`AreaSource.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/AreaSource.kt)
- [`Variants.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Variants.kt)
- [`PlaylistMode.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistMode.kt)
- [`LazySeries.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/LazySeries.kt)

## Android tests to port

- None.

## Risks

Medium.

## Blocked by

- #20 (T-020) M3U parser and M3U URL source
- #21 (T-021) Xtream source

## Test results

- PC: typecheck, lint, Vitest (68 files, 637 tests), `npm run package` pass.
- 55UR80 (webOS 25, 2026-12-12), installed with `npm run deploy`, driven by the agent through `ares-inspect`, against a synthetic server on the PC: list A and list B with 10,000 channels, 15,000 movies and 500 series of 10 episodes each; B repeats 7,500 of A's movies (same title and year) and 250 of A's series with episodes 5–14 against A's 1–10; plus an Xtream login whose get.php answers 884 (API: 1,000 channels, 2,000 movies, 300 series, 3 seasons × 8 episodes each).
  - Step 1 passes: key 3 shows A and B: 50,750 titles, 43,250 in "All", 7,500 duplicate movies hidden, 250 series with episodes of both ("Show 0": 14 episodes, the 6 shared ones with 2 sources), 8.9 s including both downloads; B came from its cache for "Also show".
  - Step 2 passes: after a page reload and Blue, both lists come from the cache, then the refresh downloads A and B again.
  - Step 3 passes: key 4 sets B to "Live TV only" (B: 10,000 live, 0 movies, 0 series, nothing hidden in "All") and then "Movies & Series only" (B: 0 live), without a request.
  - Step 4 passes: with the Xtream login as a third shown playlist, 54,050 titles, 9,500 duplicate movies hidden; key 5 loads "Serie 0" with one `get_series_info` request, 3 seasons and 24 episodes in about 1 s; the second key 5 uses the kept copy (0 ms, no request). JS heap with three lists after GC: 26.1 MB (DevTools `Runtime.getHeapUsage`; the page's own reading is frozen at 9.5 MB).
  - TV state: `dev_m3u_url` restored, the three test playlists, their caches, `ipvio_plmode` and `dev_m3u_url2` removed; `xt_host_health` now also lists the PC's test server.
- The review fixes came after this run. Rerun on the final build (commit 569ed2f, 2026-12-12), same server, with season 1 of every series answer sent half nested one level deeper: steps 1–5 pass. Step 1: 50,750 titles, 7,500 hidden, 9.4 s (B from its cache). Step 2: both from the cache, then both downloaded. Step 3: Live TV only / Movies & Series only / back to all, no request. Step 4–5: 54,050 titles with the Xtream login; "Serie 0" has 3 seasons and 24 episodes (the 4 nested ones included) after one request in 0.9 s, the second open 0 ms without a request; 22.8 MB JS heap after GC. TV state cleaned up as above.
- Emulator: **not run**.

## Device test steps (55UR80)

1. `npm run deploy`, open `index.html#playlist`. Through `ares-inspect` set `localStorage['dev_m3u_url']` and `localStorage['dev_m3u_url2']` to two playlists with some titles in common (never in the repository or a log).
2. Key 3: the log shows both playlists, the titles, the duplicate movies hidden in "All" and the series with episodes of both.
3. Reload the page, then Blue: both playlists load from the cache, then both are downloaded again.
4. Key 4 twice: the second playlist shows only live, then only movies and series, without a download. Key 4 once more resets it.
5. Set `dev_m3u_url2` to an Xtream get.php address, key 3, then key 5: a series shows its seasons and episodes after one request; key 5 again answers at once.
6. Afterwards remove the test playlists (they are saved in `ipvio` `lists_enc`).
