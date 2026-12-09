---
status: accepted
---

# Design scale on a fixed 1920×1080 viewport

Android lays the app out in three units (`DesignK.kt`, `ThemeMath.kt`): **design pixels** (the mock-ups are 1658 px wide), **dp** (density-independent, for chrome) and **sp** (dp for text, times the font-scale setting). `Design.k` is dp per design pixel, set in `MainActivity` from the screen's dp width (≈1130 dp → 0.68 on the reference device); a "Display size" setting changes the effective density, and a "Text size" setting changes sp only.

The webOS app runs in a fixed 1920×1080 CSS-pixel viewport (`index.html`), so there is no device density to read. We pin a **reference density of 2 CSS px per dp**, which makes the viewport 960×540 dp — exactly the design width Android's `uiFactor` auto-scales toward. The two user settings then behave as on Android:

- **Display size** (`uiFactor`) scales every dp and sp value. `k` is recomputed from the scaled dp width (`scaledWidthDp / 1658`), so **design-pixel values keep the same CSS size** — the density growth and the `k` shrink cancel, and `dpx(v)` is always `v × 1920 / 1658`. This mirrors `MainActivity` recomputing `Design.k` under the scaled density. The "Adjust screen" inset (`General.fitX`) narrows the layout before `k` is taken, as on Android, so `dpx(v)` becomes `v × (1920 − 2 × inset) / 1658`.
- **Text size** scales sp values only (`General.TEXT_FACTORS`).

At the default display size (85 %, index 1) the effective width is 960 / 0.85 ≈ 1129 dp, giving `k` ≈ 0.68 — the value baked into Android's `DesignK.kt`. The scaling therefore matches Android for both settings, and everything is emitted as CSS variables (`theme.ts`) so a theme or scale change is one write to `:root`.

Everything else (the 1658 px design width, `k`, `dpx`/`spx`, the minimum text size, `uiFactor`) is ported unchanged from Android and covered by `src/ui/scale.test.ts`.
