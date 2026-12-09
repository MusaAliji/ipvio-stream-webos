# T-011 Shared component library and icons

**Status:** in review (PR into `dev`)  
**Issue:** #11  
**Milestone:** M0 Scaffold

## What to build

Port the shared widgets: cards, rows, buttons, chips, dialogs, dropdowns, loading overlay, toast, focus ring, card context menu (long OK / Menu key). Convert `AppIcons`, `FilterIcons`, `PlayerIcons` to SVG components. Virtualised rows and grids for large lists (thousands of items) are part of this task.

## Acceptance criteria

- [ ] A component gallery screen matches the Android `DesignPreview`.
- [ ] A grid of 20,000 items scrolls at 60 fps on the 55UR80 without memory growth.
- [ ] Every icon used on Android exists as SVG.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`Components.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Components.kt)
- [`Dropdown.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Dropdown.kt)
- [`Ui.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/Ui.kt)
- [`LoadingOverlay.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/LoadingOverlay.kt)
- [`AppIcons.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/AppIcons.kt)
- [`FilterIcons.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/FilterIcons.kt)
- [`PlayerIcons.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/PlayerIcons.kt)
- [`DesignPreview.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/DesignPreview.kt)

## Android tests to port

- None.

## Risks

Medium: list virtualisation performance on TV CPUs.

## Blocked by

- #5 (T-005) Design tokens, scaling and fonts
- #6 (T-006) Spatial navigation and remote keys

## Implementation

Plan approved by the maintainer (2026-12-09). No new dependency, no `docs/PARITY.md` entry.

- `src/ui/icons.tsx`: every Android icon as SVG: `AppIcon` (`AIcon`, 47), `FilterIcon` (`FIcon`, 9), `PlayerIcon` (`PIcon`, 19), translated from the Canvas drawing code on the same 24x24 grid with the same strokes, caps and fills, tinted by `currentColor`. `arcPath` turns a Compose `drawArc` into an SVG arc. The sidebar's `MenuIcon` belongs to T-027.
- `src/ui/components.tsx` (`Ui.kt`, `Components.kt`, `Dropdown.kt`): `PillButton` and `SmallPill` (with the confirm pulse), `FocusButton`, `IconLabel`, `Badge`, `RatingBadge`, `QualityBadge`, `SectionHeader`, `FilterPill`, `OptionRow`, `StepButton`, `StepRow`, `Spinner`, `SkeletonBox` (shimmer), `StatusLine` (scrolls itself into view), `Stack` (spacing without flex `gap`). Sizes are dp/sp through new theme units `--dp`, `--sp`, `--dpx`; focus enlargement follows the motion setting (`focusScale`).
- `src/ui/cards.tsx`: `PosterCard`, `LiveCard`, `ArtPlaceholder`, `colorFor` (Java `hashCode` of the title). Each card has a `…View` drawn for a focus state (used by the virtual grid) and a focusable wrapper. The focus ring of cards is the `focus-ring` class (frame in colour 2, dark shadow, as `Ui.kt` since round 14). Cards show what they are given; metadata, watch list, favourites, broken links and quality are wired by the screen tasks.
- `src/ui/overlays.tsx`: `OptionPopup` (below the anchor, focus on the selected entry, Back or a press outside closes), `DropdownPill`, `CardMenu` (the card context menu: an `OptionPopup` with icons, opened by long OK or the Menu key, as `ChannelMenu`), `Dialog` (the shared look of the Android dialogs: scrim, surface panel, title; Back closes; focus stays inside and returns on close), `showToast`/`ToastHost` (2 s / 3.5 s). They render into a layer on `<body>` like Android's separate window, so a transformed or clipped card cannot cut them off.
- `src/ui/loading-overlay.tsx`: `LoadingOverlay` (`PlaylistLoadingOverlay` and `SlowHint`) as a display component: breathing logo, exact or streaming progress line, KB/MB and percent, quote, slow hint, Back twice within 3 s cancels. `LoadFun` and the language picker go to T-019/T-024 (note added there).
- `src/ui/design-preview.tsx`: `DesignPreviewPanel` for the current design; the design page adds the trial values (T-051, note added).
- `src/ui/virtual-grid.tsx` with `src/logic/virtual-window.ts` (tested): `VirtualGrid` for grids and rows of thousands of items. One focusable that moves its index with the arrows and lets focus leave at its edges; only the lines in view plus 2 are in the DOM. A grid scrolls just enough to show the focused row (Compose bring-into-view), a row keeps the focused card centred (Android `CenterFollow`). Arabic flips Left/Right. The pointer focuses the card it moves over.
- `src/logic/card-logic.ts` (tested): `initialsOf` for the artwork placeholder.
- `src/ui/focus.ts`: `onArrow` option (the grid takes the arrows), a focused element scrolls into view (Compose bring-into-view), `useFocusTrap` and `currentFocusKey` for overlays, and only a real pointer move takes focus (Chromium also fires mouse events when content scrolls under a still pointer, which pulled focus back while scrolling).
- `src/i18n/index.ts`: `tr` and `langCode` (Android `Lang.tr`, `Lang.code()`) for the language set by `setLanguage`.
- `src/app/App.tsx`: the exit hint uses the shared toast; the `lang` prop is gone (`tr` knows the language).
- `src/ui/gallery-page.tsx`: dev gallery at `index.html#components`: the design preview panel, every component, every icon, a virtual row of 60 channels and a virtual grid of 20,000 posters.

### Notes for the maintainer

- **Gallery vs. `DesignPreview`.** Android has no component gallery screen; the criterion names `DesignPreview`, the preview panel of the design page. The gallery shows that panel (ported) next to all components. Compare it with the Android design page on the TV.
- **Not ported here:** `Field` (text field) moves to T-024 with the virtual keyboard; `LangPicker` and `LoadFun` to the playlist tasks; `MenuIcon` to T-027 (notes added to those task files). Nothing is dropped.
- **Texts shown as given:** a card's `subtitle` and a `StepRow` value are not translated (Android passes them through `Text`, which would look up years and numbers): callers translate German keys first. `EmptyState` and `screenEnter` (`Visuals.kt`) move to T-030; `LiveCard` leaves its default long OK (toggle favourite) to T-033 (notes added).
- **Focus entering a virtual grid** returns to the last focused card, not the one nearest to where focus came from (Compose focus search); `shortcut:` in the code.
- **Bundle:** JavaScript grows from 102 kB to 160 kB (gzip 36 → 54 kB); about 11 kB of it is the Unicode letter class of `initialsOf`, which Babel expands for Chromium 53 so initials work for Arabic, Cyrillic and other scripts.
- **Chromium 53:** CSS passes `check-css`; `scrollIntoViewIfNeeded` (WebKit) is used because the options form of `scrollIntoView` needs Chrome 61.

## Test results

- PC (2026-12-09): `npm run typecheck`, `npm run lint`, `npm test` (25 files, 278 tests; new: `virtual-window.test.ts` (13), `card-logic.test.ts` (4), `icons.test.ts` (3), theme units in `theme.test.ts`) and `npm run package` pass.
- Headless desktop Chrome on the built legacy bundle from `file://` (DevTools protocol, real key and pointer events), English: 31/31 PASS. 75 icons drawn; first button focused, Right moves, OK shows a toast; dropdown opens with focus on the selected entry, Down + OK picks, popup closes, focus back on the pill; Back closes a popup; long OK and the Menu key open the card menu, an entry runs and closes it, a short OK stays OK; a live card's long OK runs its own action; dialog opens with focus on Cancel, focus stays inside, Back closes it and focus returns; loading overlay: streak, then bar with "4.0 MB 8 %" and the slow hint, "Keep waiting" closes the hint, Back once shows the hint, Back twice cancels; virtual row centres the focused card (10 cells in the DOM); virtual grid: 300 x Down reaches row 300 with 48 cells in the DOM and the JS heap after GC within 0.6 MB of the start; Right stops at the last column. Arabic: layout mirrored, Left moves forward in the row and the grid. No console warnings.
- Review (two-axis, this session): fixed: virtual grid clamps the focused index and scroll when the list shrinks, re-measures its size after each render, scrolls with Android `SmoothSpec` (90 px peek, 280 ms ease), passes the focused card's element to long OK / Menu so the card menu opens below a grid card, and takes `pad` (Android `contentPadding`) so an enlarged card is not clipped; a failed image no longer stays hidden when a reused cell gets a new one; the loading overlay is a focus boundary around the slow hint; DesignPreview card row spacing and the probe label translation; `EmptyState`/`screenEnter` and the live card's favourite toggle handed to T-030/T-033. Not changed (judgement calls): the duplicated pill and card-wrapper shapes and the modal setup are kept apart like the Android composables; `onArrow` takes Norigin's direction string; `focus.ts` changes apply to every screen on purpose (Compose brings every focused element into view). After the fixes: 278 tests; browser check 33/33 (adds the grid card menu below the card and Back returning focus), Arabic navigation unchanged.
- 55UR80 (2026-12-09, webOS 23, Chrome 120): installed with `npm run deploy`, gallery opened at `#components` through `ares-inspect`; the page rendered with all 75 icons drawn (read over the inspector). Maintainer's visual check of the gallery and the 20,000-poster grid: looks good. Frame rate and memory were **not measured** (the measurement script was not run), so the "60 fps without memory growth" criterion is confirmed visually only. Emulator: **not run**.

### Device test steps (55UR80)

1. `npm run deploy`, then `ares-inspect -d lgtv com.ipvio.stream.webos --open` and run `location.hash = '#components'; location.reload()` in the console. Keep the inspector open for steps 7 and 8.
2. Compare the "Current design" panel at the top right with the Android design page (Settings > Design): sidebar, highlighted card that breathes, "New 4K", Play and My list buttons, Highlight dots, sample text.
3. Walk the buttons, badges, filters, dropdown and step row with the remote: white focus pill, slight enlargement, OK pulse; the dropdown opens below the pill with the current entry checked and focused.
4. Cards: OK shows a toast; hold OK (or press the Menu key on a keyboard) on a poster card: the menu opens below it; Back closes it. Hold OK on "Das Erste HD": toast "Removed from favorites".
5. "Dialog": focus on Cancel, arrows stay inside, Back closes. "Loading": logo breathes, streak runs, after 2 s the bar and the slow hint; Back once shows the hint, twice closes. "Toast": the exit hint for 2 s.
6. Icons: all 75 drawn cleanly, none missing or clipped.
7. Virtual grid: hold Down for 20 s, then Up: scrolling stays smooth (aim 60 fps: record it in the inspector's Performance tab and read the frame rate), the focused card stays in view. In the Memory tab, the heap after a forced GC stays flat across repeated scrolls.
8. Magic Remote pointer: hovering cards in the grid and row focuses them, a click opens them; scrolling with the arrows while the pointer rests on the grid does not jump focus back.
9. Set the UI language to Arabic (once Settings exist; for now the device language): the gallery is mirrored and Left moves forward in the row and the grid.
