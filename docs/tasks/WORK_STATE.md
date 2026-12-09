# Work state

- **Current task:** T-011 Shared component library and icons (#11), branch `feat/T-011-components` (from `dev` after PR #98), PR #99 into `dev`.
- **Decision (maintainer, 2026-12-09):** plan approved as proposed: icons, widgets, cards, overlays, loading overlay as a display component, own virtual grid (no dependency), gallery at `index.html#components`; `Field` to T-024, `LangPicker`/`LoadFun` to the playlist tasks, `MenuIcon` to T-027.
- **Done:** `src/ui/icons.tsx` (75 icons as SVG), `components.tsx`, `cards.tsx`, `overlays.tsx` (popup, card menu, dialog, toast in a body layer), `loading-overlay.tsx`, `design-preview.tsx`, `virtual-grid.tsx` + `src/logic/virtual-window.ts`, `src/logic/card-logic.ts`, `gallery-page.tsx`/`.css`, `components.css`; `focus.ts` (`onArrow`, reveal on focus, `useFocusTrap`, `currentFocusKey`, real pointer moves only); `i18n` `tr`/`langCode`; theme units `--dp`/`--sp`/`--dpx`; `App.tsx` uses the shared toast (no `lang` prop). Docs: task file, CHANGELOG, ARCHITECTURE, notes in T-019, T-024, T-027, T-051.
- **Review (two-axis, this session):** fixed: virtual grid clamping, re-measuring, `SmoothSpec` peek and easing, card menu anchored to a grid card, `pad`; failed image hidden in reused cells; slow hint focus boundary; DesignPreview spacing and probe label; hand-overs to T-030 (`EmptyState`, `screenEnter`) and T-033 (live card favourite). Judgement calls kept (details in the task file).
- **Test results:** PC: typecheck, lint, Vitest (25 files, 278 tests), `npm run package` pass. Headless Chrome on the built bundle from `file://`: 33/33 (details in the task file), Arabic mirrored and Left moves forward. 55UR80 (2026-12-09): deployed, gallery renders with 75 icons; maintainer's visual check: looks good; fps and memory **not measured**. Emulator: **not run**.
- **Open problems:**
  - 60 fps and flat memory for the 20,000-item grid: measured on the PC only (heap flat after GC); on the 55UR80 checked visually (looks good), not measured.
  - Focus entering a virtual grid returns to the last focused card, not the nearest one (`shortcut:`).
  - JavaScript grew 102 → 160 kB (11 kB is the Unicode letter class of `initialsOf`).
- **Next step:** maintainer reviews PR #99; optional: measure fps and memory on the 55UR80 (device step 7).

## Previous task

- **T-010 App shell, screen routing and webOS lifecycle (#10), branch `feat/T-010-app-shell`, merged into `dev` (PR #98).**
- **Done:** `src/logic/nav-logic.ts` (screen priority of `MainActivity.kt`, detail trail, `back` per screen, `homeSignal`, `closePlayer`, `exitNow`), `src/logic/startup-logic.ts` (ported with `StartupLogicTest`), `src/ui/back.ts` (`useBack` = Compose `BackHandler`, key repeats ignored), `src/platform/lifecycle.ts` (`visibilitychange`, `webOSRelaunch`, `window.close()`, `location.reload()`), `src/data/general.ts` (`lang`, `confirm_exit`), `indexForSetting` (`Lang.index`), `setRtl`, `src/app/App.tsx` shell with the exit toast, `src/app/placeholder.tsx` dev stand-in screens. Docs: task file, CHANGELOG, ARCHITECTURE, note in T-014.
- **Review (two-axis, this session):** fixed: Back key auto-repeat skipped the exit confirmation; quit-at-once vs confirm-exit decided in logic; `shortcut:` comments. Not changed: Back order (matches Compose), overlays only a documented slot, dev placeholder state changes by hand.
- **Test results:** PC: typecheck, lint, Vitest (22 files, 258 tests), `npm run package` pass. Headless Chrome on the built bundle from `file://`: 13/13 (routing, Back walk, live player to Live TV, relaunch, exit toast and quit, held Back). 55UR80 and emulator: **not run**.
- **Decisions (maintainer, 2026-12-09):** relaunch = Android `homeSignal` (criterion reworded); pause on hide moves to T-014 (criterion added there); overlays stay a comment slot until their tasks.
- **Open problems:**
  - Settings read for profile 0 only (T-055); start tab Home (T-052); `adding`/list/Boomer flags are stand-ins (T-019, T-024, T-059).
  - Whether `navigator.language` on webOS follows the TV menu language is unverified.
- **Next step:** maintainer runs the device test steps (task file, PR #98) on the 55UR80 and reviews the PR.

## Earlier task

- **T-009 Secrets at rest (#9), branch `feat/T-009-secrets`, merged into `dev` (PR #97).**
- **Done:** `src/data/secrets.ts` ports `Secrets.kt`: `createSecrets(subtle, keyStore)` with async `encrypt`/`decrypt` (`v1:<iv>:<ct>`, AES-256-GCM, same token format as Android) and `plainFallback`; the app instance `secrets` keeps the non-extractable key `ipvio_secrets_v1` in its own IndexedDB database `ipvio_secrets`. A key that cannot be saved counts as no key and is retried next call. Tests in `src/data/secrets.test.ts` (7). Dev check page `index.html#secrets` (`src/ui/secrets-page.tsx`). Cross-references: T-019 (wire `lists_enc`/`pending_enc`/`lists_enc_unreadable`), T-054 (plain-text hint on the Playlists page).
- **Review (two-axis, this session):** fixed: dev page went through `localStorage` directly (now `localStorageStore`) and used an `ipvio_*` name (now `dev_secrets_probe`); module doc on when `plainFallback` is set (an encrypt error with a key returns null without the flag, like Android); `!` assertions, `tagLength` only in decrypt, names; `LargeStore` doc mentions the key database; T-019 cross-reference.
- **Test results:** PC: lint, typecheck, Vitest (18 files, 232 tests), `npm run package` pass. Headless desktop Chrome on the built bundle from `file://`: `crypto.subtle` present, round trip PASS, key survives a browser restart PASS, with `crypto.subtle` hidden the fallback shows and `plainFallback` is true. 55UR80 (2026-12-09): round trip PASS from `file://`, key survives a full app close and relaunch PASS. webOS 4 emulator: **not run** (VirtualBox not installed).
- **Decisions (maintainer, 2026-12-09):** approach approved; names `ipvio_secrets` / `ipvio_secrets_v1` final; "Diagnostics" = `plainFallback` flag plus the T-054 hint, like Android; notes added to T-073 and T-074 (VPN is removed, no note). Details in the task file.
- **Open problems:**
  - Verified on the 55UR80 (webOS 23). Unverified on webOS 4: `crypto.subtle` on `file://` and storing a `CryptoKey` in IndexedDB on Chromium 53; the emulator needs VirtualBox. If the key cannot be stored, the app stays on plain text (`plainFallback`), nothing is lost.
- **Next step:** the webOS 4 emulator test (task file step 4) once VirtualBox and the emulator are installed.

## Older task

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

## Oldest task

- **T-005 Design tokens, scaling and fonts (#5),** branch `feat/T-005-design-tokens`, merged into `dev` (PR #93).
- **Done:** the Android design system is ported to `src/ui/`: `color.ts` (ARGB helpers, Oklab `lerp` like Compose, `toCss`), `theme-math.ts` (`ThemeMath.kt`), `scale.ts` (`DesignK.kt` plus the `General.kt` "Adjust screen" inset), `look.ts` (`Look.kt`), `tokens.ts` (`Ui.kt` `Tok`/`DS`, `PlayerTheme.kt` `PT`), `fonts.ts` + `fonts.css` (Outfit/Inter, `tnum` class), `brand.tsx` (`Brand.kt`), `theme.ts` (CSS variables on `:root`), `tokens-page.tsx` (dev preview at `index.html#tokens`). Licences ship in the `.ipk` (`scripts/package.mjs`). ADR 0009 accepted by the maintainer.
- **Review fixes (this session):** after a two-axis review of PR #93: Oklab colour blending with alpha (card, focus and primary button colours now match Compose); fit insets; `TNUM`; `BrandMark`; `parseHex` takes a sign like Kotlin; `theme.test.ts`; notices and licences copied into the `.ipk`; PARITY entry for "Kompakt"/"Leicht"; removed the unused `Design` object, `BLACK` re-export and `applyTheme` root parameter; less duplication in `look.ts`; ARCHITECTURE, ADR 0009, CHANGELOG and task file updated.
- **Changed files (review fixes):** `src/ui/{color,scale,theme,theme-math,look,tokens,tokens-page}.ts(x)`, `src/ui/{color,scale,theme-math}.test.ts`, `src/ui/theme.test.ts`, `src/ui/brand.tsx`, `src/ui/brand-mark.png`, `src/ui/fonts.css`, `src/main.tsx`, `scripts/package.mjs`, `THIRD_PARTY_NOTICES.md`, `docs/PARITY.md`, `docs/ARCHITECTURE.md`, `docs/adr/0009-fixed-viewport-scale.md`, `CHANGELOG.md`, `docs/tasks/T-005-design-tokens.md`.
- **Test results:** on the PC, after merging `dev` (T-007, T-008): lint, typecheck, Vitest (15 files, 198 tests), build and `npm run package` pass; the `.ipk` contains the notices and both OFL files. Device test on the 55UR80 and the emulator smoke test: **not run**.
- **Open problems:**
  - The contrast and accent-derivation tests use values computed from the formula, not from running the Kotlin code.
  - `lerp` skips Compose's Float16 packing of the Oklab values (a channel can differ by 1 at a rounding edge); marked `shortcut:` in `color.ts`.
  - From T-001: TypeScript stays on 6.0 for typescript-eslint; Prettier ignores Markdown.

## Task before T-005

- **T-007 i18n: Dict*.kt → JSON converter and I18nCore port (#7),** branch `feat/T-007-i18n`, merged into `dev` (PR #94). Review fixes applied; lint, typecheck, Vitest (151 tests after merging `dev`) and build green on the PC. The Arabic layout criterion stays open until the app shell exists.
- **Done (T-007):** `scripts/dict-to-json/` (`dict-convert.ts` rules + `convert.mjs` CLI), `src/i18n/` (`codes.ts`, `i18n-core.ts`, `direction.ts`, `index.ts`), 11 generated `src/i18n/*.json` (2060 rows each, German is the key, no `de.json`). Ported tests: `i18n-core.test.ts`, `dict-convert.test.ts`, `direction.test.ts`. Output verified reproducible byte-for-byte from a clean Android `f4a0360` checkout via plain `node scripts/dict-to-json/convert.mjs <android-stream-dir>`.
  - Fixed issues left in the earlier draft of these files: a `PLACEHOLDER` global-regex `lastIndex` bug that made every placeholder pattern fail to match (reset `lastIndex` in `compilePattern`); `replaceAll` (ES2021) → `.replace(/\\n/g, …)` for the ES2020 lib; `.ts` extension on the `codes` import so plain `node` runs the converter as its docstring says; unused imports/type; `noUncheckedIndexedAccess` assertions in the converter test.
  - Review fixes (PR #94): `[\s\S]` replaces the regex `s` flag (Chromium 53); Android's per-language memo ported; dropped Android raw-row tests ported as `checkBlocks`, run by `convert.mjs`; converter uses language codes instead of bare indices; `codes.ts` imported directly (no re-exports, `src/` no longer imports `scripts/`); ADR 0005 cited for German-as-key; doc comments fixed in `direction.ts` and `index.ts`; `ARCHITECTURE.md` updated.
- **Changed files (T-007):** `scripts/dict-to-json/{dict-convert.ts,dict-convert.test.ts,convert.mjs}`, `src/i18n/{codes.ts,i18n-core.ts,i18n-core.test.ts,direction.ts,direction.test.ts,index.ts,*.json}`, `CHANGELOG.md`, `docs/ARCHITECTURE.md`, `docs/tasks/T-007-i18n.md`, `docs/tasks/WORK_STATE.md`.
- **Open (T-007):** no UI consumes the dictionaries yet — wiring `translate`/`setLanguage` (and a `tr` shorthand) into settings and screens (Android `Lang.index`/`Lang.tr`) is a later task; no 55UR80 device test for this task. No `docs/PARITY.md` entry: lookup, fallbacks, placeholders and RTL all match Android (the missing-key `console.warn` is an addition, not a degradation).
