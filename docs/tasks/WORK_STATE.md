# Work state

- **Current task:** T-009 Secrets at rest (#9), branch `feat/T-009-secrets`, PR #97 into `dev`.
- **Done:** `src/data/secrets.ts` ports `Secrets.kt`: `createSecrets(subtle, keyStore)` with async `encrypt`/`decrypt` (`v1:<iv>:<ct>`, AES-256-GCM, same token format as Android) and `plainFallback`; the app instance `secrets` keeps the non-extractable key `ipvio_secrets_v1` in its own IndexedDB database `ipvio_secrets`. A key that cannot be saved counts as no key and is retried next call. Tests in `src/data/secrets.test.ts` (7). Dev check page `index.html#secrets` (`src/ui/secrets-page.tsx`). Cross-references: T-019 (wire `lists_enc`/`pending_enc`/`lists_enc_unreadable`), T-054 (plain-text hint on the Playlists page).
- **Review (two-axis, this session):** fixed: dev page went through `localStorage` directly (now `localStorageStore`) and used an `ipvio_*` name (now `dev_secrets_probe`); module doc on when `plainFallback` is set (an encrypt error with a key returns null without the flag, like Android); `!` assertions, `tagLength` only in decrypt, names; `LargeStore` doc mentions the key database; T-019 cross-reference.
- **Test results:** PC: lint, typecheck, Vitest (18 files, 232 tests), `npm run package` pass. Headless desktop Chrome on the built bundle from `file://`: `crypto.subtle` present, round trip PASS, key survives a browser restart PASS, with `crypto.subtle` hidden the fallback shows and `plainFallback` is true. 55UR80 and webOS 4 emulator: **not run**.
- **Open problems:**
  - Unverified on device: `crypto.subtle` on `file://` in webOS, and storing a `CryptoKey` in IndexedDB on Chromium 53 (webOS 4). If the key cannot be stored, the app stays on plain text (`plainFallback`), nothing is lost.
  - "Record in Diagnostics" is read as the `plainFallback` flag (Android `Secrets.plainFallback`), shown as a hint by T-054 like Android; the maintainer should confirm.
  - The other Android callers (DriveSync refresh token and passphrase, AppVpn config) are not cross-referenced in their tasks yet.
- **Next step:** maintainer runs the device test steps in `docs/tasks/T-009-secrets.md` and reviews PR #97.

## Previous task

- **T-006 Spatial navigation and remote keys (#6), branch `feat/T-006-spatial-nav-keys`, merged into `dev` (PR #96).**
- **Decision:** the maintainer approved (2026-12-09) `@noriginmedia/norigin-spatial-navigation-core` 4.2.1 (MIT, pulls `lodash-es`) plus an own Preact hook; no React package, no `preact/compat` alias, no build config change.
- **Done:** `src/platform/keys.ts` (webOS key codes, `keyName`, `digitOf`), `src/logic/long-ok.ts` (`Keys.kt` long OK, 350 ms, decided on release), `src/ui/focus.ts` (`initFocus`, `setFocus`, `FocusContext`, `useFocusable`: OK on release, long OK, Menu key up the ancestors, pointer hover and short/long press), dev key test screen `src/ui/keys-page.tsx` at `index.html#keys`, `initFocus()` in `main.tsx`. Licences of Norigin and lodash-es in `licenses/` and `THIRD_PARTY_NOTICES.md`. Lockfile: only the two new packages added (npm on Windows had also dropped the optional `esbuild` entry; restored).
- **Test results:** PC: lint, typecheck, Vitest (17 files, 225 tests), build and `npm run package` pass. Headless desktop Chrome on the built legacy bundle from `file://`: navigation, short/long OK, Menu, Back, Red, pointer hover, short and long pointer press pass (11 checks). 55UR80 (2026-12-09, Magic Remote): keys, Back, short and long OK, pointer hover and press pass (see task file); emulator not run.
- **Review (two-axis, this session):** fixed: pointer long press, Menu on ancestors, pointer only on elements with an action (no container flicker), `long-ok.ts` moved to `src/logic/` (ARCHITECTURE §3), unused hook options removed, `key` props. Not changed: a lost OK key-up (system overlay) leaves Norigin's press counter set, so the next OK press is not timed as a new press until a key-up arrives; `parentFocusKey` changes after mount are not applied; no shared focus-ring style yet (components, T-011).
- **Open problems:**
  - Channel up/down 33/34 confirmed on the 55UR80. LG remotes have no Menu key; 93 (PC ContextMenu) stays a `shortcut:` in `keys.ts`. Media keys not tested (no standard remote).
  - Pointer hover and one entry per pointer press confirmed on the 55UR80; whether the 300 ms de-dup in `focus.ts` is ever needed was not recorded. The webOS 4/6 emulator smoke test not run.
  - Whether webOS sends both a key OK and a click for one press in pointer mode is undocumented; `focus.ts` drops a second activation from the other source within 300 ms (`shortcut:`).
  - Norigin `rtl` is not wired to the Arabic direction yet (T-010 app shell).
  - `THIRD_PARTY_NOTICES.md` does not list Preact (MIT, bundled since T-001).
- **Next step:** maintainer runs the device test steps in the task file and reviews the PR.

## Earlier task

- **T-005 Design tokens, scaling and fonts (#5),** branch `feat/T-005-design-tokens`, merged into `dev` (PR #93).
- **Done:** the Android design system is ported to `src/ui/`: `color.ts` (ARGB helpers, Oklab `lerp` like Compose, `toCss`), `theme-math.ts` (`ThemeMath.kt`), `scale.ts` (`DesignK.kt` plus the `General.kt` "Adjust screen" inset), `look.ts` (`Look.kt`), `tokens.ts` (`Ui.kt` `Tok`/`DS`, `PlayerTheme.kt` `PT`), `fonts.ts` + `fonts.css` (Outfit/Inter, `tnum` class), `brand.tsx` (`Brand.kt`), `theme.ts` (CSS variables on `:root`), `tokens-page.tsx` (dev preview at `index.html#tokens`). Licences ship in the `.ipk` (`scripts/package.mjs`). ADR 0009 accepted by the maintainer.
- **Review fixes (this session):** after a two-axis review of PR #93: Oklab colour blending with alpha (card, focus and primary button colours now match Compose); fit insets; `TNUM`; `BrandMark`; `parseHex` takes a sign like Kotlin; `theme.test.ts`; notices and licences copied into the `.ipk`; PARITY entry for "Kompakt"/"Leicht"; removed the unused `Design` object, `BLACK` re-export and `applyTheme` root parameter; less duplication in `look.ts`; ARCHITECTURE, ADR 0009, CHANGELOG and task file updated.
- **Changed files (review fixes):** `src/ui/{color,scale,theme,theme-math,look,tokens,tokens-page}.ts(x)`, `src/ui/{color,scale,theme-math}.test.ts`, `src/ui/theme.test.ts`, `src/ui/brand.tsx`, `src/ui/brand-mark.png`, `src/ui/fonts.css`, `src/main.tsx`, `scripts/package.mjs`, `THIRD_PARTY_NOTICES.md`, `docs/PARITY.md`, `docs/ARCHITECTURE.md`, `docs/adr/0009-fixed-viewport-scale.md`, `CHANGELOG.md`, `docs/tasks/T-005-design-tokens.md`.
- **Test results:** on the PC, after merging `dev` (T-007, T-008): lint, typecheck, Vitest (15 files, 198 tests), build and `npm run package` pass; the `.ipk` contains the notices and both OFL files. Device test on the 55UR80 and the emulator smoke test: **not run**.
- **Open problems:**
  - The contrast and accent-derivation tests use values computed from the formula, not from running the Kotlin code.
  - `lerp` skips Compose's Float16 packing of the Oklab values (a channel can differ by 1 at a rounding edge); marked `shortcut:` in `color.ts`.
  - From T-001: TypeScript stays on 6.0 for typescript-eslint; Prettier ignores Markdown.

## Older task

- **T-007 i18n: Dict*.kt → JSON converter and I18nCore port (#7),** branch `feat/T-007-i18n`, merged into `dev` (PR #94). Review fixes applied; lint, typecheck, Vitest (151 tests after merging `dev`) and build green on the PC. The Arabic layout criterion stays open until the app shell exists.
- **Done (T-007):** `scripts/dict-to-json/` (`dict-convert.ts` rules + `convert.mjs` CLI), `src/i18n/` (`codes.ts`, `i18n-core.ts`, `direction.ts`, `index.ts`), 11 generated `src/i18n/*.json` (2060 rows each, German is the key, no `de.json`). Ported tests: `i18n-core.test.ts`, `dict-convert.test.ts`, `direction.test.ts`. Output verified reproducible byte-for-byte from a clean Android `f4a0360` checkout via plain `node scripts/dict-to-json/convert.mjs <android-stream-dir>`.
  - Fixed issues left in the earlier draft of these files: a `PLACEHOLDER` global-regex `lastIndex` bug that made every placeholder pattern fail to match (reset `lastIndex` in `compilePattern`); `replaceAll` (ES2021) → `.replace(/\\n/g, …)` for the ES2020 lib; `.ts` extension on the `codes` import so plain `node` runs the converter as its docstring says; unused imports/type; `noUncheckedIndexedAccess` assertions in the converter test.
  - Review fixes (PR #94): `[\s\S]` replaces the regex `s` flag (Chromium 53); Android's per-language memo ported; dropped Android raw-row tests ported as `checkBlocks`, run by `convert.mjs`; converter uses language codes instead of bare indices; `codes.ts` imported directly (no re-exports, `src/` no longer imports `scripts/`); ADR 0005 cited for German-as-key; doc comments fixed in `direction.ts` and `index.ts`; `ARCHITECTURE.md` updated.
- **Changed files (T-007):** `scripts/dict-to-json/{dict-convert.ts,dict-convert.test.ts,convert.mjs}`, `src/i18n/{codes.ts,i18n-core.ts,i18n-core.test.ts,direction.ts,direction.test.ts,index.ts,*.json}`, `CHANGELOG.md`, `docs/ARCHITECTURE.md`, `docs/tasks/T-007-i18n.md`, `docs/tasks/WORK_STATE.md`.
- **Open (T-007):** no UI consumes the dictionaries yet — wiring `translate`/`setLanguage` (and a `tr` shorthand) into settings and screens (Android `Lang.index`/`Lang.tr`) is a later task; no 55UR80 device test for this task. No `docs/PARITY.md` entry: lookup, fallbacks, placeholders and RTL all match Android (the missing-key `console.warn` is an addition, not a degradation).

## Oldest task

- **T-008 Storage layer (#8),** branch `agent/issue-8-storage-layer`, merged into `dev`.
- **Done:** `Prefs` mirror of Android SharedPreferences (`src/data/prefs.ts`): one `localStorage` entry per file (name = scoped file name, value = JSON of `[tag, value]` entries), typed get/put, `Editor` (`commit`/`apply`/`clear`/`remove`), `all()`, `entriesTagged()` (backup tags, string set = `t`), `openPrefs` applies the profile suffix. Profile scoping (`src/data/profiles.ts`): `scopedName` (`_p<N>`, profile 0 plain), `SCOPED_FILES`, `PROFILES_META`, `PROFILE_MAX`, `defaultName`. Java `String.hashCode()` port (`src/data/java-hash.ts`) + item ids (`src/data/item-id.ts`: `urlId`, `seriesId`, `SERIES_ID_PREFIX`). Platform adapters: `KeyValueStore` + `localStorage`/memory stores (`src/platform/storage.ts`), `LargeStore` + IndexedDB/memory stores (`src/platform/large-store.ts`, `src/platform/indexed-db.ts`). Golden hashCode table verified independently with BigInt.
- **Changed files:** added `src/data/{java-hash,item-id,profiles,prefs}.ts` (+ `.test.ts` for java-hash, profiles, prefs), `src/platform/{storage,large-store,indexed-db}.ts` (+ `large-store.test.ts`); updated `CHANGELOG.md`, `docs/ARCHITECTURE.md`, `docs/tasks/T-008-storage-layer.md`, this file.
- **Test results:** PC (2026-12-03): `npm run lint`, `npm run typecheck`, `npm test` (7 files, 114 tests), `npm run build` pass. New modules are not imported into the app yet, so the bundle is unchanged. Device/emulator not run; the IndexedDB adapter has no Vitest coverage (node has no IndexedDB) and needs a smoke test.
- **Open problems:**
  - `CoreLogicTest.kt` id coverage runs through the M3U parser (T-009); its sample-URL id expectations are ported here as `item-id` tests, full parser round-trip lands with T-009.
  - From T-004: TypeScript stays on 6.0 for typescript-eslint; Prettier ignores Markdown.
