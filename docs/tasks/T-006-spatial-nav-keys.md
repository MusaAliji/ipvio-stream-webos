# T-006 Spatial navigation and remote keys

**Status:** in review (device test passed)  
**Issue:** #6  
**Milestone:** M0 Scaffold

## What to build

Integrate Norigin spatial navigation and port the key handling: arrows, OK, long OK (about 0.35 s) opens the card menu, Back (461), Menu key, digits 0–9, color keys (red 403 etc.), media keys (play/pause/stop/ff/rw), channel up/down. Focus visuals follow `FocusCompat.kt` and the focus border token.

## Acceptance criteria

- [x] A key test screen shows every key from the LG Magic Remote and the standard remote. (`index.html#keys`; Magic Remote keys verified on the 55UR80, standard-remote media keys not tested: no such remote at hand.)
- [x] Long OK fires after ~0.35 s; a short OK still activates.
- [x] Back never exits the app without the exit flow of T-010.
- [x] Pointer (Magic Remote cursor) hover moves focus.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Keys.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Keys.kt)
- [`FocusCompat.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/FocusCompat.kt)
- [`Components.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Components.kt) (focus handling)

## Android tests to port

- None.

## Risks

Low.

## Blocked by

- #1 (T-001) Project scaffold: Vite, TypeScript, Preact, packaging

## Decisions

- Maintainer approved (2026-12-09) adding `@noriginmedia/norigin-spatial-navigation-core` 4.2.1 (MIT, depends on `lodash-es`) with an own Preact hook, instead of the React package with a `preact/compat` alias. No build config change.
- A short OK runs on release, like a Compose click; a long OK (350 ms from press to release, `Keys.kt` `LONG_OK_MS`) runs its own action on release. Without a long-OK action a long press is an OK.
- `FocusCompat.kt` `enterTo`/`exitTo` map to Norigin `preferredChildFocusKey` and `isFocusBoundary`.
- The Menu key goes to the focused element, else its nearest ancestor with a Menu action (Android `onPreviewKeyEvent` on a screen, e.g. BrowseScreen).
- The pointer: hover moves focus; press and release use the same long-OK timer as the OK key, so a long pointer press is a long OK. Only elements with an action react to the pointer, so hovering a container does not pull focus to its last child.
- Back (461): `appinfo.json` already sets `disableBackHistoryAPI`, so the key reaches the app and nothing exits; the exit flow is T-010.

## Test results

- PC (2026-12-09): `npm run lint`, `npm run typecheck`, `npm test` (17 files, 225 tests; new `src/platform/keys.test.ts`, `src/logic/long-ok.test.ts`), `npm run build` pass.
- Headless desktop Chrome on the built legacy bundle from `file://` (`index.html#keys`, DevTools protocol): initial focus, right arrow, short OK, long OK (500 ms hold), Menu (93), Back (461) and Red (403) shown with the page still open, pointer hover moves focus, a pointer press runs OK, a 500 ms pointer press runs long OK, a key OK 400 ms after a pointer OK still runs. All 11 pass. Menu on an ancestor is not covered by the smoke test.
- 55UR80 (webOS 23, Chrome 120 web engine), 2026-12-09, Magic Remote, run by the maintainer, read back through `ares-inspect`:
  - Received and named: arrows, OK, Back, red/green/yellow/blue, digits 0-9, channel up (33) and down (34).
  - Back: the app stays open.
  - Short OK logs "OK on tile N". Long OK: holding OK sends one keydown, repeats every ~50 ms with `repeat=true`, one keyup; exactly one "Long OK on tile 3" was logged.
  - Not received: Play, Pause, Stop, Rewind, Fast-forward (the Magic Remote has no media keys; not tested, no standard remote at hand) and Menu (LG remotes have none).
  - Also received: keyCode 1536 when the pointer cursor appears (webOS cursor-show code, not a remote key).
  - Pointer (confirmed by the maintainer): hover moves focus, one OK press with the cursor shown logs exactly one entry. Whether webOS sends a key OK and a pointer press together (and the 300 ms de-dup in `focus.ts` drops one) was not recorded.
- Emulator (webOS 4, 6): **not run**.

### Device test steps (55UR80)

1. `npm run deploy`, then `ares-inspect -d lgtv com.ipvio.stream.webos --open` and run `location.hash = '#keys'; location.reload()` in the console to reach the key test screen.
2. Press every key on the Magic Remote and the standard remote: arrows, OK, Back, 0-9, red/green/yellow/blue, play/pause/stop/rewind/fast-forward, channel up/down. Each must light up; note any key that shows as `#<code>` (unknown code) and the codes for channel up/down and any menu/info key.
3. Back: the app must stay open (no exit popup).
4. Tiles: arrows move focus with the accent border; a short OK logs "OK on tile N", holding OK about half a second logs "Long OK on tile N" only once on release.
5. Shake the Magic Remote, move the pointer over a tile: focus follows. Press OK while the pointer is shown: the log gets exactly one "OK on tile N"; hold it about half a second: exactly one "Long OK on tile N" (if two appear or none, the pointer handling in `focus.ts` needs changing).
6. Arrow press after pointer use: focus continues from the hovered tile.
