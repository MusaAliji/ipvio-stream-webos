# T-024 Add-playlist screen and playlist management

**Status:** ready-for-agent  
**Issue:** #24  
**Milestone:** M2 Sources

## What to build

Port the add-playlist screen and flow (M3U URL, Xtream login, Stalker later), the edit window, playlist management logic and the webOS virtual keyboard handling. The phone remote shortcut is added in M8.

## Acceptance criteria

- [ ] Add, edit, delete and switch playlists on the TV.
- [ ] The system keyboard opens on text fields and closes on Back.
- [ ] Ported tests pass.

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

_Filled in by the PR: checks run, device test on the 55UR80._
