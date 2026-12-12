# T-018 TLS fallback with consent dialog

**Status:** in review (branch `feat/T-018-tls-fallback`)  
**Issue:** #18  
**Milestone:** M2 Sources

## What to build

Port the TLS fallback flow: when an https request fails, offer the same consent dialog once per host and retry over http; remember the choice in `ipvio_tls`. A browser cannot detect a hostname mismatch specifically, so the trigger is "https failed, http may work" (planning decision Q16).

## Acceptance criteria

- [ ] Dialog text equals Android (dictionary keys).
- [ ] Choice persists per host.
- [ ] Ported tests pass.

## Decisions (maintainer, 2026-12-12)

- Trigger: a hostname mismatch only, as on Android, not "any failed https request". On the TV every failed `fetch` ends in the JS service (T-017), and Node names the mismatch ("Hostname/IP does not match certificate's altnames", Node 0.12: "doesn't match"); the service passes that text on. The planned PARITY row "TLS fallback detection" is dropped.
- Playback: PARITY row "TLS fallback during playback" (partial). The player opens a stream of an agreed host over http; a mismatch during playback cannot be detected (the engines load through the browser).
- Dialog focus: Cancel first (PARITY row "TLS consent dialog focus"); Android focuses no button.
- Test seams: `TlsFallbackLogic` (ported test) and `src/data/tls-fallback.ts` over `memoryStore` with a mocked `httpStream`.

## Done

- `src/logic/tls-fallback-logic.ts` with the ported `TlsFallbackLogicTest` (10 cases).
- `src/data/tls-fallback.ts` (Android `TlsFallback`): `ipvio_tls` `agreed` string set (profile 0 name, not backed up, as on Android), `initTls`, pending host with `onPendingAsk`, `agreePending`, `dismissPending`, `isHostMismatch`, `providerStream` (Android `interceptor()`: agreed hosts straight to http, a mismatch before the answer head retried over http if agreed, else queued for the dialog), `playUrl` for the player; 8 tests.
- `src/ui/tls-consent-dialog.tsx`: Android's title, text, "Server: <host>" and buttons through the dictionary keys; mounted in `App` above every screen; `initTls` in `main.tsx`; `player-screen.tsx` loads `playUrl(req.url)`.
- Dev page `#http`: key 1 sends a provider request to `https://wrong.host.badssl.com/`, key 0 forgets the agreed hosts.
- No provider caller exists yet: notes in T-019, T-021, T-061, T-078 to use `providerStream`.

## Review (two-axis, 2026-12-12)

- Fixed: a host queued before the dialog mounted was lost (the dialog now gets the waiting host on subscribe; test added); the dev page touched `localStorage` directly; CSS override; the name `low` → `httpUrl`.
- Found: the player gap (Android's `TapAwareDataSource` covers playback); decided as above.
- Not changed: `isHostMismatch` stays exported (Android's player uses it; here the player cannot see the error). After "Connect without encryption" the failed request is not retried, only later ones, as on Android.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`TlsFallback.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/TlsFallback.kt)
- [`TlsFallbackLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/TlsFallbackLogic.kt)
- [`TlsConsentDialog.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/TlsConsentDialog.kt)

## Android tests to port

- [`TlsFallbackLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/TlsFallbackLogicTest.kt)

## Risks

Low.

## Blocked by

- #17 (T-017) HTTP layer: browser first, service fallback

## Test results

- PC: typecheck, lint, Vitest (44 files, 440 tests), `npm run package` pass. Node 24 locally: a certificate for another name gives `ERR_TLS_CERT_ALTNAME_INVALID` "Hostname/IP does not match certificate's altnames: …".
- One full Vitest run failed one test right after a format pass; the next 9 runs passed. The failing test was not captured.
- Not run: 55UR80 (no install asked for this task), webOS 4 emulator (Node 0.12 wording is from memory of its source, not measured), the dialog in a browser (off the TV no mismatch is recognised).

## Device test steps (55UR80)

1. `npm run deploy`, open `index.html#http` (from `ares-inspect`: `location.hash='#http'; location.reload()`).
2. Key 0, then key 1: the dialog "Unencrypted connection?" shows the English text, "Server: wrong.host.badssl.com" and Cancel focused; the log line ends in an error naming "Hostname/IP does not match".
3. Cancel: the dialog closes (dev pages see Back as a plain key). Key 1 again: the dialog shows again.
4. Key 1, then "Connect without encryption": the dialog closes. Key 1 again: no dialog, the log says `via …` from `http://wrong.host.badssl.com/`.
5. Restart the app, open `#http`, key 1: still http without a dialog (stored in `ipvio_tls`).
6. Key 0, key 1: the dialog shows again.
