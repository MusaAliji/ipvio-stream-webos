# T-024 Add-playlist screen and playlist management

**Status:** in review (PR #114 into `dev`)  
**Issue:** #24  
**Milestone:** M2 Sources

## What to build

Port the add-playlist screen and flow (M3U URL, Xtream login, Stalker later), the edit window, playlist management logic and the webOS virtual keyboard handling. The phone remote shortcut is added in M8.

## Acceptance criteria

- [ ] Add, edit, delete and switch playlists on the TV.
- [ ] The system keyboard opens on text fields and closes on Back.
- [ ] Ported tests pass.

## Decisions (maintainer, 2026-12-12)

- The language question of very large playlists (scan pass, `LangAsk`, `LangPicker`, "Choose languages") is split out into T-087 (#113), which blocks v0.1.0 (T-049); a too-big list still stops with the "too big" message.
- Add-screen parts that need later tasks are left out until their task, with a note there: Stalker portal (T-062), device file and phone card (T-064), backup from another device (T-065), "Continue without playlist" (T-026).
- "Paste from clipboard" is not ported: no clipboard on the TV. Covered by the existing PARITY row "Clipboard paste" (replaced by the phone remote, T-064).
- The edit window opens from a stand-in row on the placeholder home screen until Settings > Playlists (T-054). The refresh-plan editor and `Draft.refresh` move to T-025 (note there).

## Done

- `src/logic/add-flow-logic.ts`, `src/logic/playlist-manage-logic.ts`, with the ported tests (`TAB_SETTINGS` in `nav-logic.ts`).
- Store: `switchTo(i)` (+ test). The identifier flag uses `setNativeUa` from `src/data/playlist-ua.ts`.
- `Field`, `ConfirmPill`, `Hint` (`components.tsx`), `SelectRow` (`overlays.tsx`), `pauseNav`, `moveFocus` (`focus.ts`).
- `src/ui/add-playlist-screen.tsx` (+ CSS): the screen, `PlaylistLoadingOverlay`, `BackupFields`, `HostHealthLine`, `useStoreUpdates`.
- `src/ui/playlist-edit-dialog.tsx`.
- `App.tsx`: start on the add screen (`main.tsx` waits for `init` and `pending`), cancellable once playlists exist, reload after closing (`AddFlowLogic`), loading screen while a switched list is read; `placeholder.tsx` row "Edit: <name>".
- Docs: CHANGELOG, ARCHITECTURE, T-087 task file and issue #113, notes in T-025, T-026, T-054, T-062, T-064, T-065; T-049 blocked by #113.

## Review (two-axis, 2026-12-12)

- Fixed (standards): the webOS `keyboardStateChange` event goes through the platform adapter `onKeyboardVisibility` (`src/platform/keys.ts`); the backup-server widgets moved to `src/ui/backup-fields.tsx` and the store hook to `src/ui/use-store.ts` (the edit window no longer imports the add screen); the edit window has its own CSS; a misplaced doc comment in `overlays.tsx`; a `shortcut:` comment without its upgrade point; repeated "An"/"Aus"; a CSS `!important`.
- Fixed (spec): Enter, Up and Down in an editing `Field` also reached Norigin after it resumed (Enter opened the keyboard again, Up/Down moved two steps): the field now stops the event. `switchTo` waited for `persist` between emptying the list and taking the load lock: the load now starts first (+ test). A rename did not notify the screens (+ test). A second OK on "Add" while the backup servers were saved could start a second load and close the screen: ignored now. The remembered entry could overwrite typing: the form appears once it is read.
- Not changed: the form passes about 20 props (`Form` is separate so its focus hooks are not behind the loading early return); `shouldReloadAfterAddClosed` keeps Android's five booleans; the shell re-renders on every store change, load progress included (`shortcut:` in `App.tsx`, until Home is costly); the edit window's error colour stays Android's `#FF8A80`; no `Field` test without a DOM environment.

## Device test steps (55UR80)

1. Without saved playlists (or after deleting all), start the app: the add screen opens, focus on "M3U link"; Back quits.
2. Move to the M3U field: it is highlighted, no keyboard. OK: the system keyboard opens; type an address; Enter (Done) closes it and focus stays on the field. Open it again and press Back: the keyboard closes, the field keeps the text, the screen stays.
3. "Add": the loading screen shows progress; the list loads and the screen closes.
4. Stand-in home screen: "Add playlist" opens the screen with "Cancel"; Back leaves it. Add an Xtream login with a wrong backup address: "Backup server invalid"; with a valid one it loads.
5. Row "Edit: <name>": rename, change the content mode, "Apply": the name and mode apply. "Make main list" on the other playlist: the loading screen, then that list. "Delete" twice: gone; deleting the last opens the add screen.
6. Password field: shown as dots, "Show password" shows it. Up/Down while typing (if the keyboard lets arrows through) leave the field.

## Notes from T-011

- The Android text field (`Ui.kt` `Field`: focus highlights, OK starts editing and opens the keyboard, Up/Down leave the field, Done returns to the highlighted state, `password`, `number`, `autoOpen`, `height`) was not ported in T-011 because it needs the webOS virtual keyboard handling of this task. Port it here into `src/ui/components.tsx`.

## Notes from T-019

- The language question of very large lists is not wired: the store stops with "too big" when the heap passes 85 % and sets `askNext`. Port `LangAsk`, the scan pass (`M3uParser.scanStream`) and `askRequested` into `src/data/playlist-store.ts`; `LoadLogic.preselect`, `systemPreselect` and `LoadFun` are ported. The store's `state` feeds `LoadingOverlay`; `pending()` gives the remembered job for "continue loading".

## Notes from T-020

- The quick scan pass is `createM3uScanner` in `src/data/m3u-parser.ts` (Android `M3uParser.scanStream`): titles and bytes per language without building entries, fed line by line like the parser.
- `PlaylistLogic.xtreamUrl` is ported (Java `URLEncoder` encoding); the store already refuses non-http(s) addresses with "Bitte eine gültige Adresse eingeben (beginnt mit http:// oder https://)." in `state.error`.
- `LoadLogic.FACTOR` is 2.3 on webOS (maintainer, T-020): about 63 MB of list fit on the 55UR80, so large provider lists reach the language question sooner than on Android.

## Notes from T-022

- Port `BackupFields`, "+ Backup-Server" and `HostHealthLine` (`AddPlaylistScreen.kt`) for Xtream logins: `store.setBackups(url, list)` before the load (failover then applies while the playlist is added), `store.backups(url)` for a pending add, `backupsValid` with `HostFailoverLogic.normalize` and the error `BACKUP_INVALID`; the state line reads `health(normalize(addr))` from `src/data/host-failover.ts` and updates on `onHealth`.

## Notes from T-023

- The edit dialog (Android `PlaylistEditDialog`) saves "Also show" and the content mode through the store: `setShown(i, on)` then `applyMulti()`; `setMode(url, mode)` then `reapplyLanguages()`, and `applyMode()` if that returns false. Labels: `PlaylistModeLogic.labels`. `extraError` is the notice when a further playlist could not be loaded.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`AddPlaylistScreen.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/AddPlaylistScreen.kt)
- [`AddFlowLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/AddFlowLogic.kt)
- [`PlaylistEditDialog.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistEditDialog.kt)
- [`PlaylistManageLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistManageLogic.kt)

## Android tests to port

- [`AddFlowLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/AddFlowLogicTest.kt)
- [`PlaylistManageLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/PlaylistManageLogicTest.kt)

## Risks

Low.

## Blocked by

- #11 (T-011) Shared component library and icons
- #21 (T-021) Xtream source

## Test results

- PC: typecheck, lint, Vitest (70 files, 649 tests), `npm run package` pass.
- `Field` and the screens have no automated test (no DOM test environment; adding one is a dependency change): checked on the device only.
- 55UR80 (webOS 25, 2026-12-12, build `eae9c60`, agent via `ares-inspect`: remote keys sent to the page as `keydown`/`keyup`, buttons pressed through the pointer path, test lists from a PC server):
  1. Pass: without saved playlists the app starts on the add screen (English), focus on "M3U link", no "Cancel".
  2. Pass: Down highlights the field without the keyboard; OK starts editing and webOS reports the system keyboard shown (`keyboardStateChange` true); Enter (Done) ends editing, the keyboard hides (false), the text stays, focus stays on the field, the keyboard does not open again; Back sent to the page ends editing the same way and the app stays.
  3. Pass: "Add" shows the loading screen (all phases), the list loads in 2.6 s and the screen closes.
  4. Pass: "Add playlist" offers "Cancel", Back leaves; a second list is added and becomes the main list. Xtream: an invalid backup address gives "Invalid backup server: enter an address like http://server.tld:8080."; "+ Backup server" adds a field.
  5. Pass: the edit window opens with focus on the name (not editing); rename and "Live TV only" apply, the row shows the new name at once, `ipvio_plmode` saved; "Make main list" shows the loading screen and reads the cache (no request); "Delete" asks "Really? OK to confirm", the second press removes it and the new main list is fetched again (as Android's `load(ctx, u, false)`); deleting the last opens the add screen without "Cancel".
  6. Pass: the password is masked, "Show password" shows it; Down from an editing field moves one step (to "Show password"), Up one step (to the server field).
- **Not checked on the device:** keys pressed on the real remote while the system keyboard is open (its own Back and Done reach the keyboard first; LG's docs do not say whether the page then gets them), and the 1.5 s close after the keyboard hides itself. The maintainer checks these with the remote.
- Emulator: **not run**.
- TV state: `ipvio` restored to its state before the run, `ipvio_plmode` removed, test playlists deleted in the app (their caches with them; `cnt_`/`ua_native_` entries of deleted lists stay, as on Android, and were removed with the restore).
