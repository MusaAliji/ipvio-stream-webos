# T-020 M3U parser and M3U URL source

**Status:** in review (branch `feat/T-020-m3u-source`, PR #108)  
**Issue:** #20  
**Milestone:** M2 Sources

## What to build

Port the M3U parser (attributes, `catchup` attributes, group patterns, language tags) and the M3U-by-URL source. M3U from a file arrives later via the phone remote (T-066).

## Acceptance criteria

- [ ] Ported tests pass.
- [ ] Item ids equal Android (javaHashCode of stream URL).

## Decisions (maintainer, 2026-12-12)

- Episodes stay plain arrays: Android's compact `EpisodeTable` is not ported; port it only if a measurement on the TV needs it.
- Catch-up: the parse side of `CatchupLogic` (`fromInfo`, `modeOf`, `xtreamLive`, `encode`, `decode`) with its tests, and `pl_<hash>.cu` written after each parse in Android's `#cu1` text. Archive addresses, the time window and the Xtream API stay in T-039.
- Device run with a synthetic 100,000-entry list served from the PC on the LAN; the agent may install on the 55UR80.
- Test seams: the parser's public functions (`parseM3u`, `createM3uParser`, `createM3uScanner`), the pure logic modules, the store with the real parser and a fake stream.
- `LoadLogic.FACTOR` is 2.3 on webOS, the worst value measured (Android 0.65); PARITY row "Playlist size limit".
- Series ids (protected area "item id computation"): the series key follows Android's ICU regex classes (`\s` and `\b` Unicode-aware, as on an Android TV), not the JDK's ASCII ones the Android unit tests run on; `javaHashCode` unchanged. Approved after the review.

## Done

- `src/data/m3u-parser.ts`: Android `M3uParser` fed line by line (`createM3uParser`, the store's `ParserFactory`), `createM3uScanner` (`scanStream`), `parseM3u` for whole texts. Classification (live address always live, video file never), series grouped by the cleaned name with several sources as variants (stable sorts for Chromium 53), quality, year, logo, `tvg-id`, `added`, language per category once, catch-up details with the head line as default, EPG addresses from the head. Ids: `urlId`/`seriesId` (`src/data/item-id.ts`). The guard gets the bytes of the shown entries every 2,000 entries. Regexes follow Android's ICU classes (`\s` and `\b` Unicode-aware, `developer.android.com` `Pattern`), not the JDK's ASCII ones the JVM tests run on.
- `src/logic/live-url-logic.ts`, `group-pattern-logic.ts`, `catchup-logic.ts` (parse side) with their tests; `playlist-logic.ts`: `normalizeUrl` (Stalker refused until T-061, Android's file rule until T-064), `xtreamUrl` (Java `URLEncoder`), `firstPerKey`, `noSpace`, `retryable`, `friendlyError` mapped to the errors webOS gives (Node's messages through the JS service, `fetch`'s `TypeError`, V8's out-of-memory `RangeError`, IndexedDB `QuotaExceededError`); `models.ts`: `pickVariant`, `epTitle`, `ParsedPlaylist.catchup`, `PlaylistScan`. `isHostMismatch` moved to `tls-fallback-logic.ts` so logic can use it.
- `src/data/catchup.ts`: `saveParsed` writes `pl_<hash>.cu` (keeps `#tz`, `#xt` and `[x]` of the stored file).
- `src/data/playlist-store.ts`: `normalizeUrl` before anything is written ("Bitte eine gültige Adresse eingeben …"), `PlaylistLogic.retryable`/`friendlyError` instead of the private stand-ins, `saveParsed` after the cache write of a download and of a re-parse. The `shortcut:` comments naming T-020 are gone.
- `src/main.tsx` creates the app's playlist store with the M3U parser; `App` passes `listed` (the playing title is in the loaded list) to the player, which gives it to `saveProgress`.
- Dev page `#playlist`: Yellow runs the synthetic list through the parser, Blue downloads and parses `localStorage['dev_m3u_url']` with the store.
- Tests ported: `PlaylistLogicTest` (without `PinGuard`, T-056), `GroupPatternLogicTest`, `LiveUrlLogicTest`, the parse cases of `CatchupLogicTest`, `PlaybackLogicTest.pickVariantBeachtetGeraet`, and the parser cases of `CoreLogicTest`, `PlaylistCacheTest`, `LoadLogicTest`, `PlaylistCompletenessTest`, `TitleTextTest`, `EpisodeLogicTest`. Not ported: `einlesen_gleicheKategorieNurEinmalImSpeicher` (string identity cannot be observed in JS), `item_cacheSchluesselBleibtBeiCopy` (`Item.mk`, T-029). New: ICU regex cases, the guard's shown bytes, the store with the real parser (`.cu`, refused address, no retry for an unknown host).

## Review (two-axis, 2026-12-12)

- Fixed: errors the code does not recognise were retried, so a parser bug was downloaded three times and shown as a lost connection (now only `fetch`'s network `TypeError` and unrecognised `Error`s are retried; V8's out-of-memory `RangeError` shows the "too big" hint, as Android's `OutOfMemoryError`); the parser used the JDK's ASCII `\s`/`\b`, but Android's runtime is ICU, which changes series ids for names with a no-break space or a tag glued to a non-Latin word (now Unicode-aware; one shared word class, +12 KB in the legacy bundle instead of +95 KB); stale `shortcut:` comments in `App.tsx`, the untagged file rule in `normalizeUrl`; `listed` memoised; an unused re-export; a name.
- Not changed: `listed` is false until a list is loaded at start (T-025); `App` does not re-render on store changes (nothing loads in the app yet); small duplicates (`toLongOrNull`, `attr` with Android's two matching rules, the store setup of the dev page); `retryable` and `friendlyError` repeat the same checks, as Android does; the dev page's Blue key (needed for the device run).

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

- PC: typecheck, lint, Vitest (57 files, 539 tests), `npm run package` pass.
- 55UR80 (webOS 25, 2026-12-12), installed with `npm run deploy`, driven by the agent through `ares-inspect` (keys through the DevTools protocol, heap from `Runtime.getHeapUsage`, after a forced GC for "kept"):
  - Blue, a synthetic M3U of 100,000 entries (19.8 MB; 20,000 live, 30,000 movies, 5,000 series of 10 episodes, five language tags) from the PC on the LAN: 55,000 items downloaded, parsed, stored (cache and gzip) in 14.2–14.8 s; peak 35.4–35.5 MB of JS heap, 33.1–33.3 MB kept (empty page 1.4 MB): 1.67 bytes of heap per list byte.
  - Yellow, T-019's synthetic list as M3U (15.1 MB, 100,000 entries, more live and movies): line pump, parser and gzip in 5.9–6.0 s, 34.2 MB kept: 2.26 bytes per list byte.
  - `pl_<hash>.cu` written to IndexedDB (`#cu1\n#xt\t0\n[m]\n[x]\n` for a list without catch-up).
  - Device steps 5 and 6 (run on the maintainer's request, 2026-12-12): `ftp://x` fails at once with "Bitte eine gültige Adresse eingeben …" and no request; `http://nohost.invalid/x.m3u` fails after about 1.2 s with "Server nicht gefunden …", so Node's `getaddrinfo ENOTFOUND` text on webOS 25 is recognised and not retried (a retry would add at least 2 × 3 s; the request goes through the JS service because of the User-Agent, so the page's network log cannot count it).
  - Tried on the PC: copying the kept strings (against V8 slices holding their chunk) did not lower the heap (44.2 → 46.1 MB in Node), so it was not kept.
- Emulator: **not run**. Chromium 53 (webOS 4) is not covered: the lowered `\p{…}` class and the parser speed there are unmeasured (T-082).

## Device test steps (55UR80)

1. Serve a large M3U on the LAN (for example the 100,000-entry list of the PR), `npm run deploy`, open `index.html#playlist` and set `localStorage['dev_m3u_url']` to its address (from `ares-inspect`).
2. Key 0, then Blue: "Download and parse: N items in … ms"; note the time and the heap in DevTools (Memory or `Runtime.getHeapUsage`).
3. Yellow: "… MB, 200001 lines, 100000 items in … ms"; note the time.
4. In DevTools, IndexedDB `ipvio`: a `pl_<hash>.cu` key next to `pl_<hash>.bin`.
5. Blue with an address that is not http(s) (for example `ftp://x`): "failed: Bitte eine gültige Adresse eingeben …" and no request.
6. Blue with an unknown host (for example `http://nohost.invalid/x.m3u`): "failed: Server nicht gefunden …" after one attempt.
