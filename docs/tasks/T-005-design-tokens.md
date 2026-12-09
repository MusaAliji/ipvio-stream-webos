# T-005 Design tokens, scaling and fonts

**Status:** in review (PR into `dev`)  
**Issue:** #5  
**Milestone:** M0 Scaffold

## What to build

Port the design system: colors and presets (`Look.kt`), tokens `Tok`/`DS` (`Ui.kt`: spacing, PageX 48, PageY 28, sidebar 92/250, radii, focus border 3), the 1658 px design width and scale `k` with `dpx`/`spx` and minimum text size (`DesignK.kt`), contrast/HSV math (`ThemeMath.kt`), player theme (`PlayerTheme.kt`), and bundle the Outfit and Inter fonts with their licences. Expose everything as CSS variables so themes switch at runtime.

## Acceptance criteria

- [x] A token page renders brand green #4ADE80 on navy #0B0F19 with the same spacing and radii as Android at 1920x1080. (`src/ui/tokens-page.tsx`, reached at `index.html#tokens`; tokens come from the CSS variables in `theme.ts`.)
- [x] `k` scaling matches Android for text size and display size settings. (`src/ui/scale.ts`; default display size 85 % gives `k` ≈ 0.68 as in `DesignK.kt`; the "Adjust screen" inset from `General.kt` narrows the layout before `k` is taken; see [ADR 0009](../adr/0009-fixed-viewport-scale.md) and `scale.test.ts`.)
- [x] ThemeMath ported with unit tests (contrast values equal Kotlin results). (`src/ui/theme-math.ts`, `theme-math.test.ts`. The expected contrast values are computed from the same WCAG formula, not taken from a Kotlin run; the accent-derivation tests check the ≥ 4.5:1 result, not Kotlin's exact output.)
- [x] Font licences are in `licenses/` and `THIRD_PARTY_NOTICES.md`. (Both OFL files byte-identical to Android; fonts byte-identical too. `scripts/package.mjs` copies the notices and licences into the `.ipk`.)

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Look.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Look.kt)
- [`Ui.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Ui.kt)
- [`DesignK.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/DesignK.kt)
- [`ThemeMath.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/ThemeMath.kt)
- [`PlayerTheme.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerTheme.kt)
- [`Visuals.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Visuals.kt)
- [`Brand.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Brand.kt)
- [`General.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/General.kt) (font choice, fit insets)
- `app/src/main/res/font/*`
- `licenses/*`

## Android tests to port

- None.

## Risks

Low.

## Blocked by

- #1 (T-001) Project scaffold: Vite, TypeScript, Preact, packaging

## Scope notes

- `Visuals.kt` is reference only here; it is ported with the look settings (T-051).
- `Brand.kt` is ported as `src/ui/brand.tsx` with `ic_brand_mark.png`.
- `PlayerTheme.kt` `TNUM` is the CSS class `tnum` in `fonts.css`.
- Colours blend in Oklab like Compose `lerp`, alpha included (`color.ts`).
- The "Kompakt" and "Leicht" font choices are a `docs/PARITY.md` entry (approved by the maintainer).

## Test results

On the PC: `npm run lint` (ESLint, Prettier, Chromium-53 CSS check over 3
stylesheets), `npm run typecheck` (tsc), `npm test` (8 files, 122 tests),
`npm run build` and `npm run package` all pass; the `.ipk` contains
`THIRD_PARTY_NOTICES.md` and `licenses/OFL_*.txt`. The `.ipk` build emits the two Outfit and five Inter
fonts as fingerprinted assets; the legacy JS chunk is 26.0 kB (gzip 10.2 kB).

Verified against Android 1.4.8 (`f4a0360`): the seven font files and both OFL
licence files are byte-identical (sha256) to the Android originals; `Look.kt`,
`Ui.kt`, `DesignK.kt`, `ThemeMath.kt`, `PlayerTheme.kt` and `General.kt` values
(colours, presets, spacing, radii, borders, `k`, text factors, font list) match.

Device test on the 55UR80: **not run** (no TV in this environment). Suggested
steps for the maintainer:

1. `npm run deploy` to the 55UR80 (`lgtv`), open the app, append `#tokens` to
   reach the token page (`ares-launch -p 'params' ...` or reload via the phone
   remote once T-010 lands; for now edit the launch URL).
2. Confirm brand green (#4ADE80) accents on navy (#0B0F19), legible text from
   ~3 m, rounded cards and the focus border.
3. Confirm Outfit renders (not a fallback) for headings and body text.
4. Repeat a smoke check in the webOS 4 and webOS 6 emulators (fonts load from
   `file://`, no `font-display`).
