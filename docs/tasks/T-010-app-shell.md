# T-010 App shell, screen routing and webOS lifecycle

**Status:** in review (PR into `dev`)  
**Issue:** #10  
**Milestone:** M0 Scaffold

## What to build

Port the screen priority from `MainActivity.kt` (Player > Person > Detail > Browse > Categories > AddPlaylist > BoomerHome > Search > Home(tab)) as a state machine, plus the overlays slot (remote overlay, what's new, ViewLive panel, MetaBadge, reminder card, profile picker). Handle Back like Android, the exit confirmation, `visibilitychange` (pause playback when hidden), relaunch, and `location.reload()` for the restart action.

## Acceptance criteria

- [ ] Back walks the same screen stack as Android.
- [ ] Hiding the app is reported to the player (`onVisibility`; the pause itself is T-014). A relaunch behaves like Android `homeSignal`: back to the Home tab, an open player or add screen stays.
- [ ] Startup order equals `StartupLogic`.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`MainActivity.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/MainActivity.kt)
- [`Nav.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Nav.kt)
- [`StartupLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/StartupLogic.kt)

## Android tests to port

- [`StartupLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/StartupLogicTest.kt)

## Risks

Low.

## Blocked by

- #6 (T-006) Spatial navigation and remote keys

## Implementation

- `src/logic/nav-logic.ts`: the `AppContent` screen state (`Nav`), the screen priority `screenOf` (Player > Person > Detail > Browse > Categories > AddPlaylist > BoomerHome > Search (needs a loaded list) > Home), `pushTop` / the detail trail (Movie → Person → Movie), `closePlayer` (live and catch-up land on Live TV), `back` (what the outermost BackHandler of each screen does), `homeSignal` (relaunch), `exitNow` (Back twice within 2.5 s).
- `src/logic/startup-logic.ts`: `StartupLogic.kt` (refresh and catch-up delays), with the ported `StartupLogicTest.kt`. Used by T-025 and T-039.
- `src/ui/back.ts`: `useBack(run, enabled)` = Compose `BackHandler`: the enabled handler composed last wins, a disabled one keeps its place; with none enabled Back quits (Android's default). Key repeats are ignored (one Back per press), so holding Back neither skips the exit confirmation nor pops several pages. Only the shell installs it (`initBack`), so the dev pages still see Back as a key.
- `src/platform/lifecycle.ts`: `onVisibility` (`visibilitychange`), `onRelaunch` (`webOSRelaunch`), `exitApp` (`window.close()`, after the app's own confirmation as LG's Back button guide asks), `restartApp` (`location.reload()`).
- `src/data/general.ts`: `lang` and `confirm_exit` from `ipvio_general`; `indexForSetting` in `i18n-core.ts` ports `Lang.index` ("" = device language, unknown code = German).
- `src/main.tsx`: startup order as far as ported: settings, then the UI language (dictionary loaded and `dir` set before the first frame, Norigin `updateRtl` for Arabic), then the shell.
- `src/app/App.tsx`: the shell. Exit confirmation: "Press Back again to exit" toast (2 s, Android `LENGTH_SHORT`), second Back within 2.5 s quits; without "Confirm exit" the first Back quits. Overlays slot with the Android conditions in a comment; each overlay joins with its task (phone remote T-063, What's new T-060, View settings live panel T-051, MetaBadge T-029, reminder card T-040); the profile picker gates the shell from T-055.
- `src/app/placeholder.tsx`: dev stand-in for every screen (English developer text) with buttons that open the other screens, so routing and Back can be checked on the TV. Each screen task replaces its case.

### Decisions (maintainer, 2026-12-09)

- Relaunch follows Android `homeSignal`; the acceptance criterion was reworded to match.
- The real pause on hide is part of T-014 (criterion added there).
- The overlays slot stays a comment in `App.tsx`; each overlay task adds its component and its show condition.

### Notes for the maintainer

- **Relaunch follows Android, not the literal criterion.** Android (`onUserLeaveHint` + `onRestart` → `AppNav.homeSignal`) returns to the Home tab after the Home key, unless the player or the add screen is open; then that screen stays. The shell does the same on `webOSRelaunch`. "Relaunch resumes the last screen" therefore holds for the player and the add screen only. Say if the criterion meant something else. Android resets only after the Home key (`leftByUser`); webOS resets on every `webOSRelaunch` (launcher, `ares-launch`) and not when the app comes back without one.
- **Pause when hidden** is wired as `onVisibility`; the player placeholder logs "hidden: pause". The real pause joins with the player (T-014, note added there).
- **Startup order:** `StartupLogic` is ported; the steps of `MainActivity.onCreate` that need stores not ported yet (profiles, playlist pre-read, Boomer, sidebar, live settings) join with their tasks. Start tab is Home until T-052 (`resolveStartTab`), `adding` is false until T-019/T-024, settings are read for profile 0 until T-055 (`shortcut:` comments in the code).
- No `docs/PARITY.md` entry: nothing is degraded. The toast is in-app (Android uses a system toast); the shared toast component comes with T-011.

## Test results

- PC (2026-12-09): `npm run typecheck`, `npm run lint`, `npm test` (22 files, 258 tests; new: `startup-logic.test.ts` (ported, 4), `nav-logic.test.ts` (15), `back.test.ts` (3), `general.test.ts` (2), `indexForSetting` in `i18n-core.test.ts` (2)) and `npm run package` pass.
- Headless desktop Chrome on the built legacy bundle from `file://` (DevTools protocol, real key events): start on Home; OK opens Detail; Person over Detail; Detail over Person; Back walks Detail → Person → Detail → Home; live player Back lands on Live TV (tab 3); `webOSRelaunch` returns to Home tab 0; first Back on Home shows "Press Back again to exit"; second Back within 2.5 s calls `window.close()`; holding Back (auto-repeat) after the window shows the hint and does not quit. 13/13 PASS (after the review fixes). `visibilitychange` not checked headless.
- Review (two-axis): fixed: Back key repeats ignored; "quit at once" (add screen) vs "confirm exit" (home) decided in `nav-logic` (`'exit'` / `'confirmExit'`); `shortcut:` form for the stand-in flags and the in-app toast. Not changed: Back order by first render matches Compose (callbacks ordered by when they enter composition); the overlays are a documented slot only, each joins with its task; the dev placeholder builds its state changes by hand (dev-only).
- 55UR80: **not run**. Emulator: **not run**.

### Device test steps (55UR80)

1. `npm run deploy`. The app opens on the placeholder Home: logo, title, version, "Screen: home · tab 0".
2. OK on "Detail", then Right + OK on "Person", then OK on "Detail": the line shows detail with 2 pages under it. Back three times: person, detail, home.
3. "Categories", then "Browse": Back shows categories, Back shows home.
4. "Play live", Back: home on tab 3. Back: tab 0.
5. "Play movie": press the Home key, wait, reopen the app from the launcher: the player placeholder is still shown and its log has "hidden: pause" then "shown". Back: home.
6. "Tab Live TV", Home key, reopen from the launcher: "tab 0" (back to Home).
7. Hold Back on a detail page opened over another: only one page closes. On Home tab 0, hold Back: only the hint shows, the app stays.
8. On Home tab 0: Back shows "Press Back again to exit" for 2 s; Back again within 2.5 s quits the app. Reopen; Back, wait 3 s, Back: the toast shows again (no quit).
9. "Add playlist", Back: the app quits (nothing loaded, so the add screen cannot be cancelled, like Android).
10. "Restart": the app reloads to Home.
11. `index.html#keys`: Back is still shown as a key and does not quit.
