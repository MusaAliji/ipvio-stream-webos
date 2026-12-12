# T-017 HTTP layer: browser first, service fallback

**Status:** in review (branch `feat/T-017-http-layer`, PR #105)  
**Issue:** #17  
**Milestone:** M2 Sources

## What to build

One `http` module for the whole app: tries `fetch` from the web app, falls back to the JS service when a request needs forbidden headers (User-Agent, Referer, Cookie) or CORS blocks it. Supports streaming downloads with progress, gzip, timeouts, cancellation, and per-host User-Agent policy (`PlaylistUaLogic`: VLC UA by default, optional `IPVIOStream/<ver>`, remembered `ua_native_<hash>`).

## Acceptance criteria

- [x] A request with a custom User-Agent reaches a test server with that header (verified via a header echo endpoint).
- [ ] CORS-blocked requests succeed through the service. Partly verified: webOS 25 applies no CORS to the packaged app, so the 55UR80 has no CORS block to test; the fallback was checked there by making `fetch` fail (test results). A real block can only be checked on webOS 4 (T-082).
- [x] Progress callback works for downloads of 100+ MB without loading them fully into memory.
- [x] Ported tests pass.

## Decisions (maintainer, 2026-12-12)

- Plan approved as proposed: `PlaylistUaLogic` port, `src/platform/http.ts` (browser first, service for User-Agent/Referer/Cookie or a failed `fetch`), the service command `http` with base64 chunks and an acknowledgement window of 8, dev page `#http`. Test seams agreed: `PlaylistUaLogic`; `uaFor` over `memoryStore`; `http.ts` with a fake `fetch` and a fake Luna bridge; `service/http.js` against a local Node server. The agent may install on the 55UR80.
- `@types/node` 24.19.5 added as a pinned dev dependency for the service test (referenced only from `scripts/service-http.test.ts`).

## Done

- `src/logic/playlist-ua-logic.ts`: `PlaylistUaLogic` (`VLC`, `pick`, `prefKey`), `PlaylistUaLogicTest` ported.
- `src/data/playlist-ua.ts`: `nativeUa`, `setNativeUa`, `uaFor` (Android `PlaylistStore`): `ua_native_<String.hashCode() of the trimmed address>` in the unscoped `ipvio` file; the key checked against Java.
- `src/platform/http.ts`: `httpStream(req, sink)` (`onHead`, `onChunk`, `onProgress`; returns `done` and `cancel`) and `httpText(req)` (decoded in the Content-Type charset, UTF-8 by default). Routing as in ARCHITECTURE section 6. `fetch` with `credentials: 'omit'` and `cache: 'no-store'` (OkHttp has no cookie jar or cache here; Chromium before 64 ignores `cache`). Progress total is -1 without Content-Length or for a gzip body, like OkHttp. Cancel rejects with an `AbortError`; Chromium 53 has no `AbortController`, so there a cancel before the answer drops the body when it arrives.
- `src/platform/luna.ts`: `lunaSubscribe`, `serviceSubscribe`, `hasLuna`, a 30 s timeout for `lunaCall` (the T-016 `shortcut:`).
- `service/http.js` (ES5, Node 0.12 built-ins): only `http:`/`https:` addresses with a host, also after a redirect ("Bad address"); redirects as OkHttp 4 (20; 300–303 continue as GET without the body headers, 307/308 keep method and body; `Authorization` dropped for another host); `Accept-Encoding: gzip` only when the caller set neither an encoding nor a `Range`, and then unpacked with `Content-Encoding` and `Content-Length` removed (OkHttp `BridgeInterceptor`); several values of one header (Set-Cookie) joined by newlines; pieces gathered to 64 KB (sent after 20 ms when the server is slow), pause after 8 unacknowledged chunks, idle timeout, cancel. `service/service.js` registers `http` (subscription only) and `httpAck`.
- `src/ui/http-page.tsx` at `index.html#http`.
- Not ported here: the download, resume and retry logic of `PlaylistStore` (T-019; `Range` and `If-Range` go through `headers`), host failover (T-022), TLS fallback (T-018); the custom DNS is removed (`docs/PARITY.md`).

## Review (two-axis, 2026-12-12)

- Fixed: the service accepted any address (`url.parse(undefined)` would throw, `ftp:`/`file:` or a host-less address went to localhost); gzip was asked for with a `Range` header (breaks T-019 resume) and unpacked bodies kept `Content-Encoding`/`Content-Length`; redirects kept `Content-Type` after turning into GET, kept `Authorization` for another host and skipped 300; `Set-Cookie` arrived as an array behind a string type; on Chromium 53 a body refused by `onHead` stayed open; an `onChunk` error on the service path ended as "Timed out"; `SERVICE` exported only to build a URI (`serviceSubscribe` now); unused `started`, `lunaCall` timeout parameter, duplicated error and heap helpers; `services.json` reformatting.
- Not changed: a CORS-blocked POST already reached the server, so the fallback sends it again (`shortcut:` in `http.ts`; the planned POST callers are OAuth polling and logins). `uaFor` is not applied by `http.ts` itself: as on Android, the playlist code picks the User-Agent (T-019). One idle timeout instead of connect plus read (`shortcut:`). JS `trim()` strips U+FEFF and U+001C–U+001F differently from Kotlin `trim()` for the `ua_native_` key (addresses with those characters only). Whether other apps can call the service's commands on the Luna bus (they are not marked `public`) is unverified; the address check limits `http` to web addresses.
- Device re-run after the fixes (55UR80): UA echo via service, 100 MB via service in 13.6 s, `file:///etc/passwd` refused with "Bad address".

## Notes for later tasks

- T-019: download playlists with `httpStream` and `uaFor(store, url, appinfo.version)`; pass `timeoutMs: 120_000` (Android `PlaylistStore` read timeout). `onChunk` is synchronous: the service waits for the acknowledgement that follows it, so a parser that runs inside `onChunk` slows the download instead of piling up chunks. Android also sends `Accept`, `Accept-Language` and `Connection`; the browser drops `Connection` (only the service sends it).
- T-061 (Stalker): from the service, several `Set-Cookie` values arrive joined by newlines. A request with `Cookie` always goes through the service.
- T-069, T-073: webOS 25 applies no CORS to the app, so ESPN and Google calls work through `fetch` there; webOS 4 is unverified, the fallback covers it.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Net.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Net.kt)
- [`NetSettings.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/NetSettings.kt)
- [`PlaylistUaLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistUaLogic.kt)
- [`PlaylistStore.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistStore.kt) (download paths)

## Android tests to port

- [`PlaylistUaLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/PlaylistUaLogicTest.kt)

## Risks

Medium.

## Blocked by

- #16 (T-016) JS service scaffold and Luna bridge

## Test results

- PC: typecheck, lint, Vitest (42 files, 414 tests), `npm run package` pass.
- 55UR80 (webOS 25, Chrome 120 WebAppManager, 2026-12-12), installed with `npm run deploy`, driven by the agent through `ares-inspect` (keys sent through the DevTools protocol, page text read back):
  - Red: `UA echo: 200 via service, 2421 ms, server saw User-Agent "VLC/3.0.21 LibVLC/3.0.21"` (httpbin.org/headers).
  - Green: example.com (no CORS headers) answered `200 via browser`: the packaged app gets a `basic` response, so webOS 25 applies no CORS. With `fetch` replaced by one that rejects with a `TypeError`: `200 via service, 1496 ms`.
  - Yellow, 100 MiB through `fetch`: done in 9.5 s (10.5 MB/s). Blue, 100 MiB through the service: done in 13.8 s (7.3 MB/s). The page's `performance.memory` stayed at 9.5 MB (rounded); `Runtime.getHeapUsage` during a service download: 1.3 → 2.3 → 1.9 MB used.
  - OK during a service download: `AbortError: Cancelled` at 71.6 MB; a ping 7 s later reached a new service process (uptime 0.5 s), so the cancelled subscription let the service exit.
- Not run: webOS 4 emulator (Node v0.12.2 and Chromium 53: `fetch` streaming, `Headers.forEach`, `TextDecoder` labels), a real remote (keys were synthetic), a server that really blocks CORS on the TV.

## Device test steps (55UR80)

1. `npm run deploy`, open `index.html#http` (from `ares-inspect`: `location.hash='#http'; location.reload()`).
2. Red: the line ends with `server saw User-Agent "VLC/3.0.21 LibVLC/3.0.21"` and says `via service`.
3. Green: `200 via browser`.
4. Yellow: the progress line counts up to 100 MB with a total of 100.0 MB, then `200 via browser`.
5. Blue: the same with `via service`; the heap figure does not grow with the download.
6. Blue, then OK while it runs: `AbortError: Cancelled`, and the progress stops.
