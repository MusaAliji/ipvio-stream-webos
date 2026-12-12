# Work state

- **Current task:** T-024 Add-playlist screen and playlist management (#24), branch `feat/T-024-add-playlist`, PR into `dev` (not opened yet).
- **Decisions (maintainer, 2026-12-12):** language question split into T-087 (#113, blocked by #24, blocks #49); add-screen parts of later tasks hidden until their task (Stalker T-062, device file and phone card T-064, backup restore T-065, "Continue without playlist" T-026; notes there); clipboard paste not ported (existing PARITY row "Clipboard paste"); edit window opened from a placeholder row until T-054, refresh editor to T-025.
- **Done:** `add-flow-logic.ts`, `playlist-manage-logic.ts` (+ ported tests), store `switchTo` (+ test), `Field`/`ConfirmPill`/`Hint`/`SelectRow`, `add-playlist-screen.tsx`, `playlist-edit-dialog.tsx`, `App.tsx`/`main.tsx`/`placeholder.tsx` wiring. Docs: task file, CHANGELOG, ARCHITECTURE, T-087, notes in T-025, T-026, T-049, T-054, T-062, T-064, T-065. Commits `6e78ffa` and the review fixes.
- **Test results:** PC: typecheck, lint, Vitest (70 files, 649 tests), `npm run package` pass. 55UR80 (agent via `ares-inspect`, build `eae9c60`): device steps 1–6 pass; real remote keys while the system keyboard is open not checked. Emulator: **not run**.
- **Review (two-axis, this session):** fixed: keyboard event behind a platform adapter, shared backup widgets in `backup-fields.tsx`, `Field` keys reaching Norigin after editing, `switchTo` lock order, rename not notifying, double "Add", prefill over typing. Not changed: details in the task file.
- **Open problems:** with the real remote: Back and Done pressed on the open system keyboard, and the 1.5 s close when the keyboard hides itself (maintainer).
- **TV state:** `ipvio` restored, `ipvio_plmode` removed, no saved playlists (the app opens on the add screen); build `eae9c60` installed.
- **Next step:** maintainer checks the keyboard with the real remote; open the PR into `dev`.

## Previous task

- **T-023 Several playlists at once, playlist modes, lazy series (#23), branch `feat/T-023-multi-playlist`, merged into `dev` (PR #112).**
- **Decisions (maintainer, 2026-12-12):** plan approved as proposed; storage keys as on Android (`multi` in `ipvio`, `ipvio_plmode` `m_<hash>` not per profile, `ipvio_variants` per profile); screens and callers go to their tasks (notes in T-024, T-028, T-030 to T-033, T-037, T-039, T-046, T-054, T-062, T-063); the agent may install on the 55UR80.
- **Done:** `src/logic/multi-logic.ts`, `playlist-mode-logic.ts`, `area-source.ts`, `movieKey` (+ tests); `src/data/lazy-series.ts`, `variant-pref.ts`, `xtream-api.ts` `episodeList` (+ tests); store: "Also show", further playlists, `rebuild`, content modes, `episodeList` (+ 8 tests); dev page `#playlist` keys 3–5. Docs: task file, CHANGELOG, ARCHITECTURE, notes in later tasks.
- **Test results:** PC: typecheck, lint, Vitest (68 files, 637 tests), `npm run package` pass. 55UR80: steps 1–4 pass with a synthetic server (two 25,500-entry lists merge to 50,750 titles, 7,500 duplicates hidden, 250 series with variants; lazy series 3 seasons in about 1 s; 26.1 MB heap with three lists); rerun on the final build passes too, including a series answer with a nested season (24 of 24 episodes). Emulator: **not run**.
- **Review (two-axis, this session):** fixed: nested episode lists in `episodeList`, a `PlaylistModeLogic` test, `bySource` `shortcut:` (no `shownOf` yet). Maintainer (2026-12-12): the budget also counts further playlists while the active one is parsed, kept as built. Other deviations listed in the task file.
- **TV state:** `dev_m3u_url` restored; test playlists, caches, `ipvio_plmode`, `dev_m3u_url2` removed; `xt_host_health` also lists the PC test server. The final build (569ed2f) is installed.
- **Next step:** maintainer reviews the PR.

## Task before T-023

- **T-022 Xtream backup servers (#22), branch `feat/T-022-host-failover`, merged into `dev` (PR #110).**
- **Decisions (maintainer, 2026-12-12):** streams fail over per stream load (PARITY row "Backup servers during playback"); "visible in Diagnostics" = report hook + dev page `#playlist`; fields and state line to T-024/T-054, export/import to T-063; test seams: logic, `withFailover`, store, player.
- **Done:** `src/logic/host-failover-logic.ts` (+ ported test), `src/data/host-failover.ts` (+ test), store `backups`/`setBackups`/`downServers`/`syncFailover` (`xt_backup_<hash>`, `xt_host_health` in `ipvio`), player `hosts` dep, `main.tsx` `withFailover(providerStream)`, dev page key 2. Docs: task file, CHANGELOG, PARITY (one row), ARCHITECTURE, notes in T-024, T-054, T-058, T-063.
- **Test results:** PC: typecheck, lint, Vitest (63 files, 607 tests), `npm run package` pass. 55UR80: steps 1–4 pass; step 5 passes with mpegts.js and, after the native-error decision, with the native `<video>`; a dropping main server costs 120 s per request (no connect timeout). Emulator: **not run**.
- **Review (two-axis, this session):** fixed: ARCHITECTURE rows, dev page address parsing. Not changed: details in the task file.
- **Decisions after the device run (maintainer, 2026-12-12):** every native `<video>` error counts as server down (done, player test, passes on the 55UR80); the connect timeout is follow-up T-086 (#111).
- **Open problems:** none in T-022; the connect timeout is T-086.
- **TV state:** the agent removed the `ipvio` entry in `localStorage` (reset of the server state) and overwrote `dev_m3u_url` / `dev_backups` (old values not kept); `dev_playback_streams` was empty and is removed again. The clean PR build is installed.
- **Next step:** maintainer reviews PR #110.

## Task before T-022

- **T-021 Xtream source (#21), branch `feat/T-021-xtream-source`, merged into `dev` (PR #109).**
- **Decisions (maintainer, 2026-12-12):** movies and series that arrive while the channels load wait in memory as M3U lines (`shortcut:`); own streaming JSON reader; `ProviderInfo` and `ProviderLogic.sameName` to T-029, `episodeList` to T-023; device run with a synthetic Xtream server by the agent, a real account by the maintainer; progress counts the parsing of waiting parts (ends above the list size).
- **Done:** `src/logic/xtream-logic.ts`, `json-list-reader.ts`, `provider-logic.ts` (+ tests), `src/data/xtream-api.ts` (+ test, fake provider `fake-provider.test-util.ts`), store: get.php → player_api.php fallback, `xt_api_<hash>`, non-M3U and cut-list checks, `fetchOrder`; dev page `#playlist` progress line. Docs: task file, CHANGELOG, ARCHITECTURE, PARITY (two rows, approved), notes in T-023 and T-029.
- **Review (two-axis, this session):** fixed: requests started after a failed or cancelled `write`; a waiting part held twice while parsed. Not changed: details in the task file.
- **Test results:** PC: typecheck, lint, Vitest (61 files, 577 tests), `npm run package` pass. 55UR80: synthetic provider (20,000 channels, 60,000 movies, 10,000 series, 30 MB JSON): get.php 884 → API, 90,000 items in 27–31 s, peak 38.8 MB heap, 35.5 MB kept; progress grows throughout. Real account, cancel on the device, emulator: **not run**.
- **Open problems:**
  - A real provider account on the 55UR80 (maintainer, device steps in the task file).
  - Chromium 53 / Node 0.12: the JSON reader and parallel service requests are unmeasured (T-082).

## Task before T-021

- **T-020 M3U parser and M3U URL source (#20), branch `feat/T-020-m3u-source`, merged into `dev` (PR #108).**
- **Decisions (maintainer, 2026-12-12):** episodes stay plain arrays (no `EpisodeTable`); parse side of `CatchupLogic` + `pl_<hash>.cu` written after each parse (rest in T-039); device run with a synthetic 100,000-entry list, agent may install; test seams: parser API, logic modules, store with the real parser; `LoadLogic.FACTOR` 2.3 on webOS (PARITY row "Playlist size limit"); the series key follows Android's ICU regex classes (protected area, approved after the review).
- **Done:** `src/data/m3u-parser.ts` (+ test), `src/data/catchup.ts`, `src/logic/live-url-logic.ts`, `group-pattern-logic.ts`, `catchup-logic.ts` (+ tests), `playlist-logic.ts` rest (+ test), `models.ts` (`pickVariant`, `epTitle`, `catchup`, `PlaylistScan`), store wired (`normalizeUrl`, error rules, `.cu`), app store instance in `main.tsx`, `listed` to the player, dev page `#playlist` Yellow/Blue. Docs: task file, CHANGELOG, PARITY (one row), ARCHITECTURE, notes in T-024, T-029, T-039, T-056, T-061, T-064.
- **Review (two-axis, this session):** fixed: unrecognised errors retried (parser bugs), Android's ICU regex classes (`\s`, `\b` Unicode) for series ids, stale shortcut comments, `listed` memo, dead re-export, a name. Not changed: details in the task file.
- **Test results:** PC: typecheck, lint, Vitest (57 files, 539 tests), `npm run package` pass. 55UR80: 100,000 entries (19.8 MB) downloaded, parsed and stored in 14.2–14.8 s, peak 35.5 MB heap, 1.67–2.26 heap bytes per list byte; `.cu` written; device steps 5–6 (refused address, unknown host not retried) pass. Emulator: **not run**.
- **Open problems:**
  - Chromium 53: the lowered `\p{…}` word class and the parse speed are unmeasured (T-082).
  - `listed` stays false until T-025 loads the saved list at start.
  - The issue names T-066 for M3U files; the file import is T-064 (note there).

## Task before T-020

- **T-019 Playlist store and cache (#19), branch `feat/T-019-playlist-store`, merged into `dev` (PR #107).**
- **Decisions (maintainer, 2026-12-12):** Models.kt types, LangTagLogic and TitleText ported here, the parser tests and the full download → parse timing move to T-020; the cache keeps Android's v6 bytes in IndexedDB chunks; the list is parsed while it downloads, no Range resume (PARITY row); the gzipped whole list only where `CompressionStream` exists (PARITY row, webOS 4 to 6 without it).
- **Done:** `src/logic/` `models.ts`, `playlist-cache-io.ts`, `load-logic.ts` (+ `LoadFun`), `playlist-count-logic.ts`, `line-pump.ts`, `lang-tag-logic.ts`, `title-text.ts`, `parental-logic.ts` (`isAdult`), `playlist-logic.ts` (`PlaylistError`, `httpError`), all with tests; `src/platform/memory.ts`; `src/data/chunk-file.ts`, `src/data/playlist-store.ts` (+ 14 tests, stand-in line parser); dev page `#playlist` (`src/ui/playlist-page.tsx`, `main.tsx`). Docs: task file, CHANGELOG, PARITY (two rows), ARCHITECTURE (playlist store in section 6), notes in T-020, T-021, T-024, T-025.
- **Review (two-axis, this session):** fixed: gzip copy charset, gzip committed before the cache, cancel during the cache read rejected `load`, no heap guard on the cache read, whole cache built in memory before writing, int range in `PlaylistCountLogic.decode`; chunk layer split into `chunk-file.ts`. Not changed: details in the task file.
- **Device run (maintainer asked, 2026-12-12):** 55UR80 steps 1–7 pass (agent via `ares-inspect`). 100,000 entries: write 8–9 s, read 6.4–7.6 s (8.9 s cold), 38 MB heap; cache survives a restart. Fixed on the way: hand-coded UTF-8 (TextEncoder/TextDecoder 80/38 µs per call); write 51 → 8 s, read 25 → 6 s.
- **Decisions (maintainer, 2026-12-12, after the device run):** the guard also checks the bytes of the shown languages against the budget (webOS 25 freezes `usedJSHeapSize`); the native `Array.prototype.push` is restored at start (`index.html` + `src/platform/native-push.ts`), because core-js replaces it on every Chrome. Both done and checked on the 55UR80.
- **Test results:** PC: typecheck, lint, Vitest (52 files, 493 tests), `npm run package` pass. 55UR80: as above. Emulator: **not run**.
- **Open problems:**
  - The real download → parse budget needs T-020's parser.
  - `LoadLogic.FACTOR` (0.65) is Android's; the JS heap per list byte is unknown until T-020.

## Task before T-019

- **T-018 TLS fallback with consent dialog (#18), branch `feat/T-018-tls-fallback`, merged into `dev` (PR #106).**
- **Decisions (maintainer, 2026-12-12):** trigger is a hostname mismatch only, recognised from Node's error text through the JS service (the planned "any failed https" PARITY row dropped); playback partial (agreed hosts play over http, a mismatch during playback is not detected; PARITY row); dialog focuses Cancel first (PARITY row); test seams: logic and `tls-fallback.ts` with a mocked `httpStream`.
- **Done:** `src/logic/tls-fallback-logic.ts` (+ ported test), `src/data/tls-fallback.ts` (+ test: `ipvio_tls`, `providerStream`, `playUrl`, pending host), `src/ui/tls-consent-dialog.tsx` in `App`, `initTls` in `main.tsx`, player loads `playUrl`, `#http` keys 1/0. Docs: task file, CHANGELOG, PARITY (one row dropped, two added), ARCHITECTURE, notes in T-019, T-021, T-061, T-078.
- **Review (two-axis, this session):** fixed: dialog missed a host queued before it mounted, dev page used `localStorage` directly, CSS, a name. Player gap decided by the maintainer.
- **Test results:** PC: typecheck, lint, Vitest (44 files, 440 tests), `npm run package` pass. One unexplained single test failure in one full run (9 reruns clean). 55UR80 (agent via `ares-inspect`): device steps 1–6 pass (Node's mismatch text on webOS 25, Cancel focused, choice stored and kept across a restart, agreed host requested over http first). Emulator: **not run**.
- **Open problems:**
  - Node 0.12's mismatch wording on webOS 4 is not measured (T-082).
  - No provider caller yet; T-019 is the first.
  - The dialog inside the app (English) is unchecked on the TV until T-019 calls `providerStream`; badssl's http redirects to https, so no successful http answer was seen.

## Task before T-018

- **T-017 HTTP layer: browser first, service fallback (#17), branch `feat/T-017-http-layer`, merged into `dev` (PR #105).**
- **Decisions (maintainer, 2026-12-12):** plan approved as proposed (PlaylistUaLogic port, `src/platform/http.ts` browser first with the service for User-Agent/Referer/Cookie or a failed `fetch`, service `http` with base64 chunks and an acknowledgement window of 8, dev page `#http`); test seams agreed; `@types/node` 24.19.5 added as a dev dependency for the service test; the agent may install on the 55UR80.
- **Done:** `src/logic/playlist-ua-logic.ts` (+ ported test), `src/data/playlist-ua.ts` (+ test), `src/platform/http.ts` (+ test), `src/platform/luna.ts` (`lunaSubscribe`, `serviceSubscribe`, `hasLuna`, 30 s call timeout), `service/http.js` (+ `scripts/service-http.test.ts`), `service/service.js` (`http`, `httpAck`), `services.json`, `src/ui/http-page.tsx` at `#http`, `src/main.tsx`. Docs: task file (decisions, review, results, device steps), CHANGELOG, ARCHITECTURE (HTTP layer in section 6), notes in T-019, T-061, T-069, T-073. Lockfile: only `@types/node` and `undici-types` added (npm on Windows dropped the optional `esbuild` entry again; restored).
- **Review (two-axis, this session):** fixed: service address check, OkHttp gzip and redirect header rules, Set-Cookie joined, two error-path leaks in `http.ts`, small clean-ups. Not changed: a CORS-blocked POST is sent again by the fallback (`shortcut:`), one idle timeout (`shortcut:`); details in the task file.
- **Test results:** PC: typecheck, lint, Vitest (42 files, 422 tests), `npm run package` pass. 55UR80 (webOS 25, agent via `ares-inspect`): VLC User-Agent reaches httpbin through the service; 100 MiB in 9.5 s via `fetch`, 13.6–13.8 s via the service, JS heap about 2 MB; cancel stops and the service exits; bad address refused. Emulator: **not run**.
- **Open problems:**
  - webOS 25 applies no CORS to the packaged app, so the CORS criterion is only partly verified (fallback forced by a failing `fetch`); webOS 4 / Chromium 53 (streams, `Headers.forEach`, no `AbortController`) and Node v0.12.2 are untested (T-082).
  - Whether other apps can call the service commands on the Luna bus is unverified.

## Task before T-017

- **T-016 JS service scaffold and Luna bridge (#16), branch `feat/T-016-js-service`, merged into `dev` (PR #104).**
- **Decisions (maintainer, 2026-12-10):** plan approved as proposed: service in plain ES5 (LG: Node v0.12.2 on webOS 4.x), `lunaCall` over `PalmServiceBridge` (no webOSTV.js dependency), dev page `#service`, `ares-package dist service`, ESLint parses `service/**/*.js` as ES5. Agent may install on the 55UR80.
- **Done:** `service/` (`services.json`, `package.json`, `service.js` with `ping`/`version`), `src/platform/luna.ts` (+ test), `src/ui/service-page.tsx`, `scripts/service.test.ts`, `scripts/package.mjs`, `eslint.config.js`, `src/main.tsx`. Docs: task file, CHANGELOG, ARCHITECTURE (Node table, lifetime).
- **Review (two-axis, this session):** fixed: stale Node pointers (ARCHITECTURE, ADR 0003), `shortcut:` for the missing `lunaCall` timeout, Node 0.12 built-ins in the notes, test regex, names. Not changed: details in the task file. Maintainer (2026-12-10): lifetime criterion met as "lives per call"; Node criterion met with LG values, webOS 4 checked in T-082 (note added); `version` stays in `service/package.json`.
- **Test results:** PC: typecheck, lint, Vitest (38 files, 383 tests), `npm run package` pass. 55UR80 (agent via `ares-inspect`): Node v16.20.2; service exits 5 s after its last call (4 s same pid, 5 s new); cold start 0.9–1.0 s (1.6 s after install), warm 7–8 ms; answers from the hidden app. Emulator: **not run**.
- **Open problems:**
  - The 55UR80 now runs webOS 25 (`sdkVersion` 10.3.2); CLAUDE.md and the PR template updated (maintainer, 2026-12-10). webOS 23's Node v12 and Chromium 94 are not covered by a device.
  - Node v0.12.2 on webOS 4 is from LG's docs, not measured (no emulator).

## Task before T-016

- **T-015 Playback positions and resume (#15), branch `feat/T-015-playback-positions`, merged into `dev` (PR #103).**
- **Decisions (maintainer, 2026-12-09):** scope approved as proposed: positions live in `ipvio_watch`, `ipvio_eprog`, `ipvio_resumelog` (Android `WatchStore`, `EpProgress`, `ResumeLog`); `ipvio_playback` (`PlaybackPrefs`, quality) moves to T-046; Android has no resume prompt, criteria reworded; next-episode entry to T-044, `WatchStore.target` to T-032. Test seams: `ResumeLogic`, `RecentSortLogic`, the stores over `memoryStore`; screen wiring in the browser and on the TV.
- **Done:** `src/logic/resume-logic.ts` (+ `EpisodeLogicTest` cases), `src/logic/recent-sort-logic.ts` (+ `RecentSortLogicTest`, stable on Chromium 53), `src/data/watch.ts` (`watchStore`, `epProgress`, `resumeLog`, `saveProgress`) with tests; `PlayReq` `itemId`/`startMs`/`season`/`episode`; player saves every 5 s, when hidden and on close, starts at `startMs`; `App` gets `store`/`profile` from `main.tsx`; dev placeholder "Continue watching" row. Docs: task file, CHANGELOG, ARCHITECTURE, notes in T-030, T-032, T-034, T-044, T-046, T-052, T-058, T-063.
- **Review (two-axis, this session):** fixed: `saveProgress` now follows Android's two branches (`listed` flag, `false` until T-019); German log keys in the docs; ARCHITECTURE rows; placeholder takes store/profile from `App`. Not changed: details in the task file. Android never writes `(0, 0)` progress for a movie that is in the playlist (likely an Android bug); maintainer (2026-12-09): keep it as Android.
- **Test results:** PC: typecheck, lint, Vitest (36 files, 376 tests), `npm run package` pass. Headless desktop Chrome 158 on the built bundle from `file://`: 14/14 (resume at the seeded position, 5 s tick, hide, Back, 30 s minimum, log). 55UR80 (agent via `ares-inspect`): device steps 1–6 pass (21/21 checks, real app switch and full close). Emulator: **not run**.
- **Open problems:**
  - Found on the 55UR80, belongs to T-014/T-041: Right presses in quick succession lose steps on the TV (20 presses 0.9 s apart moved about 12 steps on "HLS TS Big Buck Bunny"); likely the TV's own HLS player reports the old position until a seek lands, and the T-014 seek starts from `position()` (unverified). Android avoids this with its scrub target (T-041).
  - `localStorage` is written every 5 s while a movie plays (two small entries).
- **Next step:** maintainer reviews PR #103.

## Task before T-015

- **T-014 Player screen skeleton with basic controls (#14), branch `feat/T-014-player-skeleton`, merged into `dev` (PR #102).**
- **Decisions (maintainer, 2026-12-09):** live resume reloads instead of seeking to the live edge (PARITY entry); scope approved as proposed: skeleton only (OK play/pause, Left/Right ±10 s at once, media keys, minimal bar with Play/Pause and Aspect, Back, pause while hidden); `PlayReq` gets title and url; `General` reads `aspect`; the dev placeholder lists the test streams. Scrubbing, seek step, digits, zapping and the full OSD stay with T-041/T-042.
- **Done:** `src/logic/aspect-logic.ts` (+ `AspectLogicTest` port, `area` per mode), `RetryLogic.message` (+ test), `src/ui/player-screen.tsx`/`.css`, `App` renders the player for `nav.play`, `general.ts` `aspect`, placeholder stream row. Docs: task file (decisions, review, test results, device steps), CHANGELOG, ARCHITECTURE, notes in T-041, T-042, T-053.
- **Review (two-axis, this session):** fixed: a reconnect or first load while hidden played in the background; FF/Rewind under the aspect popup; held media keys repeated; failure text translated twice; reconnect message moved to logic. Not changed: details in the task file.
- **Test results:** PC: typecheck, lint, Vitest (33 files, 343 tests), `npm run package` pass. Headless desktop Chrome 158 on the built bundle from `file://`: 26/26 (VOD, live, seek, aspect, hide/show, Back frees the `<video>`, 404 retries and error). 55UR80 (agent via `ares-inspect`): 23/23 scripted checks, real app switch pauses and resumes (after fixing `onVisibility`: `document.hidden` is always false on webOS 23, now `visibilityState`), 10/10 open-and-Back rounds with the decoder freed. Maintainer: aspect modes look right, real Home key works. Not run: network unplug, FF/Rewind on a standard remote, own live `.ts`, T-013 steps. Emulator: **not run**.
- **Open problems:**
  - Whether `videoWidth/videoHeight` give the display ratio for anamorphic streams on webOS is unverified (Chromium applies the pixel ratio on the PC).
  - The T-012 matrix and the T-013 device steps are still open; they run with this screen now.

## Task before T-014

- **T-013 Player engine interface and implementations (#13), branch `feat/T-013-player-engine`, merged into `dev` (PR #101).**
- **Decisions (maintainer, 2026-12-09):** provisional engine table while the T-012 matrix is open (native first, dash.js for `.mpd`, mpegts.js for `.ts`, in `src/player/select.ts`); hls.js, mpegts.js, dashjs moved to dependencies; native (and dash.js) errors always retried as network errors, PARITY entry. Test seams agreed: pure logic plus `player.ts` with a fake engine.
- **Done:** `src/logic/playback-logic.ts`, `player-logic.ts`, `buffer-logic.ts` (Android tests ported), `retry-logic.ts` (`PlayerScreen.kt` retry, watchdog, live-end rules); `src/player/` (`engine.ts`, `select.ts`, `video.ts`, `native.ts`, `hls.ts`, `mpegts.ts`, `dash.ts`, `engines.ts`, `player.ts` with `createPlayer`); `src/platform/network.ts`; probe uses `src/player/dash.ts`. Docs: task file, CHANGELOG, ARCHITECTURE, PARITY (two rows), spike doc (provisional table), notes in T-014, T-043, T-046, T-048, T-053.
- **Review (two-axis, this session):** fixed decoder code 4006 → 4004 (checked in the Media3 jar), live-end counter reset per stream, resume position kept when a VOD fails before its first frame, named limits, "variant" wording. Not changed: details in the task file.
- **Test results:** PC: typecheck, lint, Vitest (32 files, 333 tests), `npm run package` pass. Headless desktop Chrome 158 (Vite dev server): all four engines play their formats, one `<video>` at a time, 404 handling per engine, native retry timing 1.5/3/4.5 s. Built legacy bundle, 55UR80, emulator: **not run** (no screen uses the player until T-014).
- **Open problems:**
  - The T-012 matrix is still empty; the engine table is provisional and ADR 0008 stays proposed.
  - Whether webOS fires `online` after a network drop, and whether the engines run on Chromium 53, is unverified.
  - Links without an extension (raw TS on some Xtream/M3U servers) go to native; the matrix decides whether that plays.
- **Next step:** maintainer reviews PR #101; device steps run with T-014's debug screen.

## Task before T-013

- **T-012 Spike: playback capability matrix on the 55UR80 (#12, `ready-for-human`), branch `feat/T-012-playback-probe`, merged into `dev` (PR #100).** The agent part: tools and document; the measurements are the maintainer's.
- **Decision (maintainer, 2026-12-09):** hls.js 1.7.5, mpegts.js 1.8.2 and dashjs 5.3.0 added as pinned devDependencies for the spike (they ship in the `.ipk` as lazy chunks; licences in `THIRD_PARTY_NOTICES.md` and `licenses/`).
- **Done:** dev probe `index.html#playback` (`src/ui/playback-page.tsx`): four engines, start/zap time from the key press, track lists and switching, SourceBuffers with an audio `timestampOffset` shift, frames (prefixed counters on Chromium 53), JS heap, second muted `<video>` on the same stream, Capabilities (`canPlayType` / `isTypeSupported`). Test streams and the parser for the maintainer's own streams (`dev_playback_streams` in localStorage, never committed) in `src/ui/playback-streams.ts` with a test. `docs/spikes/playback.md` (procedure, public streams, empty matrices, PC baseline and findings, open decisions). Task file, CHANGELOG, ARCHITECTURE.
- **Review (two-axis, this session):** fixed: hls.js ran its transmuxer on the main thread (ESM build has no inline worker; now `workerPath` to the shipped `hls.worker.js`); zap time started after the previous engine was stopped; second player started a possibly unplayable next stream and could start twice; stale stats after a failed start or Stop; stream list re-read every render; names (`errorText`, `disposeVideo`, `TrackedBuffer`, `muted` flag). Doc: memory, offset-gap, first-run and coverage caveats, PARITY hardware audio check. Not changed: three similar `stop` closures (spike code); engines in `src/ui/` and as devDependencies until T-013.
- **Test results:** PC: typecheck, lint, Vitest (23 files, 262 tests; 26 files, 282 tests after merging `dev` with T-011), `npm run package` pass; `.ipk` 1.52 → 2.09 MB. Headless Chrome 158 on the built bundle from `file://`: 9/9 engine cases play. 55UR80 (2026-12-09, maintainer): the probe loads and plays; matrix results not recorded yet. webOS 4 emulator: **not run**.
- **Open problems:**
  - dash.js 5.3.0's modern ESM build breaks when bundled (Babel object-rest helper + minifier: `t.indexOf is not a function`); the probe ships the prebuilt ES5 build unchanged as a script. T-013 must keep that or fix the build.
  - Whether the engines and the hls.js worker run on Chromium 53 (webOS 4) is unverified; the emulator needs VirtualBox.
  - No public stream for raw TS live, catch-up, DTS, AC-3/HEVC in TS or DASH, or a redirected HLS/TS playlist: provider streams needed.
- **Next step:** maintainer runs the device test steps in the task file, fills `docs/spikes/playback.md` (matrix, chosen engines, audio delay, dual view, hardware audio), then ADR 0008 moves to accepted.

## Task before T-012

- **T-011 Shared component library and icons (#11), branch `feat/T-011-components`, merged into `dev` (PR #99).**
- **Decision (maintainer, 2026-12-09):** plan approved as proposed: icons, widgets, cards, overlays, loading overlay as a display component, own virtual grid (no dependency), gallery at `index.html#components`; `Field` to T-024, `LangPicker`/`LoadFun` to the playlist tasks, `MenuIcon` to T-027.
- **Done:** `src/ui/icons.tsx` (75 icons as SVG), `components.tsx`, `cards.tsx`, `overlays.tsx` (popup, card menu, dialog, toast in a body layer), `loading-overlay.tsx`, `design-preview.tsx`, `virtual-grid.tsx` + `src/logic/virtual-window.ts`, `src/logic/card-logic.ts`, `gallery-page.tsx`/`.css`, `components.css`; `focus.ts` (`onArrow`, reveal on focus, `useFocusTrap`, `currentFocusKey`, real pointer moves only); `i18n` `tr`/`langCode`; theme units `--dp`/`--sp`/`--dpx`; `App.tsx` uses the shared toast (no `lang` prop). Docs: task file, CHANGELOG, ARCHITECTURE, notes in T-019, T-024, T-027, T-051.
- **Review (two-axis, this session):** fixed: virtual grid clamping, re-measuring, `SmoothSpec` peek and easing, card menu anchored to a grid card, `pad`; failed image hidden in reused cells; slow hint focus boundary; DesignPreview spacing and probe label; hand-overs to T-030 (`EmptyState`, `screenEnter`) and T-033 (live card favourite). Judgement calls kept (details in the task file).
- **Test results:** PC: typecheck, lint, Vitest (25 files, 278 tests), `npm run package` pass. Headless Chrome on the built bundle from `file://`: 33/33 (details in the task file), Arabic mirrored and Left moves forward. 55UR80 (2026-12-09): deployed, gallery renders with 75 icons; maintainer's visual check: looks good; fps and memory **not measured**. Emulator: **not run**.
- **Open problems:**
  - 60 fps and flat memory for the 20,000-item grid: measured on the PC only (heap flat after GC); on the 55UR80 checked visually (looks good), not measured.
  - Focus entering a virtual grid returns to the last focused card, not the nearest one (`shortcut:`).
  - JavaScript grew 102 → 160 kB (11 kB is the Unicode letter class of `initialsOf`).
- **Next step:** maintainer reviews PR #99; optional: measure fps and memory on the 55UR80 (device step 7).

## Task before T-011

- **T-010 App shell, screen routing and webOS lifecycle (#10), branch `feat/T-010-app-shell`, merged into `dev` (PR #98).**
- **Done:** `src/logic/nav-logic.ts` (screen priority of `MainActivity.kt`, detail trail, `back` per screen, `homeSignal`, `closePlayer`, `exitNow`), `src/logic/startup-logic.ts` (ported with `StartupLogicTest`), `src/ui/back.ts` (`useBack` = Compose `BackHandler`, key repeats ignored), `src/platform/lifecycle.ts` (`visibilitychange`, `webOSRelaunch`, `window.close()`, `location.reload()`), `src/data/general.ts` (`lang`, `confirm_exit`), `indexForSetting` (`Lang.index`), `setRtl`, `src/app/App.tsx` shell with the exit toast, `src/app/placeholder.tsx` dev stand-in screens. Docs: task file, CHANGELOG, ARCHITECTURE, note in T-014.
- **Review (two-axis, this session):** fixed: Back key auto-repeat skipped the exit confirmation; quit-at-once vs confirm-exit decided in logic; `shortcut:` comments. Not changed: Back order (matches Compose), overlays only a documented slot, dev placeholder state changes by hand.
- **Test results:** PC: typecheck, lint, Vitest (22 files, 258 tests), `npm run package` pass. Headless Chrome on the built bundle from `file://`: 13/13 (routing, Back walk, live player to Live TV, relaunch, exit toast and quit, held Back). 55UR80 and emulator: **not run**.
- **Decisions (maintainer, 2026-12-09):** relaunch = Android `homeSignal` (criterion reworded); pause on hide moves to T-014 (criterion added there); overlays stay a comment slot until their tasks.
- **Open problems:**
  - Settings read for profile 0 only (T-055); start tab Home (T-052); `adding`/list/Boomer flags are stand-ins (T-019, T-024, T-059).
  - Whether `navigator.language` on webOS follows the TV menu language is unverified.
- **Next step:** maintainer runs the device test steps (task file, PR #98) on the 55UR80 and reviews the PR.

## Earlier task

- **T-009 Secrets at rest (#9), branch `feat/T-009-secrets`, merged into `dev` (PR #97).**
- **Done:** `src/data/secrets.ts` ports `Secrets.kt`: `createSecrets(subtle, keyStore)` with async `encrypt`/`decrypt` (`v1:<iv>:<ct>`, AES-256-GCM, same token format as Android) and `plainFallback`; the app instance `secrets` keeps the non-extractable key `ipvio_secrets_v1` in its own IndexedDB database `ipvio_secrets`. A key that cannot be saved counts as no key and is retried next call. Tests in `src/data/secrets.test.ts` (7). Dev check page `index.html#secrets` (`src/ui/secrets-page.tsx`). Cross-references: T-019 (wire `lists_enc`/`pending_enc`/`lists_enc_unreadable`), T-054 (plain-text hint on the Playlists page).
- **Review (two-axis, this session):** fixed: dev page went through `localStorage` directly (now `localStorageStore`) and used an `ipvio_*` name (now `dev_secrets_probe`); module doc on when `plainFallback` is set (an encrypt error with a key returns null without the flag, like Android); `!` assertions, `tagLength` only in decrypt, names; `LargeStore` doc mentions the key database; T-019 cross-reference.
- **Test results:** PC: lint, typecheck, Vitest (18 files, 232 tests), `npm run package` pass. Headless desktop Chrome on the built bundle from `file://`: `crypto.subtle` present, round trip PASS, key survives a browser restart PASS, with `crypto.subtle` hidden the fallback shows and `plainFallback` is true. 55UR80 (2026-12-09): round trip PASS from `file://`, key survives a full app close and relaunch PASS. webOS 4 emulator: **not run** (VirtualBox not installed).
- **Decisions (maintainer, 2026-12-09):** approach approved; names `ipvio_secrets` / `ipvio_secrets_v1` final; "Diagnostics" = `plainFallback` flag plus the T-054 hint, like Android; notes added to T-073 and T-074 (VPN is removed, no note). Details in the task file.
- **Open problems:**
  - Verified on the 55UR80 (webOS 23). Unverified on webOS 4: `crypto.subtle` on `file://` and storing a `CryptoKey` in IndexedDB on Chromium 53; the emulator needs VirtualBox. If the key cannot be stored, the app stays on plain text (`plainFallback`), nothing is lost.
- **Next step:** the webOS 4 emulator test (task file step 4) once VirtualBox and the emulator are installed.

## Older task

- **T-006 Spatial navigation and remote keys (#6), branch `feat/T-006-spatial-nav-keys`, merged into `dev` (PR #96).**
- **Decision:** the maintainer approved (2026-12-09) `@noriginmedia/norigin-spatial-navigation-core` 4.2.1 (MIT, pulls `lodash-es`) plus an own Preact hook; no React package, no `preact/compat` alias, no build config change.
- **Done:** `src/platform/keys.ts` (webOS key codes, `keyName`, `digitOf`), `src/logic/long-ok.ts` (`Keys.kt` long OK, 350 ms, decided on release), `src/ui/focus.ts` (`initFocus`, `setFocus`, `FocusContext`, `useFocusable`: OK on release, long OK, Menu key up the ancestors, pointer hover and short/long press), dev key test screen `src/ui/keys-page.tsx` at `index.html#keys`, `initFocus()` in `main.tsx`. Licences of Norigin and lodash-es in `licenses/` and `THIRD_PARTY_NOTICES.md`. Lockfile: only the two new packages added (npm on Windows had also dropped the optional `esbuild` entry; restored).
- **Test results:** PC: lint, typecheck, Vitest (17 files, 225 tests), build and `npm run package` pass. Headless desktop Chrome on the built legacy bundle from `file://`: navigation, short/long OK, Menu, Back, Red, pointer hover, short and long pointer press pass (11 checks). 55UR80 (2026-12-09, Magic Remote): keys, Back, short and long OK, pointer hover and press pass (see task file); emulator not run.
- **Review (two-axis, this session):** fixed: pointer long press, Menu on ancestors, pointer only on elements with an action (no container flicker), `long-ok.ts` moved to `src/logic/` (ARCHITECTURE §3), unused hook options removed, `key` props. Not changed: a lost OK key-up (system overlay) leaves Norigin's press counter set, so the next OK press is not timed as a new press until a key-up arrives; `parentFocusKey` changes after mount are not applied; no shared focus-ring style yet (components, T-011).
- **Open problems:**
  - Channel up/down 33/34 confirmed on the 55UR80. LG remotes have no Menu key; 93 (PC ContextMenu) stays a `shortcut:` in `keys.ts`. Media keys not tested (no standard remote).
  - Pointer hover and one entry per pointer press confirmed on the 55UR80; whether the 300 ms de-dup in `focus.ts` is ever needed was not recorded. The webOS 4/6 emulator smoke test not run.
  - Whether webOS sends both a key OK and a click for one press in pointer mode is undocumented; `focus.ts` drops a second activation from the other source within 300 ms (`shortcut:`).
  - Norigin `rtl` is not wired to the Arabic direction yet (T-010 app shell).
  - `THIRD_PARTY_NOTICES.md` does not list Preact (MIT, bundled since T-001).
- **Next step:** maintainer runs the device test steps in the task file and reviews the PR.

## Oldest task

- **T-005 Design tokens, scaling and fonts (#5),** branch `feat/T-005-design-tokens`, merged into `dev` (PR #93).
- **Done:** the Android design system is ported to `src/ui/`: `color.ts` (ARGB helpers, Oklab `lerp` like Compose, `toCss`), `theme-math.ts` (`ThemeMath.kt`), `scale.ts` (`DesignK.kt` plus the `General.kt` "Adjust screen" inset), `look.ts` (`Look.kt`), `tokens.ts` (`Ui.kt` `Tok`/`DS`, `PlayerTheme.kt` `PT`), `fonts.ts` + `fonts.css` (Outfit/Inter, `tnum` class), `brand.tsx` (`Brand.kt`), `theme.ts` (CSS variables on `:root`), `tokens-page.tsx` (dev preview at `index.html#tokens`). Licences ship in the `.ipk` (`scripts/package.mjs`). ADR 0009 accepted by the maintainer.
- **Review fixes (this session):** after a two-axis review of PR #93: Oklab colour blending with alpha (card, focus and primary button colours now match Compose); fit insets; `TNUM`; `BrandMark`; `parseHex` takes a sign like Kotlin; `theme.test.ts`; notices and licences copied into the `.ipk`; PARITY entry for "Kompakt"/"Leicht"; removed the unused `Design` object, `BLACK` re-export and `applyTheme` root parameter; less duplication in `look.ts`; ARCHITECTURE, ADR 0009, CHANGELOG and task file updated.
- **Changed files (review fixes):** `src/ui/{color,scale,theme,theme-math,look,tokens,tokens-page}.ts(x)`, `src/ui/{color,scale,theme-math}.test.ts`, `src/ui/theme.test.ts`, `src/ui/brand.tsx`, `src/ui/brand-mark.png`, `src/ui/fonts.css`, `src/main.tsx`, `scripts/package.mjs`, `THIRD_PARTY_NOTICES.md`, `docs/PARITY.md`, `docs/ARCHITECTURE.md`, `docs/adr/0009-fixed-viewport-scale.md`, `CHANGELOG.md`, `docs/tasks/T-005-design-tokens.md`.
- **Test results:** on the PC, after merging `dev` (T-007, T-008): lint, typecheck, Vitest (15 files, 198 tests), build and `npm run package` pass; the `.ipk` contains the notices and both OFL files. Device test on the 55UR80 and the emulator smoke test: **not run**.
- **Open problems:**
  - The contrast and accent-derivation tests use values computed from the formula, not from running the Kotlin code.
  - `lerp` skips Compose's Float16 packing of the Oklab values (a channel can differ by 1 at a rounding edge); marked `shortcut:` in `color.ts`.
  - From T-001: TypeScript stays on 6.0 for typescript-eslint; Prettier ignores Markdown.

## Task before T-005

- **T-007 i18n: Dict*.kt → JSON converter and I18nCore port (#7),** branch `feat/T-007-i18n`, merged into `dev` (PR #94). Review fixes applied; lint, typecheck, Vitest (151 tests after merging `dev`) and build green on the PC. The Arabic layout criterion stays open until the app shell exists.
- **Done (T-007):** `scripts/dict-to-json/` (`dict-convert.ts` rules + `convert.mjs` CLI), `src/i18n/` (`codes.ts`, `i18n-core.ts`, `direction.ts`, `index.ts`), 11 generated `src/i18n/*.json` (2060 rows each, German is the key, no `de.json`). Ported tests: `i18n-core.test.ts`, `dict-convert.test.ts`, `direction.test.ts`. Output verified reproducible byte-for-byte from a clean Android `f4a0360` checkout via plain `node scripts/dict-to-json/convert.mjs <android-stream-dir>`.
  - Fixed issues left in the earlier draft of these files: a `PLACEHOLDER` global-regex `lastIndex` bug that made every placeholder pattern fail to match (reset `lastIndex` in `compilePattern`); `replaceAll` (ES2021) → `.replace(/\\n/g, …)` for the ES2020 lib; `.ts` extension on the `codes` import so plain `node` runs the converter as its docstring says; unused imports/type; `noUncheckedIndexedAccess` assertions in the converter test.
  - Review fixes (PR #94): `[\s\S]` replaces the regex `s` flag (Chromium 53); Android's per-language memo ported; dropped Android raw-row tests ported as `checkBlocks`, run by `convert.mjs`; converter uses language codes instead of bare indices; `codes.ts` imported directly (no re-exports, `src/` no longer imports `scripts/`); ADR 0005 cited for German-as-key; doc comments fixed in `direction.ts` and `index.ts`; `ARCHITECTURE.md` updated.
- **Changed files (T-007):** `scripts/dict-to-json/{dict-convert.ts,dict-convert.test.ts,convert.mjs}`, `src/i18n/{codes.ts,i18n-core.ts,i18n-core.test.ts,direction.ts,direction.test.ts,index.ts,*.json}`, `CHANGELOG.md`, `docs/ARCHITECTURE.md`, `docs/tasks/T-007-i18n.md`, `docs/tasks/WORK_STATE.md`.
- **Open (T-007):** no UI consumes the dictionaries yet — wiring `translate`/`setLanguage` (and a `tr` shorthand) into settings and screens (Android `Lang.index`/`Lang.tr`) is a later task; no 55UR80 device test for this task. No `docs/PARITY.md` entry: lookup, fallbacks, placeholders and RTL all match Android (the missing-key `console.warn` is an addition, not a degradation).
