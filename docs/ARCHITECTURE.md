# Architecture

How the webOS app is built: its parts, the layers inside the web app, the rules between them, and how it is built and packaged. Written against the scaffold of T-001 (version 0.0.1). Parts that do not exist yet are marked **planned**, with the task that creates them. Decisions are in [`docs/adr/`](adr/) (list in [section 9](#9-architecture-decisions)), terms in [`GLOSSARY.md`](../GLOSSARY.md), the project rules in [`CLAUDE.md`](../CLAUDE.md).

## 1. Goal

A port of the Android IPVIO Stream app, reference version 1.4.8 (`f4a0360`), to LG webOS TVs: the same screens, remote keys, strings and features, with every gap recorded in [`PARITY.md`](PARITY.md) ([ADR 0006](adr/0006-parity-reference-and-gaps.md)). The structure below serves that goal: logic is ported from Android with its tests ([ADR 0002](adr/0002-hand-port-logic-with-tests-as-oracle.md)), data stays compatible with Android ([ADR 0004](adr/0004-storage-mirrors-android.md)), and webOS specifics stay behind adapters.

## 2. Context

```
                     LG TV (webOS 4.0+)
 ┌────────────────────────────────────────────────────────┐
 │  Web app  com.ipvio.stream.webos                       │
 │  (system Chromium, loaded from file://)                │
 │        │  Luna bus                                     │
 │        ▼                                               │
 │  JS service  com.ipvio.stream.webos.service            │
 │  (Node on the TV, same .ipk)                           │
 └────────────────────────────────────────────────────────┘
        │                                  │
        ▼                                  ▼
 Playlist providers (source types   Phone browser on the LAN
 M3U, Xtream, Stalker), TMDB / OMDb, (phone remote, ports 8765–8775,
 ESPN, subtitle sites, Google Drive, planned, T-063)
 GitHub Releases
```

- **User**: controls the app with the LG remote (standard or Magic Remote pointer), and a phone browser for the phone remote.
- **Web app**: everything the user sees. It runs in the TV's Chromium (Chromium 53 on webOS 4, [ADR 0007](adr/0007-minimum-webos-4.md)).
- **JS service**: a Node program in the same `.ipk` that does what a browser may not: requests with forbidden headers or without CORS, listening on a LAN port, writing files ([ADR 0003](adr/0003-js-service-as-network-fallback.md)). The web app tries the browser first and uses the service only as a fallback.
- **External systems**: the same as on Android; the user supplies the playlists and the TMDB / OMDb keys.

## 3. Layers

The web app has four layers, all in `src/`. The JS service is a separate program next to them.

```
 ┌───────────────────────────────────────────────┐
 │ UI           src/app/, src/ui/                │  Preact components, screens, focus
 ├───────────────────────────────────────────────┤
 │ Data and     src/data/, src/player/           │  storage, playlists, source types,
 │ player                                        │  TV guide, metadata, player engines
 ├──────────────────────────┬────────────────────┤
 │ Logic        src/logic/  │ Platform adapters  │
 │ pure TypeScript ports    │ src/platform/      │
 │ of the Android *Logic.kt │ webOS and browser  │
 └──────────────────────────┴─────────┬──────────┘
                                      │ Luna bus
                           ┌──────────┴──────────┐
                           │ JS service service/ │
                           └─────────────────────┘
```

| Layer | What it holds | May import | Must not |
|---|---|---|---|
| **UI** (`src/app/`, `src/ui/`) | App shell, screen routing, overlays, components, design tokens, icons, screens | Data and player, logic, platform adapters, i18n | Call webOS APIs (`webOS.*`, `PalmServiceBridge`, Luna URIs) or the JS service directly |
| **Data and player** (`src/data/`, `src/player/`) | Preferences mirror, IndexedDB, playlist store, the source types (M3U, Xtream, Stalker), TV guide, metadata; the player engine interface and its engines | Logic, platform adapters | Import UI code |
| **Logic** (`src/logic/`) | Pure functions and state rules ported from Android, with the ported Android tests | Other logic modules only | Touch the DOM, storage, network, timers of the platform or any webOS API |
| **Platform adapters** (`src/platform/`) | The only code that talks to webOS: Luna bus, keys, toast, lifecycle, JS service client | Logic (for pure helpers) | Import UI, data or player code |
| **JS service** (`service/`) | HTTP proxy, phone remote server, file tasks | Node built-ins of the TV's Node version | Share code with the web app at runtime; listen on the network except for the phone remote server ([CLAUDE.md](../CLAUDE.md) section 9) |

Why these rules:

- **Logic stays pure** so Vitest can run the ported Android tests unchanged, without a TV or a DOM ([ADR 0002](adr/0002-hand-port-logic-with-tests-as-oracle.md)). When a screen needs a decision (sorting, filtering, what Back does), the decision is a logic function and the screen calls it.
- **webOS access goes through adapters** so screens, data and player code run in a desktop browser (`npm run dev`) and in tests, and so a webOS version difference is fixed in one place.
- **The JS service is a separate program.** It runs on the TV's Node, which on webOS 4 is old (Node v0.12.2, table in [section 6](#6-runtime)), so its code keeps to that language level and does not import web app modules. The web app reaches it only through the service client in `src/platform/`.

The rules are checked in review for now; there is no lint rule that enforces the import directions.

## 4. Repository layout

| Path | Layer | Contents | Status |
|---|---|---|---|
| `index.html` | – | Page with the `#app` root, viewport 1920x1080 | built (T-001) |
| `src/main.tsx` | UI | Entry: applies the theme's CSS variables, starts spatial navigation (`initFocus`), renders the dev pages (token preview at `#tokens`, key test at `#keys`, secrets check at `#secrets`, playback probe at `#playback`, JS service check at `#service`, HTTP layer check at `#http`, playlist store check at `#playlist`; the component gallery at `#components` also loads the UI language and Back handling) or, for the app: reads `ipvio_general`, loads the UI language and its direction, starts Back handling (`initBack`), creates the app's playlist store with the M3U parser and the backup-server failover (`withFailover(providerStream)`) and waits for the saved playlists and the remembered add job (start on the add screen when none is saved or an add continues, T-024) and renders `App` into `#app`; loads the global and font CSS | built (T-001, T-005, T-006, T-009, T-010, T-011, T-017, T-019, T-020, T-022, T-024) |
| `src/app/` | UI | `App.tsx` (app shell: screen priority from `MainActivity.kt`, Back and exit confirmation, relaunch, overlays slot; the add screen at start without a saved playlist, T-024), `placeholder.tsx` (dev stand-in for every screen until it is ported; its fourth row opens the playlist edit window until T-054), `global.css` | built (T-001, T-010); each screen task replaces its placeholder case |
| `src/ui/` | UI | Design tokens and fonts, focus and keys, components and icons, screens | design tokens, scale, fonts and brand mark built (T-005); focus and keys built (T-006): `focus.ts` (Preact `useFocusable` on Norigin core, OK on release, long OK, Menu key, pointer hover and press, `setRtl`), key test page `keys-page.tsx`; `back.ts` (`useBack`, Compose `BackHandler` order, T-010); secrets check page `secrets-page.tsx` (T-009); shared components built (T-011): `icons.tsx` (all Android icons as SVG), `components.tsx` (buttons, badges, pills, option rows, steps, spinner, skeleton, status line), `cards.tsx` (poster and channel cards), `overlays.tsx` (option popup, card menu, dialog, toast, rendered into a layer on `<body>`), `loading-overlay.tsx`, `design-preview.tsx`, `virtual-grid.tsx` (virtualised grids and rows), gallery `gallery-page.tsx` at `#components`; player screen skeleton `player-screen.tsx` (T-014: video stage in the aspect mode, messages, play/pause, seek, minimal bar, pause while hidden; T-015: starts at `startMs`, saves the position every 5 s, when hidden and on close); playback spike probe `playback-page.tsx` with its test streams `playback-streams.ts` (T-012, throwaway; kept for the T-012 measurements, loads dash.js through `src/player/dash.ts`); JS service check page `service-page.tsx` at `#service` (T-016); HTTP layer check page `http-page.tsx` at `#http` (T-017, TLS fallback check T-018); `tls-consent-dialog.tsx` (T-018); playlist store check page `playlist-page.tsx` at `#playlist` (T-019); add-playlist screen `add-playlist-screen.tsx` (M3U and Xtream, the loading screen fed by the store), backup-server fields `backup-fields.tsx`, `use-store.ts` (re-render on store changes) and edit window `playlist-edit-dialog.tsx`, `Field` (text field and the webOS system keyboard), `ConfirmPill`, `Hint` in `components.tsx`, `SelectRow` in `overlays.tsx` (T-024); screens planned per task |
| `src/logic/` | Logic | Ports of the Android `*Logic.kt` files with their tests | started (T-006): `long-ok.ts` (`Keys.kt` long OK); `nav-logic.ts` (screen priority, detail trail, Back, relaunch, exit) and `startup-logic.ts` (`StartupLogic.kt`) (T-010); `virtual-window.ts` (windowing and focus moves of virtual grids) and `card-logic.ts` (`initialsOf`) (T-011); `playback-logic.ts` (`PlaybackLogic.kt`), `player-logic.ts` (`PlayerLogic.kt`), `buffer-logic.ts` (`BufferLogic.byteLimit`) and `retry-logic.ts` (retry, watchdog and live-end rules and reconnect messages of `PlayerScreen.kt`) (T-013, T-014); `aspect-logic.ts` (`AspectLogic.kt` and the video area per aspect mode, T-014); `resume-logic.ts` (`ResumeLogic`: watched thresholds, episode progress format) and `recent-sort-logic.ts` (`RecentSortLogic.kt`) (T-015); `playlist-ua-logic.ts` (`PlaylistUaLogic.kt`, T-017); `tls-fallback-logic.ts` (`TlsFallbackLogic.kt`, T-018); `models.ts` (playlist data types of `Models.kt`), `playlist-cache-io.ts` (`PlaylistCacheIO.kt`, the cache bytes), `load-logic.ts` (`LoadLogic`, `LoadFun`), `playlist-count-logic.ts`, `line-pump.ts` (`LinePump.kt`), `lang-tag-logic.ts`, `title-text.ts`, `parental-logic.ts` (`isAdult`), `playlist-logic.ts` (`PlaylistError`, `httpError`) (T-019); `live-url-logic.ts`, `group-pattern-logic.ts`, `catchup-logic.ts` (parse side of `CatchupLogic.kt`), the rest of `playlist-logic.ts` (`normalizeUrl`, `xtreamUrl`, `friendlyError`, `retryable`) and `pickVariant` in `models.ts` (T-020); `xtream-logic.ts`, `json-list-reader.ts`, `provider-logic.ts` (T-021); `host-failover-logic.ts` (`HostFailoverLogic`, T-022); `multi-logic.ts` (`MultiLogic`: "Also show" merge, episode variants, category order), `playlist-mode-logic.ts` (`PlaylistMode` rules), `area-source.ts` (`AreaSource` and `LiveSource`) and `movieKey` in `models.ts` (`Item.mk`) (T-023); `add-flow-logic.ts` (`AddFlowLogic`) and `playlist-manage-logic.ts` (`PlaylistManageLogic`, the edit-window draft) (T-024) |
| `src/data/` | Data and player | Preferences mirror, IndexedDB, Java `String.hashCode()`, secrets, playlist store, source types, TV guide, metadata | started (T-008): preferences mirror, Java `String.hashCode()`, item ids, profile scoping; secrets at rest `secrets.ts` (T-009, key in IndexedDB `ipvio_secrets`); `general.ts` (`lang`, `confirm_exit`, `aspect` of `ipvio_general`, T-010, T-014); `watch.ts` ("Continue watching" `ipvio_watch`, episode progress `ipvio_eprog`, `ipvio_resumelog`, the player's `saveProgress`, T-015); `playlist-ua.ts` (User-Agent per playlist, `ua_native_<hash>` in `ipvio`, T-017); `tls-fallback.ts` (`ipvio_tls`, consent state, `providerStream`, `playUrl`, T-018); `playlist-store.ts` (saved playlists, load job, cache and stored whole list, loading, T-019); `m3u-parser.ts` (the M3U source, Android `M3uParser`) and `catchup.ts` (`pl_<hash>.cu`) (T-020); `xtream-api.ts` (the Xtream API source: login check, lists in get.php's format, Android `XtreamApi`; the store's get.php → player_api.php fallback, T-021); `host-failover.ts` (backup servers at run time: groups, `withFailover` around `providerStream`, server state `xt_host_health`; the store saves `xt_backup_<hash>`, T-022); the store's "Also show" and content modes (`multi` in `ipvio`, `ipvio_plmode`), `xtream-api.ts` `episodeList`, `lazy-series.ts` (`LazySeries`) and `variant-pref.ts` (`ipvio_variants`) (T-023); the store's `switchTo` (T-024); Stalker, TV guide, metadata planned (T-025 onwards) |
| `src/player/` | Data and player | `PlayerEngine` interface, native and JavaScript engines | built (T-013): `engine.ts` (interface), `select.ts` (engine per format, provisional table until the T-012 matrix), `native.ts`, `hls.ts`, `mpegts.ts`, `dash.ts` (each its own lazy chunk, via `engines.ts`), `video.ts` (fresh `<video>` per stream, element events, tracks, stats), `player.ts` (`createPlayer`: one engine at a time, Android retry, watchdog, live-end and network-back reconnects; T-022: backup servers per stream load through the `hosts` dep) |
| `src/platform/` | Platform adapters | Luna bus, keys, toast, lifecycle, JS service client | started (T-008): storage adapters (`localStorage`, IndexedDB); remote key codes `keys.ts` (T-006); `lifecycle.ts` (`visibilitychange`, `webOSRelaunch`, exit, restart; T-010); `network.ts` (`online` event; T-013); `memory.ts` (JS heap for the playlist budget; T-019); `luna.ts` (Luna calls over `PalmServiceBridge`, `serviceCall` for the JS service; T-016; subscriptions and a 30 s call timeout, T-017); `http.ts` (the HTTP layer: `fetch` first, the JS service for User-Agent, Referer, Cookie or a failed `fetch`; streamed bodies with progress, timeout, cancel; T-017); toast planned (T-040) |
| `src/i18n/` | – | Dictionaries generated from the Android `Dict*.kt` files; never edited by hand ([ADR 0005](adr/0005-dictionaries-generated-from-android.md)); `i18n-core.ts` translates (pure), `direction.ts` sets `dir`/`lang`, `index.ts` loads a language on demand | built (T-007) |
| `service/` | JS service | `services.json`, `package.json`, service methods | started (T-016): `service.js` with `ping` (pid, uptime) and `version` (Node and service version), plain ES5 (linted as ES5); `http.js` with `http` (subscription: head, 64 KB base64 chunks, end) and `httpAck` (T-017) |
| `public/` | – | Copied unchanged into `dist/`: `appinfo.json`, `icon.png` (80x80), `largeIcon.png` (130x130), `splash.png` (1920x1080) | built (T-001) |
| `scripts/` | Build | Node and PowerShell scripts for the build, packaging and assets, run on the PC only; never bundled into the app | built (T-001, T-007) |
| `docs/` | – | Plan, parity list, ADRs, task files, agent docs, this file | |

`scripts/` today:

- `file-url-html.ts`: Vite build step that makes `index.html` load from `file://` (see [section 5](#5-build-and-packaging)), with `file-url-html.test.ts`.
- `css-compat.ts`: rules for CSS that Chromium 53 lacks, with `css-compat.test.ts`; `check-css.mjs` runs them over `src/**/*.css` in `npm run lint` ([`docs/CHROMIUM-53.md`](CHROMIUM-53.md)).
- `service.test.ts`: checks `service/` (service id starts with the app id, version equal to `package.json`, the commands in `services.json` are the methods `service.js` registers).
- `service-http.test.ts`: runs `service/http.js` against a local Node server (headers sent, redirects, gzip, the acknowledgement window, cancel, timeout).
- `appinfo.test.ts`: checks `public/appinfo.json` (app id, version equal to `package.json`, full HD web app with `disableBackHistoryAPI`, images present).
- `ipk.mjs`: shared facts for the next two scripts (repository root, built `appinfo.json`, `.ipk` path).
- `package.mjs`: copies `THIRD_PARTY_NOTICES.md` and `licenses/` into `dist/` (the OFL fonts need them), then `ares-package dist service --outdir out` (web app and JS service in one `.ipk`).
- `deploy.mjs`: `ares-install` and `ares-launch` on the TV in `WEBOS_DEVICE` (default `lgtv`, the 55UR80).
- `dict-to-json/`: `convert.mjs <android-stream-dir>` turns the Android `Dict*.kt` files into `src/i18n/<code>.json` after running the Android dictionary checks; the rules are in `dict-convert.ts`, with `dict-convert.test.ts`. Re-run after a parity sync (T-083).
- `make-icons.ps1`: generates the icons and splash in `public/` from the Android launcher icon.

## 5. Build and packaging

| Step | Command | Result |
|---|---|---|
| Type check | `npm run typecheck` | `tsc --noEmit` over `src/`, `scripts/**/*.ts`, `vite.config.ts` (strict, `noUncheckedIndexedAccess`) |
| Build | `npm run build` | Type check, then `vite build` into `dist/` |
| Package | `npm run package` | Build, then `out/com.ipvio.stream.webos_<version>_all.ipk` |
| Deploy | `npm run deploy` | Package, install and launch on the TV |

Facts about the build ([`vite.config.ts`](../vite.config.ts)):

- **Relative URLs** (`base: './'`), because webOS serves the app from `file://`.
- **Legacy chunks only, no module scripts.** On `file://` the page origin is `null`, so Chromium refuses module scripts and `crossorigin` requests. `@vitejs/plugin-legacy` builds only legacy chunks (`renderModernChunks: false`): `index-legacy-*.js` as a SystemJS module and `polyfills-legacy-*.js` with core-js and the SystemJS loader. `index.html` loads the polyfills with a classic script and starts the entry with `System.import`. `scripts/file-url-html.ts` drops the `crossorigin` the plugin adds to those tags, and fails the build if a module script is left, so the problem shows on the PC and not only on the TV. CSS has no file of its own: the entry chunk injects it as a `<style>` element.
- **Preact JSX** is compiled by Vite itself (`oxc.jsx` with `importSource: 'preact'`); there is no Preact Vite plugin.
- **Build target: Chromium 53** (webOS 4, [ADR 0007](adr/0007-minimum-webos-4.md)). plugin-legacy runs Babel `preset-env` with `chrome >= 53` over the bundle and adds the core-js polyfills it uses; `build.cssTarget` is `chrome53`. CSS is not lowered for you: `npm run lint` blocks CSS that Chromium 53 lacks, and DOM APIs are not polyfilled. What to watch for is in [`docs/CHROMIUM-53.md`](CHROMIUM-53.md) (T-004).
- **Packaging** uses the webOS CLI (`@webos-tools/cli`, installed globally, not a project dependency). The `.ipk` also contains the JS service from `service/` (T-016).
- **CI**: [`.github/workflows/build.yml`](../.github/workflows/build.yml) runs on pull requests into `dev` and `main`, on pushes to them, and by hand. It runs `npm ci`, installs the webOS CLI globally, then `npm run lint`, `npm test` and `npm run package`, and uploads the `.ipk` as a workflow artifact. Node, CLI and action versions are in the workflow. It uses Node 24 / npm 11, the `engines` minimum (npm 10 rejects the lockfile). `@emnapi/core` and `@emnapi/runtime` are explicit dev dependencies only to keep the lockfile valid on Linux: they are optional dependencies of `@rolldown/binding-wasm32-wasi` (Vite 8), which npm on Windows leaves out of `package-lock.json`, and `npm ci` on Linux refuses the lockfile without them ([T-003](tasks/T-003-ci-build.md)). Keep their version equal to what `@rolldown/binding-wasm32-wasi` asks for when Vite is upgraded.

`public/appinfo.json` sets: app id `com.ipvio.stream.webos` (never changed after the first release, user data is bound to it), `type: web`, `resolution: 1920x1080`, `bgColor` and splash for the start, and `disableBackHistoryAPI: true` so the Back key reaches the app as a key event (code 461) instead of browser history; the app handles Back itself like Android (T-006, T-010).

## 6. Runtime

Start of the web app as built today:

1. The TV shows the webOS splash (`splash.png` on `bgColor`) and loads `index.html` from the installed app folder.
2. An inline script in `<head>` saves the native `Array.prototype.push`. At the end of `<body>`, the polyfills script loads (core-js, SystemJS), then `System.import` loads the legacy entry chunk. `src/main.tsx` first imports `src/platform/native-push.ts`, which puts the native `push` back (see [`CHROMIUM-53.md`](CHROMIUM-53.md)), then renders `App` into `#app`.
3. `main.tsx` reads `lang` and `confirm_exit` from `ipvio_general` (profile 0 until T-055), loads the UI language's dictionary and sets `dir` (Arabic also flips spatial navigation), then renders the app shell `App` (T-010).
4. The shell shows one screen by the `MainActivity.kt` priority (`src/logic/nav-logic.ts`). Back goes to the handler composed last (`src/ui/back.ts`); with none, the app quits. On Home, "Confirm exit" asks for a second Back within 2.5 s before `window.close()`. `webOSRelaunch` returns to Home unless the player or the add screen is open. The player screen (T-014) pauses on `visibilitychange` and plays on when shown; it saves the position for "Continue watching" every 5 s, when hidden and on close (T-015). Other screens are dev placeholders until their tasks port them; the placeholder plays the T-012 test streams in the player.

Screen size: the page is laid out for 1920x1080. The design tokens and the Android scale `k` (design width 1658 px) are CSS variables on `:root` (`src/ui/theme.ts`); see [ADR 0009](adr/0009-fixed-viewport-scale.md).

**JS service** (T-016): `service/service.js` on the TV's Node, started by webOS on the first Luna call (`luna://com.ipvio.stream.webos.service/<method>`, from the web app through `serviceCall` in `src/platform/luna.ts`).

Node version per webOS TV version (LG "JS Service Basics", read 2026-12-10). The service code keeps to the lowest, so it is plain ES5 (no `const`/`let`, arrow functions or destructuring); ESLint parses `service/**/*.js` as ES5.

| webOS TV | Node | Source |
|---|---|---|
| 4.x (our minimum) | v0.12.2 | LG docs; not measured (no webOS 4 emulator yet, T-082) |
| 5.0, 6.0 | v8.12.0 | LG docs |
| 22 / 23 | v12.21.0 / v12.22.2 | LG docs |
| 24 | v16.19.1 | LG docs |
| 25 | v16.20.2 | LG docs; **measured on the 55UR80** (2026-12-10): it was sold with webOS 23 and now runs webOS 25 (`sdkVersion` 10.3.2, firmware 33.31.90) |

Lifetime, measured on the 55UR80 (2026-12-10, `#service` page, idle probe):

- The service exits 5 s after its last answered call (same process after 4 s idle, a new one after 5 s), as LG's FAQ says (`webos-service` idle timer). This does not depend on the app: visible or hidden, the next call simply starts a new process.
- Start on demand: first call after install 1.6 s, later cold starts 0.9–1.0 s; a call to the running service 7–8 ms.
- From the hidden app (after the Home launcher opened): a call at the moment of hiding and one 60 s later were both answered (new process, about 0.9–1.6 s).
- What this means: the app keeps no state in the service between calls, and each fallback request pays a cold start unless one came less than 5 s before. Work that must outlive a call (the phone remote server T-063, long downloads) holds a `webos-service` ActivityManager activity or a subscription and completes it when done; how long webOS lets such a service run while the app is suspended is measured by those tasks.

**HTTP layer** (T-017): screens and data code call `httpText` or `httpStream` in `src/platform/http.ts`, never `fetch` or the service directly.

- A request with a `User-Agent`, `Referer` or `Cookie` header goes to the service (`http`, a Luna subscription), because the browser drops those headers. Every other request uses `fetch` and goes to the service only when `fetch` fails before an answer, which is how a CORS block shows. Off the TV (desktop development) everything uses `fetch`.
- The service takes only `http:`/`https:` addresses, follows redirects and asks for gzip as OkHttp does (20 redirects; no gzip with a `Range` header), unpacks the body, and sends the body as base64 chunks of about 64 KB. It pauses after 8 chunks the app has not acknowledged (`httpAck`), so a slow consumer holds the download back instead of queueing it in the app. The open subscription keeps the service alive; the app cancels it at the end.
- **TLS fallback** (T-018, Android `TlsFallback.kt`): provider requests (playlist, Xtream and Stalker logins, live buffer) call `providerStream` in `src/data/tls-fallback.ts` instead of `httpStream`. A certificate that does not match its host is recognised by Node's error text ("Hostname/IP does not match certificate's altnames", Node 0.12: "doesn't match"), which reaches the app because every failed `fetch` ends in the service on the TV. The host is then offered to the user (`TlsConsentDialog`, mounted in `App`); agreed hosts (`ipvio_tls`) go to http straight away. Off the TV no mismatch is recognised. The player opens an agreed host's stream over http (`playUrl`); the engines load through the browser and never see a mismatch (`docs/PARITY.md`).
- One idle timeout (default 15 s, Android `Net.base` read timeout) covers connecting and reading on both paths (`shortcut:` in `service/http.js`).
- Measured on the 55UR80 (webOS 25, 2026-12-12, `#http` page): a VLC `User-Agent` reaches the server through the service; 100 MB downloads in 9.5 s through `fetch` and in 13.8 s through the service (7.3 MB/s), the JS heap stays at about 2 MB; cancel stops the download and the service exits. **webOS 25 does not apply CORS to the packaged app** (`file://`): `fetch` to a server without CORS headers answers with a `basic` response. The fallback was checked by making `fetch` fail. Whether webOS 4 behaves the same is open (T-082).

**Playlist store** (T-019, Android `PlaylistStore.kt`): `createPlaylistStore` in `src/data/playlist-store.ts` keeps the saved playlists (`ipvio` `lists_enc`, encrypted with `secrets`), the load job written before a download (`pending_enc`) and the loaded list.

- A list is parsed while it downloads: `providerStream` → `onChunk` → `LinePump` (lines) → the M3U parser (`createM3uParser` in `src/data/m3u-parser.ts`, T-020) → entries without the hidden languages, which are only counted. Nothing keeps the raw list, so a retry starts from zero (`docs/PARITY.md`). Parsing in `onChunk` slows the download instead of queueing chunks, because the service waits for the acknowledgement.
- Every 2,000 entries a guard stops parsing on cancel, when the bytes of the shown languages parsed so far pass the budget, or when the JS heap (`performance.memory`, `src/platform/memory.ts`) is over 85 % full. The budget is 40 % of the heap limit / 2.3 (JS heap per list byte, the worst value measured on the 55UR80 in T-020; Android uses 0.65). The byte check is what works on webOS 25, which freezes `usedJSHeapSize` (at 10,000,000 on the 55UR80) but reports a real limit (364 MB). A cache whose head says its shown languages do not fit is not read.
- IndexedDB (`ipvio`, store `kv`) holds per playlist `pl_<hash>.bin` (the cache in Android's v6 bytes, only the shown languages) and, where `CompressionStream` exists, `pl_<hash>.m3u.gz` (the gzipped whole list, so another language selection needs no download). Each is a manifest `{gen, n}` plus chunks `<name>/<gen>/<i>` of about 1 MiB; a new version is written under a new `gen` and the manifest switches last, so a crash leaves the old version readable. Chunks of an unfinished write are deleted at the next start. The reader loads one chunk at a time and skips hidden languages without building entries.
- After each parse the catch-up details of the list go to `pl_<hash>.cu` (Android's `#cu1` text, `src/data/catchup.ts`; the Xtream part of the file is kept). An address that is not http(s) is refused before anything is written (`PlaylistLogic.normalizeUrl`); an unknown host, a refused connection and certificate errors are not retried, recognised from Node's messages through the JS service (`PlaylistLogic.retryable`).
- "Also show" (T-023, Android `MultiLogic`): the playlists in `multi` (`ipvio`, keys = hash of the address) load next to the active one from their cache, else the stored whole list, else the server (with `fetchOrder`); a refresh of the active list renews them from the server, keeping the stored copy when that fails. `rebuild` applies each playlist's content mode (`ipvio_plmode` `m_<hash>`, not per profile) and merges them: `merged` (items, duplicate movies of later playlists hidden in "All", series of several playlists as one with episode variants), `sourceNames`, `catOrder`, `epgUrls`. While one list is parsed, the shown bytes of the other lists in memory count against the budget, because webOS 25 freezes the heap reading; a further list is also skipped when the heap is over 60 % full (Android `heapTight(0.6)`). The mode also hides its kind while parsing (pseudo languages `~live`/`~vod`), so a mode change re-parses the stored list.
- Measured on the 55UR80 (webOS 25, 2026-12-12, T-023, `#playlist` keys 3 to 5): two overlapping synthetic M3U lists of 25,500 entries each merge to 50,750 titles (7,500 duplicate movies hidden, 250 series with episodes of both) in 8.9 s including both downloads; with an Xtream API login as a third playlist, 54,050 titles in 26.1 MB of JS heap after GC; a lazy series loads 3 seasons (24 episodes) in about 1 s with one request.
- Measured on the 55UR80 (webOS 25, 2026-12-12, T-020, `#playlist` page, key Blue): a 100,000-entry M3U (19.8 MB; 20 % live, 30 % movies, 50 % episodes) from a PC on the LAN downloads, parses and is stored in 14.2 s, peak 35.5 MB of JS heap, 33.1 MB kept (1.67 bytes of heap per list byte; 2.26 for the live- and movie-heavy synthetic list of key Yellow, which parses 100,000 entries in 6.0 s).
- Measured on the 55UR80 (webOS 25, 2026-12-12, `#playlist` page, 100,000 synthetic entries, cache 26 MiB): write 8–9 s, read 6.4–7.6 s (8.9 s after a cold start), 38 MB of JS heap for the entries. UTF-8 is coded by hand in the cache, because one `TextEncoder`/`TextDecoder` call costs 80/38 µs on this TV. `performance.memory.usedJSHeapSize` is frozen at 10,000,000 there, hence the byte check above.

## 7. Testing

- **Vitest** runs `src/**/*.test.{ts,tsx}` and `scripts/**/*.test.ts` (`npm test`). Ported Android tests keep their expected values unchanged; a port is done when they pass ([ADR 0002](adr/0002-hand-port-logic-with-tests-as-oracle.md)).
- **Lint**: ESLint (flat config, `typescript-eslint` recommended, Prettier compatible), the Prettier check and the Chromium 53 CSS check `scripts/check-css.mjs` (`npm run lint`). Prettier skips Markdown so the docs keep their formatting.
- **Device**: the LG 55UR80003LJ (sold with webOS 23, now on webOS 25 firmware, see [section 6](#6-runtime)), registered as `lgtv`. A device test counts only when it ran on the device; every pull request lists its device test steps (see the pull request template). Emulator smoke tests for webOS 4 and 6: steps in [`docs/CHROMIUM-53.md`](CHROMIUM-53.md); the full pass is T-082.

## 8. Data compatibility

Backups and Google Drive live sync must work between Android and webOS without a mapping layer ([ADR 0004](adr/0004-storage-mirrors-android.md)). So:

- Each Android SharedPreferences file becomes a localStorage namespace with the same file name, keys and value types; profile N uses the suffix `_p<N>`, profile 0 the plain name.
- Item ids are an exact port of Java's `String.hashCode()`.
- Large data (playlist cache, TV guide, metadata) lives in IndexedDB and is never part of a backup.
- The backup JSON format equals Android `Backup.kt`.

These are protected areas: they change only with an approved plan ([CLAUDE.md](../CLAUDE.md) section 5).

## 9. Architecture decisions

Status is the one written in the ADR file; "–" means the file has none.

| ADR | Decision | Status |
|---|---|---|
| [0001](adr/0001-preact-typescript-stack.md) | Preact, TypeScript and Norigin spatial navigation, built with Vite and the legacy plugin (the plugin arrives with T-004) | – |
| [0002](adr/0002-hand-port-logic-with-tests-as-oracle.md) | Kotlin logic hand-ported to TypeScript, the Android tests are the reference | – |
| [0003](adr/0003-js-service-as-network-fallback.md) | A webOS JS service as fallback for what a browser cannot do | – |
| [0004](adr/0004-storage-mirrors-android.md) | Storage mirrors Android's SharedPreferences; item ids use Java's `String.hashCode()` | – |
| [0005](adr/0005-dictionaries-generated-from-android.md) | UI strings generated from the Android dictionaries, German text as key | – |
| [0006](adr/0006-parity-reference-and-gaps.md) | Android 1.4.8 is the reference; every difference is a recorded gap | – |
| [0007](adr/0007-minimum-webos-4.md) | Minimum webOS 4.0 | accepted, to be confirmed in T-082 |
| [0008](adr/0008-native-playback-first.md) | Native playback first, JavaScript engines only where native fails | proposed, decided by the spike T-012 |
| [0009](adr/0009-fixed-viewport-scale.md) | Design scale on a fixed 1920×1080 viewport (2 CSS px per dp); display and text size behave as on Android | accepted |

## 10. Open points

- Node version of the JS service on webOS 4: v0.12.2 by LG's docs, not measured (T-082).
- Player engine per format: provisional table in `src/player/select.ts` until the T-012 matrix is measured on the 55UR80 (ADR 0008 proposed).
- Whether the import rules of [section 3](#3-layers) get a lint rule once the layers exist (needs approval as a build change, [CLAUDE.md](../CLAUDE.md) section 6).
