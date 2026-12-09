# T-015 Playback positions and resume

**Status:** in review (branch `feat/T-015-playback-positions`)  
**Issue:** #15  
**Milestone:** M1 Playback

## What to build

Port position saving and resume (`ipvio_watch`, `ipvio_eprog`, `ipvio_resumelog`), watched thresholds and the data behind "Continue watching".

## Acceptance criteria

- [x] Resume starts at the remembered position and the thresholds (watched, 30 s minimum) equal Android. Android has no resume prompt: resume is the start position its callers pass (Home "Continue watching", Detail "Resume", start-up resume, phone remote).
- [x] Files, keys and value format equal Android so backups carry positions.

## Decisions (maintainer, 2026-12-09)

- Scope approved as proposed. Android keeps positions in `ipvio_watch` (`WatchStore`), `ipvio_eprog` (`EpProgress`) and `ipvio_resumelog` (`ResumeLog`), not in `ipvio_playback`; that file holds the quality settings (`PlaybackPrefs`) and stays with T-046. Criteria reworded to match Android.
- The next-episode entry waits for T-044 (the player needs the episode list), `WatchStore.target` (current address from the loaded playlist) for T-032, private categories for T-034, `ResumeLog.display`/`removeFor` for T-058/T-034.
- Test seams: `ResumeLogic` and `RecentSortLogic` (pure, Android tests ported), the stores over `memoryStore` with the stored values in Android format; the player wiring checked in headless Chrome and on the TV.

## Done

- `src/logic/resume-logic.ts`: `ResumeLogic` (`finished`: 92 % or the last 90 s after half; `MIN_POS` 30 s; `shouldSave`; `EpPos` `done`/`fraction`; `key` = Android's Long `(season shl 32) or ep`; `encode`/`decode` `s:e:pos:dur;…` with Kotlin `toIntOrNull` rules; `seasonEp`). Tests from `EpisodeLogicTest`.
- `src/logic/recent-sort-logic.ts`: `RecentSortLogic.newestFirst` with its Android test, stable on Chromium 53 (index tie-break).
- `src/data/watch.ts`: `watchStore` (`ipvio_watch` `e`, JSON array `i,t,u,p,d,ts,s,e,n`, at most 30, newest first; `save`, `remove`, `removeAll`), `epProgress` (`ipvio_eprog`, `<time>|s:e:pos:dur;…` per series, once seen stays seen, `mark`, at most 400 series), `resumeLog` (`ipvio_resumelog` `l`, 25 lines, `dd.MM. HH:mm:ss  <German message>`), `saveProgress` (Android `PlayerScreen.saveProgress`: episode progress only when the item is in the playlist, a movie's `(0, 0)` progress only when it is not; Android `seriesItem`, set for movies too). No copy in memory: each call reads the file, so nothing needs a reload after a restore or sync.
- `PlayReq` gains `itemId`, `startMs`, `season`, `episode` (Android names). The player starts at `startMs` and saves every 5 s, when the app is hidden and when it closes. `App` gets the store and profile from `main.tsx`.
- Dev placeholder: the stream buttons carry the item id (`urlId`), a third row lists "Continue watching" and resumes at the remembered position.

## Notes for later tasks

- T-019: the player passes `listed = false` to `saveProgress` (`shortcut:`) until the playlist store can say whether the item is in the loaded playlist.
- T-030 (Home), T-032 (Detail), T-052 (start-up resume), T-063 (phone): read `watchStore(store, profile).entries()` when the screen opens and play with `startMs: e.pos`. Movie cards start at 0, as on Android (`onVod`).
- T-032: port `WatchStore.target` (current URL from the loaded playlist, episode by season and number, logs "Resume #…: entry … → plays …").
- T-044: pass the next episode to `watchStore.save` (`saveProgress` has a `shortcut:` for it).
- T-034: skip private ids in `save` and `put` (`shortcut:` comments), port `ResumeLog.removeFor`.
- T-058: `ResumeLog.display` (translate the message part of each line).
- T-035: `History.add` on play is not part of this task.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Store.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Store.kt) (`WatchStore`, `EpProgress`, `ResumeLog`, `Entry`)
- [`EpisodeLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/EpisodeLogic.kt) (`ResumeLogic`)
- [`PlayerScreen.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerScreen.kt) (`PlayReq`, `saveProgress`)
- [`Playback.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Playback.kt) (`PlaybackPrefs`, moved to T-046)
- [`PlaybackLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlaybackLogic.kt) (ported in T-013)
- [`RecentSortLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/RecentSortLogic.kt)

## Android tests to port

- [`RecentSortLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/RecentSortLogicTest.kt)
- [`EpisodeLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/EpisodeLogicTest.kt) (the `ResumeLogic` cases)

## Risks

Low. `localStorage` writes every 5 s while a movie plays (two small entries); a full quota is reported and never crashes (T-008).

## Blocked by

- #14 (T-014) Player screen skeleton with basic controls
- #8 (T-008) Storage layer: SharedPreferences mirror, IndexedDB, Java hashCode

## Review (two-axis, this session)

- Fixed: `saveProgress` wrote episode and movie progress in every case; now Android's two branches with the `listed` flag. German log keys in this file replaced by the English labels. ARCHITECTURE `src/ui/` row and runtime step. The dev placeholder takes the store and profile from `App` instead of its own profile-0 shortcut. `WatchEntry` documents ms.
- Not changed: a `PlayReq`-from-entry helper (no real caller yet, T-030/T-032 decide); the index tie-break written twice (two lines each); a branded type for episode keys; ported but uncalled `remove`, `removeAll`, `mark`, `clear`, `fraction`, `seasonEp` (approved scope); `entries()` stops at a float or numeric-string field where Android's `getLong` would coerce (Android never writes those).
- On Android a movie in the playlist never gets `(0, 0)` progress from playback, so "Play again" on its Detail page appears only after marking it watched by hand (likely an Android bug). Maintainer, 2026-12-09: keep it as Android.

## Test results

- PC: typecheck, lint, Vitest (36 files, 376 tests), `npm run package` pass.
- Headless desktop Chrome 158 on the built bundle from `file://` (1920 × 1080, keys through the DevTools protocol): 14/14. A seeded `ipvio_watch` entry shows in the dev row and starts at 2:00; the 5 s tick updates `p` and `d` (ms) and writes `ipvio_eprog` `0:0:<s>:<s>`; hiding pauses and saves the exact position; Back frees the `<video>` and saves; small moves of a known entry are not logged; a new title under 30 s is not remembered, from 30 s it is first in the list and logged as "saved: …".
- 55UR80 (webOS 23, 2026-12-09), driven by the agent through `ares-inspect` (Magic Remote pointer and keys through the DevTools protocol, state read from the page; `localStorage` not cleared): device steps 1–6 pass, 21/21 checks.
  - Step 1: BBB past 1:00, Back: saved 66.80 s exactly, row "Resume: HLS TS Big Buck Bunny · 01:06". Step 2: resume starts at 66.80 s.
  - Step 3: a real app switch (`ares-launch com.webos.app.home`): hidden, paused, the position saved at 68.67 s and kept while away; relaunch plays on from there; Back saves 74.91 s.
  - Step 4: after `ares-launch --close` and a relaunch the row is still there ("· 01:14").
  - Step 5: resumed, sought into the last minute, after one save the entry is gone and the log says "finished: HLS TS Big Buck Bunny … 589s/634s".
  - Step 6: 35 s of "HLS live (Unified)", Back: no new entry, lands on Live TV.
  - Found, not part of this task: Right presses in quick succession lose steps on the TV (20 presses 0.9 s apart moved about 12 steps on "HLS TS Big Buck Bunny"); likely the TV's own HLS player reports the old position until a seek lands, and the T-014 seek starts from `position()` (unverified). Android avoids this with its scrub target (T-041). The first step-5 runs failed for that reason only; a note is in T-041.
- Emulator: **not run**.

## Device test steps (55UR80)

1. `npm run deploy`, open the app. On the dev screen, play "HLS TS Big Buck Bunny", seek past 1:00 with Right, wait 6 s, Back.
2. The third row shows "Resume: HLS TS Big Buck Bunny · 01:0x". OK on it: playback starts at that position.
3. While it plays, press Home, wait, reopen the app: the position kept is where it was hidden (Back, check the row).
4. Close the app fully (Back twice or the app switcher) and relaunch: the row is still there.
5. Seek to the last minute (Right repeatedly), wait 6 s, Back: the entry is gone (watched).
6. Play a live stream for a minute, Back: no new entry.
