# T-032 Detail screen, seasons and episodes

**Status:** ready-for-agent  
**Issue:** #32  
**Milestone:** M3 Main UI

## What to build

Port the detail screen: info, actions (play, resume, favourite, my list, trailer later), seasons, episodes, "go to episode" for long series, new episodes. Stream info is added in M9 (T-074).

## Acceptance criteria

- [ ] Matches Android screenshots.
- [ ] Ported tests pass.

## Notes from T-015

- Port `WatchStore.target` (`Store.kt`): the current URL from the loaded playlist, the episode by season and number (`ResumeLogic.seasonEp` for old entries), and its "Resume #…: entry … → plays …" line in `resumeLog`.
- The Resume button, "Play again", progress bars and watched marks read `watchStore` and `epProgress` (`src/data/watch.ts`); marking by hand is `epProgress.mark` plus dropping the resume point (`watchStore.remove`).

## Notes from T-023

- Opening a series loads its seasons when it is a placeholder: `createLazySeries({ episodeList: store.episodeList })` (`src/data/lazy-series.ts`, `isStub`, `full`, `load`; null = no answer). The chosen source per title is `variantPref` (`src/data/variant-pref.ts`, `ipvio_variants`), the argument of `pickVariant`.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`DetailScreen.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/DetailScreen.kt)
- [`EpisodeLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/EpisodeLogic.kt)
- [`NewEpisodes.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/NewEpisodes.kt)
- [`NewEpisodeLogic.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/NewEpisodeLogic.kt)

## Android tests to port

- [`EpisodeLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/EpisodeLogicTest.kt)
- [`NewEpisodeLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/NewEpisodeLogicTest.kt)

## Risks

Low.

## Blocked by

- #31 (T-031) Movies and Series: browse, categories, filters, automatic genres

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
