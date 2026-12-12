# T-087 Language question for very large playlists

**Status:** ready-for-agent  
**Issue:** #113  
**Milestone:** M2 Sources

## What to build

Port the language question of very large playlists. When a list does not fit in memory, or the user asks for it, the store scans the list first (titles and bytes per language), then the loading screen asks which languages to load, and the load goes on with that choice.

- Store (`src/data/playlist-store.ts`): `LangAsk` (counts, bytes, preselection, budget; `titlesOf`, `estimate`, `fits`, `choose`, `chooseAll`), `requestLanguageChoice` / `askRequested`, `AskAgain` while parsing, the scan pass before parsing (`createM3uScanner` in `src/data/m3u-parser.ts`, Android `M3uParser.scanStream`), `askNext` / forceAsk wired (today only remembered, `shortcut:` in `loadInner`), the language filter saved from the answer, cancel answers null.
- Loading screen: `LangPicker`, `LangIntro`, `LangSelect`, `LangTile` (`LoadingOverlay.kt`) in `src/ui/loading-overlay.tsx`; `PlaylistLoadingOverlay` (`src/ui/add-playlist-screen.tsx`) shows the picker while `langAsk` is set, passes `askRequested`, and shows `SlowHint` after 15 minutes (`LoadFun.stage >= 3`) with "Choose languages".
- Add screen: "Choose languages" next to "Add" when the last error was "too big" (`MSG_TOO_BIG` or `PlaylistLogic.TOO_BIG_HINT`), starting the load with `requestLanguageChoice()` (Android `startLoad(chooseLanguages = true)`).

## Acceptance criteria

- [ ] A list larger than the memory budget asks for languages before parsing; the chosen ones load, the rest are counted only.
- [ ] "Choose languages" on the add screen after a "too big" error asks again.
- [ ] Cancel in the picker stops the load with the cancel message; the job stays remembered.
- [ ] Ported tests pass; device run on the 55UR80 with a list above the budget.

## Notes from T-024

- Split out of T-024 by the maintainer (2026-12-12). Notes in T-011 and T-019 assigned it to T-024; they still describe the parts (`LoadLogic.preselect`, `systemPreselect` and `LoadFun` are ported).
- `LoadingOverlay` already takes `askRequested`, `slowHint`, `onChooseLanguages` and `onCloseHint`; `PlaylistLoadingOverlay` passes none of them yet.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`PlaylistStore.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaylistStore.kt) (`LangAsk`, `askLanguages`, `buildOnce`, `requestLanguageChoice`)
- [`LoadingOverlay.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/LoadingOverlay.kt)
- [`AddPlaylistScreen.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/AddPlaylistScreen.kt) (`startLoad`, "Sprachen wählen")
- [`Models.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Models.kt) (`scanStream`)

## Risks

Medium: the scan pass reads a large list twice; measure the time on the 55UR80.

## Blocked by

- #24 (T-024) Add-playlist screen and playlist management

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
