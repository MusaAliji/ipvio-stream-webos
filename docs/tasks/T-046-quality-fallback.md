# T-046 Quality choice and fallback to another source

**Status:** ready-for-agent  
**Issue:** #46  
**Milestone:** M5 Full player (v0.1.0)

## What to build

Port quality choice, variant fallback on errors and dead stream tracking (`ipvio_dead`).

## Acceptance criteria

- [ ] A failing source switches to the next variant as on Android.

## Notes from T-013

- `QualityLogic`, `StallLogic` and `DeadLinkLogic` are ported in `src/logic/playback-logic.ts`. `onFail(e)` of `createPlayer` carries `e.status` and `e.code`; `RetryLogic.isDecoderError(e.code)` is Android's `decoder` flag. Count stalls from `onState("buffering")` after the first `"ready"`.
- Native and DASH errors have no HTTP status (`docs/PARITY.md`), so `DeadLinkLogic.counts` sees 0 for them.

## Notes from T-015

- `PlaybackPrefs` (`Playback.kt`, file `ipvio_playback`: `quality`, `fallback`, `probe`, `learned_cap`, `fails_4k`) belongs here; T-015 did not port it (maintainer, 2026-12-09).

## Notes from T-023

- The chosen source of a title (quality, language, playlist label) is `variantPref(store, profile)` (`src/data/variant-pref.ts`, Android `VariantPref`, `ipvio_variants`). Episodes of a series shown from two playlists carry the second one's copy as a variant labelled with its name (`MultiLogic.mergeEpisodes`).

## Android reference (1.4.8, pinned to `f4a0360`)

- [`LiveQuality.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/LiveQuality.kt)
- [`Variants.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Variants.kt)
- [`PlayerNet.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerNet.kt)

## Android tests to port

- None.

## Risks

Low.

## Blocked by

- #42 (T-042) Live player: zapping, number entry, info banner
- #23 (T-023) Several playlists at once, playlist modes, lazy series

## Test results

_Filled in by the PR: checks run, device test on the 55UR80._
