# T-008 Storage layer: SharedPreferences mirror, IndexedDB, Java hashCode

**Status:** in review (PR into `dev`)  
**Issue:** #8  
**Milestone:** M0 Scaffold

## What to build

Implement `Prefs` that mirrors each Android SharedPreferences file as a localStorage namespace with the same file names and keys and typed values (string, bool, int, long, float, string set). Profile N uses the suffix `_p<N>`, profile 0 the plain name. Add an IndexedDB store for large data (playlist cache, EPG, metadata). Port Java `String.hashCode()` exactly (item IDs, series `s_` prefix).

## Acceptance criteria

- [x] `javaHashCode` equals Kotlin results for ASCII, Unicode, emoji and long URLs (golden table generated from Kotlin).
- [x] Prefs round-trip all value types; the string-set type matches the backup tag `t`.
- [x] Quota errors are caught and reported, never crash.
- [x] Profile suffix rules equal `Profiles.kt`.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Store.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Store.kt)
- [`Profiles.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Profiles.kt) (name scoping)
- [`Backup.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Backup.kt) (NAMES and type tags)
- [`Models.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Models.kt) (item ids)

## Android tests to port

- [`CoreLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/CoreLogicTest.kt) (where it covers ids)

## Risks

Medium: any mismatch here breaks backup and Drive compatibility later.

## Blocked by

- #1 (T-001) Project scaffold: Vite, TypeScript, Preact, packaging

## What was built

- `src/data/java-hash.ts` — `javaHashCode`, an exact port of Java `String.hashCode()` (32-bit signed, over UTF-16 code units).
- `src/data/item-id.ts` — item ids: `urlId` (movie/live = hash of the URL as a decimal string), `seriesId` / `SERIES_ID_PREFIX` (`s_`).
- `src/data/profiles.ts` — profile name scoping: `scopedName` (`_p<N>` suffix, profile 0 plain), `SCOPED_FILES`, `PROFILES_META`, `PROFILE_MAX`, `defaultName`. The stateful parts of `Profiles.kt` (active profile, meta persistence, picker) are left for a later task.
- `src/data/prefs.ts` — `Prefs`: one SharedPreferences file as one backing entry, typed get/put, an `Editor` (`commit`/`apply`/`clear`/`remove`), `all()`, `entriesTagged()` (the backup tags, string set = `t`). `openPrefs` applies the profile suffix.
- `src/platform/storage.ts` — `KeyValueStore` interface with the `localStorage` adapter and an in-memory store.
- `src/platform/large-store.ts`, `src/platform/indexed-db.ts` — `LargeStore` interface with the IndexedDB adapter and an in-memory store, for the playlist cache / EPG / metadata.

### Notes

- Each SharedPreferences file is stored as one `localStorage` entry (name = the scoped file name) holding a JSON object of `[tag, value]` entries. The tags are the backup format's (`Backup.kt`), so the future backup writer reuses this representation.
- Java `Long` is 64-bit; JS numbers are safe to 2^53. All preference longs on Android (timestamps, positions in ms) are far within that, so there is no practical difference and no parity gap.
- The `CoreLogicTest.kt` id coverage runs through the M3U parser, which is T-009; its id expectations for the sample URLs are ported directly as `item-id` tests here, and the full parser round-trip test lands with T-009.

## Test results

On the PC (2026-12-03): `npm run lint`, `npm run typecheck`, `npm test` (7 files, 114 tests), `npm run build` all pass. The new modules are not imported into the app yet, so the bundle is unchanged.

Not run: device/emulator. The IndexedDB adapter (`src/platform/indexed-db.ts`) has no Vitest coverage (node has no IndexedDB) and needs an emulator/55UR80 smoke test; the pure logic and the in-memory stores are fully covered.

### Device test steps (55UR80)

Storage has no screen of its own yet; verify through later features that use it, or in the dev tools of the TV browser:

1. Install and launch the `.ipk`.
2. In the app's web inspector console, confirm `window.localStorage` and `window.indexedDB` exist.
3. After the first feature that writes a preference lands, confirm the entry name matches the Android file name and survives an app relaunch.
