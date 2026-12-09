# Work state

- **Current task:** T-005 Design tokens, scaling and fonts (#5), branch `feat/T-005-design-tokens`, PR #93 into `dev`.
- **Done:** the Android design system is ported to `src/ui/`: `color.ts` (ARGB helpers, Oklab `lerp` like Compose, `toCss`), `theme-math.ts` (`ThemeMath.kt`), `scale.ts` (`DesignK.kt` plus the `General.kt` "Adjust screen" inset), `look.ts` (`Look.kt`), `tokens.ts` (`Ui.kt` `Tok`/`DS`, `PlayerTheme.kt` `PT`), `fonts.ts` + `fonts.css` (Outfit/Inter, `tnum` class), `brand.tsx` (`Brand.kt`), `theme.ts` (CSS variables on `:root`), `tokens-page.tsx` (dev preview at `index.html#tokens`). Licences ship in the `.ipk` (`scripts/package.mjs`). ADR 0009 accepted by the maintainer.
- **Review fixes (this session):** after a two-axis review of PR #93: Oklab colour blending with alpha (card, focus and primary button colours now match Compose); fit insets; `TNUM`; `BrandMark`; `parseHex` takes a sign like Kotlin; `theme.test.ts`; notices and licences copied into the `.ipk`; PARITY entry for "Kompakt"/"Leicht"; removed the unused `Design` object, `BLACK` re-export and `applyTheme` root parameter; less duplication in `look.ts`; ARCHITECTURE, ADR 0009, CHANGELOG and task file updated.
- **Changed files (review fixes):** `src/ui/{color,scale,theme,theme-math,look,tokens,tokens-page}.ts(x)`, `src/ui/{color,scale,theme-math}.test.ts`, `src/ui/theme.test.ts`, `src/ui/brand.tsx`, `src/ui/brand-mark.png`, `src/ui/fonts.css`, `src/main.tsx`, `scripts/package.mjs`, `THIRD_PARTY_NOTICES.md`, `docs/PARITY.md`, `docs/ARCHITECTURE.md`, `docs/adr/0009-fixed-viewport-scale.md`, `CHANGELOG.md`, `docs/tasks/T-005-design-tokens.md`.
- **Test results:** on the PC: lint, typecheck, Vitest (8 files, 122 tests), build and `npm run package` pass; the `.ipk` contains the notices and both OFL files. Device test on the 55UR80 and the emulator smoke test: **not run**.
- **Open problems:**
  - The contrast and accent-derivation tests use values computed from the formula, not from running the Kotlin code.
  - `lerp` skips Compose's Float16 packing of the Oklab values (a channel can differ by 1 at a rounding edge); marked `shortcut:` in `color.ts`.
  - From T-001: TypeScript stays on 6.0 for typescript-eslint; Prettier ignores Markdown.
- **Next step:** the maintainer reviews PR #93, runs the device test steps in the task file and merges. Then the next frontier task.
