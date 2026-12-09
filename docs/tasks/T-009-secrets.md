# T-009 Secrets at rest: WebCrypto key with plaintext fallback

**Status:** in review  
**Issue:** #9  
**Milestone:** M0 Scaffold

## What to build

Port `Secrets.kt`: playlists stored as `v1:iv:ct` (AES-GCM) under `ipvio/lists_enc`, with a non-extractable WebCrypto key kept in IndexedDB. If `crypto.subtle` is missing (insecure context or old Chromium), fall back to `lists` in plaintext like Android without a keystore, and record that in Diagnostics.

## Acceptance criteria

- [x] Encrypt/decrypt round trip on the 55UR80.
- [ ] Fallback path tested in the webOS 4 emulator.
- [x] Nothing secret is logged.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Secrets.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Secrets.kt)

## Android tests to port

- None.

## Risks

Medium: `crypto.subtle` availability on `file://` must be verified on device.

## Blocked by

- #8 (T-008) Storage layer: SharedPreferences mirror, IndexedDB, Java hashCode

## Notes

- Scope: the `Secrets` module only (`src/data/secrets.ts`). Reading and writing `lists_enc` / `lists` (and `pending_enc`, `lists_enc_unreadable`) is the playlist store, T-019, which calls `secrets.encrypt`/`decrypt` the way Android `PlaylistStore.kt` calls `Secrets`.
- Unlike Android, `encrypt`/`decrypt` are async (WebCrypto and IndexedDB are). Token format, prefix `v1:`, 12-byte IV, 128-bit tag and standard Base64 without line breaks match Android.
- The key (`ipvio_secrets_v1`, AES-256-GCM, non-extractable) lives in its own IndexedDB database `ipvio_secrets`, so clearing the cache database never makes saved playlists unreadable. A key that cannot be saved counts as no key (otherwise every token would be unreadable after a restart); the next call tries again.
- "Record in Diagnostics": `secrets.plainFallback` is the record, like Android `Secrets.plainFallback`. Android shows it as a hint on the Playlists settings page (`SettingsHub.kt` `PlaylistPage`); that hint is ported with T-054.
- Nothing is logged.

## Decisions

Maintainer, 2026-12-09 (PR #97):

- The approach is approved (secrets handling, CLAUDE.md section 6): an AES-256-GCM key created on the TV, non-extractable, kept in IndexedDB; `v1:<iv>:<ct>` tokens as on Android; a plain-text fallback without a key; nothing logged.
- The storage names are final: IndexedDB database `ipvio_secrets`, key `ipvio_secrets_v1`. Never rename them after the first release that saves playlists (T-019), or saved tokens become unreadable.
- "Record in Diagnostics" means what Android does: the `plainFallback` flag, shown as a hint on the Playlists settings page (T-054). Nothing goes to the Diagnostics screen.
- The other Android users of `Secrets` are noted in their tasks: T-073 (Drive refresh token) and T-074 (sync passphrase). The VPN config (`AppVpn.kt`) needs none, because VPN is removed (`docs/PARITY.md`).

## Test results

- PC (2026-12-09): `npm run lint`, `npm run typecheck`, `npm test` (18 files, 232 tests; new `src/data/secrets.test.ts`: round trip and token format, fresh IV, key kept across a restart, one key for overlapping first calls, fallback without `crypto.subtle`, fallback and retry when the key cannot be saved, tampered/foreign/malformed tokens) and `npm run package` pass.
- Headless desktop Chrome on the built legacy bundle from `file://` (`index.html#secrets`, DevTools protocol, one profile, browser closed between runs): `crypto.subtle` exists on `file://`; round trip PASS; second start decrypts the token from the first (key kept in IndexedDB) PASS. With `crypto.subtle` hidden: "no key, plain text fallback", `plainFallback: true`.
- 55UR80 (webOS 23, firmware 33.31.90, Chrome 120 web engine, app from `file://`), 2026-12-09, `npm run deploy`, page read through `ares-inspect` (DevTools protocol):
  - First start: `crypto.subtle: yes`, `Round trip: PASS`, `plainFallback: false`.
  - After `ares-launch --close` and a new launch: `Previous start: PASS` (the key in IndexedDB survived the restart), `Round trip: PASS`, `plainFallback: false`.
- Emulator (webOS 4): **not run**. VirtualBox is not installed on the PC, so the fallback path on Chromium 53 (and whether Chromium 53 can store a `CryptoKey` in IndexedDB) is still untested. The fallback itself is covered by Vitest and headless Chrome with `crypto.subtle` hidden.

### Device test steps (55UR80)

1. `npm run deploy`, then `ares-inspect -d lgtv com.ipvio.stream.webos --open` and run `location.hash = '#secrets'; location.reload()` in the console.
2. Expect `crypto.subtle: yes`, `Round trip: PASS`, `plainFallback: false`.
3. Close the app fully, start it again and repeat step 1: expect `Previous start: PASS` (the key survived the restart).
4. In the webOS 4 emulator, repeat steps 1–3. If `crypto.subtle: no`, expect `Round trip: no key, plain text fallback` and `plainFallback: true`.
