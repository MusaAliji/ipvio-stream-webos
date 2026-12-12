# T-020 M3U parser and M3U URL source

**Status:** ready-for-agent  
**Issue:** #20  
**Milestone:** M2 Sources

## What to build

Port the M3U parser (attributes, `catchup` attributes, group patterns, language tags) and the M3U-by-URL source. M3U from a file arrives later via the phone remote (T-066).

## Acceptance criteria

- [ ] Ported tests pass.
- [ ] Item ids equal Android (javaHashCode of stream URL).

## Notes from T-019

- The data types are in `src/logic/models.ts`; `LangTagLogic`, `TitleText` (`decode`, `title`), `ParentalLogic.isAdult`, `PlaylistError` and `PlaylistLogic.httpError` are ported. Add `EpisodeTable` (compact episodes) and `pickVariant` to `models.ts` here, and the rest of `PlaylistLogic` (`normalizeUrl`, `retryable`, `friendlyError`) to `src/logic/playlist-logic.ts`.
- The store calls the parser through `ParserFactory` (`src/data/playlist-store.ts`): `(hidden, check) => { line(l), end() }`, lines from `LinePump`. Hidden languages are only counted; call `check(shownBytes)` every 2,000 entries with the bytes of the shown languages so far, which is the memory guard that works on webOS 25 (`usedJSHeapSize` is frozen there). Pass the M3U parser to `createPlaylistStore` and create the app's store instance.
- Port the parser cases moved here (maintainer, 2026-12-12): `PlaylistCacheTest` (`einlesen_*`, the round trips with parsed items), `LoadLogicTest` (`ohneFilter_genauWieVorher`, `ausgeblendeteSprachen…`, `pruefDurchlaufZaehltGleich`, `waecheKannAbbrechen`, `zwischenspeicherV5_…`), `PlaylistCompletenessTest.liveAddressStaysLiveInMovieCategory`, and the parser case of `TitleTextTest`.
- Measure on the 55UR80: a real 100,000-entry list downloaded and parsed (time, peak heap), and whether `LoadLogic.FACTOR` (0.65, measured on Android) fits the JS heap. Write `pl_<hash>.cu` (catch-up details, `Catchup.saveParsed`) from the parser output; the store already deletes it.
- Moved from T-019 (note from T-015): once the app has its store instance, pass whether the playing item is in the loaded playlist to `saveProgress(…, listed, …)` (`shortcut:` in `src/ui/player-screen.tsx`).
- Move the store's private `friendly` and `retryable` into `PlaylistLogic` (`friendlyError`, `retryable`) with `PlaylistLogicTest`.
- Replace the `shortcut:` comments in `playlist-store.ts` that name T-020 (`normalizeUrl`, `retryable`).

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Models.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Models.kt)
- [`PlaylistLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistLogic.kt)
- [`GroupPatternLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/GroupPatternLogic.kt)
- [`LangTagLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/LangTagLogic.kt)

## Android tests to port

- [`PlaylistLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/PlaylistLogicTest.kt)
- [`GroupPatternLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/GroupPatternLogicTest.kt)
- [`LangTagLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/LangTagLogicTest.kt)

## Risks

Low.

## Blocked by

- #19 (T-019) Playlist store and cache

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
