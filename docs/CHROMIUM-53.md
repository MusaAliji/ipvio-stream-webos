# Chromium 53 checklist (webOS 4)

The oldest TV we support runs webOS 4.0 with Chromium 53 ([ADR 0007](adr/0007-minimum-webos-4.md)). This page lists what the build handles for you, what `npm run lint` blocks, and what you have to check yourself. "Chrome N" below is the first Chrome version with support (caniuse).

## What the build handles

- **JavaScript syntax.** `@vitejs/plugin-legacy` runs Babel `preset-env` with the target `chrome >= 53` over the bundle. Write modern TypeScript (optional chaining, `??`, `async`/`await`, object spread); it is lowered. Only legacy chunks are built (`renderModernChunks: false`): a `file://` page cannot load module scripts.
- **Built-in JavaScript APIs.** core-js polyfills the ES built-ins the bundle uses (`Object.entries`, `Array.prototype.flat`, `Promise.prototype.finally`, `String.prototype.padStart`, …), found by usage. They go into `polyfills-legacy-*.js`, which also holds the SystemJS loader. One of them is undone: core-js replaces `Array.prototype.push` on every Chrome, because V8 fails its check for an array length past 2^32, and its version reads the length descriptor on every call (seconds per 100,000 playlist entries on the 55UR80). `index.html` saves the native `push` before the polyfills load and `src/platform/native-push.ts`, imported first by `main.tsx`, puts it back (maintainer, 2026-12-12).
- **`file://` loading.** `scripts/file-url-html.ts` drops `crossorigin` from the script and link tags in `index.html` (a `null` origin refuses CORS-mode requests) and fails the build if a module script is left.
- **CSS minifier.** `build.cssTarget: 'chrome53'` lets lightningcss add `-webkit-` prefixes and rewrite some newer colour syntax. Do not rely on it. The CSS check below blocks the source anyway, so the stylesheets stay readable as what the TV gets.

## What `npm run lint` blocks

`scripts/check-css.mjs` scans every `src/**/*.css` file with the rules in [`scripts/css-compat.ts`](../scripts/css-compat.ts) and fails with file, line and a replacement hint. Main groups (the full list, with the Chrome version in every message, is in `css-compat.ts`):

| Blocked | Use instead |
|---|---|
| `gap`, `row-gap`, `column-gap` (also in flexbox) | margins on the children |
| `display: grid`, `grid-*`, `place-*` | flexbox, `align-*` / `justify-*` |
| `aspect-ratio` | explicit width and height |
| `inset`, `inset-*` | `top` / `right` / `bottom` / `left` |
| logical properties (`margin-inline`, `padding-block`, `inline-size`, …) | physical properties |
| `translate`, `rotate`, `scale` properties | `transform` |
| `position: sticky`, `display: contents`, `display: flow-root` | – |
| `clamp()`, `min()`, `max()`, `env()` | fixed values |
| `#rgba` / `#rrggbbaa`, space-separated `rgb()` / `hsl()`, `oklch()`, `color-mix()` … | `rgba(r, g, b, a)` |
| `dvh` / `svh` / container units | `vh` / `vw` / `px` |
| unprefixed `user-select`, `appearance`, `clip-path`, `mask` | the `-webkit-` form |
| `backdrop-filter`, `overscroll-behavior`, scroll snapping, `scroll-behavior`, `font-display`, `caret-color`, `accent-color`, `content-visibility` | – |
| `:focus-visible`, `:focus-within`, `:is()`, `:where()`, `:has()`, `:not(a, b)`, `::marker`, `::placeholder` | `:focus`, written-out selectors, `::-webkit-input-placeholder` |
| `@layer`, `@container`, `@property`, media range syntax `(width >= …)`, `@supports selector()` | `min-width` / `max-width` |
| nested style rules | full selectors |

A new rule is a test in `scripts/css-compat.test.ts` first.

## What you check yourself

The CSS check sees only `.css` files, and core-js covers only ES built-ins. Review these by hand:

- **Inline styles** in TSX (`style={{ … }}`) follow the same CSS rules as the table above.
- **DOM and Web APIs are not polyfilled.** Missing or incomplete in Chromium 53, with the usual way around:
  - `ResizeObserver` (Chrome 64), `AbortController` (66): avoid, or guard and fall back.
  - `Element.append` / `prepend` / `before` / `after` / `replaceWith` (Chrome 54): `appendChild`, `insertBefore`. Preact does not need them.
  - `Element.toggleAttribute` (69), `queueMicrotask` (71), `structuredClone` (98), `crypto.randomUUID` (92).
  - `scrollIntoView({ behavior, block })` options (61), `scrollTo({ … })` options (61): use the boolean form or set `scrollTop`.
  - Pointer events (55): use mouse events; the TV remote sends key events anyway.
  - `fetch` (42) and `Promise` exist; `fetch` has no `AbortSignal` (see above), so time out with `setTimeout`.
  - `Intl.RelativeTimeFormat` (71), `Intl.PluralRules` (63), `Intl.DateTimeFormat#formatToParts` (57): check before use.
  - `crypto.subtle` exists only in a secure context; the app falls back as Android does ([CLAUDE.md](../CLAUDE.md) section 9).
- **Media.** Codec, HLS and DASH support on webOS 4 is decided by the playback spike (T-012), not by this list.

## Emulator smoke check

Before a release, and for any change to the build: install the `.ipk` in the webOS 4 and webOS 6 emulators (webOS TV SDK, VirtualBox) and confirm the hello screen (later: the start screen) renders:

```sh
npm run package
ares-install -d emulator out/com.ipvio.stream.webos_<version>_all.ipk
ares-launch -d emulator com.ipvio.stream.webos
ares-inspect -d emulator --app com.ipvio.stream.webos --open   # Web Inspector, if the screen stays blank
```

The `emulator` device (`developer@127.0.0.1:6622`) is the SDK default; start the webOS 4 or webOS 6 emulator image before installing. T-082 runs the full emulator pass.
