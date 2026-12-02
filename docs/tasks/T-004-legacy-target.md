# T-004 Legacy build target for webOS 4 (Chromium 53)

**Status:** in review  
**Issue:** #4  
**Milestone:** M0 Scaffold

## What to build

Configure `@vitejs/plugin-legacy` (or equivalent) so the bundle runs on Chromium 53: ES5 output, core-js polyfills, no unsupported CSS (check `gap` in flexbox, `aspect-ratio`, `inset`). Add a smoke check in the webOS 4 and webOS 6 emulators.

## Acceptance criteria

- [ ] The hello screen renders in the webOS 4 emulator and the webOS 6 emulator. **Open:** no emulator image is installed on the development PC; steps in `docs/CHROMIUM-53.md`.
- [x] A CSS lint rule or checklist blocks properties Chromium 53 lacks (`scripts/check-css.mjs` in `npm run lint`, plus `docs/CHROMIUM-53.md` for what a CSS check cannot see).
- [ ] Bundle size impact recorded in the PR. Recorded below; goes into the PR body when the PR is opened.

## Android reference (1.4.8, pinned to `f4a0360`)

- None (webOS-only work).

## Android tests to port

- None.

## Risks

Medium: if webOS 4 costs too much we raise the minimum to webOS 6 (decided in planning, Q11).

## Blocked by

- #1 (T-001) Project scaffold: Vite, TypeScript, Preact, packaging

## Test results

What changed:

- "ES5 output" is read as "syntax Chromium 53 runs": Babel lowers only what Chrome 53 lacks (`async`/`await`, `??`, `?.`, object spread, class fields …) and keeps the ES2015 it supports (arrow functions, classes, `let`/`const`), which is smaller and faster than full ES5. Full ES5 would need a target older than webOS 4. ADR 0007 is worded to match.
- `@vitejs/plugin-legacy` 8.2.4 (dev dependency, exact pin) with `targets: ['chrome >= 53']` and `renderModernChunks: false`: Babel `preset-env` lowers the syntax, core-js polyfills the ES built-ins in use, SystemJS loads the entry. No terser needed (Vite ≥ 8.1.4 minifies legacy chunks itself). `build.cssTarget: 'chrome53'`.
- The single IIFE output is gone; plugin-legacy needs its own (SystemJS) output format. `scripts/classic-script.ts` became `scripts/file-url-html.ts`: it drops `crossorigin` from script and link tags (plugin-legacy adds it, and a `file://` page refuses CORS-mode loads) and still fails the build if a module script appears.
- `scripts/css-compat.ts` (blocklist of properties, values, selectors, at-rules and nesting Chromium 53 lacks; versions checked against caniuse-lite) and `scripts/check-css.mjs`, appended to `npm run lint`. No new dependency for the check.
- `docs/CHROMIUM-53.md`: what the build handles, what lint blocks, what to check by hand (inline styles, DOM APIs, which core-js does not polyfill), emulator smoke steps.

Checks run on the development PC (Windows 11, Node 24.11):

- `npm run lint` (ESLint, Prettier, CSS check), `npm run typecheck`, `npm test` (3 files, 75 tests), `npm run package`: pass. A planted `gap: 4px; inset: 0;` in `global.css` makes `npm run lint` fail with both lines named.
- Syntax: both built chunks parse as ES2016 (acorn, `ecmaVersion: 2016`). The bundle on `dev` does not: it stops at `??` (from Preact), which Chromium 53 cannot parse, so before this change the app could not start on webOS 4.
- `file://` loading: `dist/index.html` opened from disk in headless Edge (modern Chromium) renders the hello screen. With the `crossorigin` attributes plugin-legacy writes, it stays blank, which is why `file-url-html.ts` removes them.
- Open risk until the emulator run: SystemJS loads the entry chunk with a script element and adds `crossOrigin` to it unless the URL starts with `location.origin + '/'`. Chromium reports `file://` as the origin of a file page, so no `crossOrigin` is added (confirmed in modern Chromium). If webOS 4 reported `null`, the screen would stay blank; the emulator smoke test confirms this.
- **Not run:** webOS 4 and webOS 6 emulators (no emulator VM installed). Not run either: a real Chromium 53 (snapshot 53.0.2785.0) on the PC. The session's permission check blocked starting the downloaded binary.

Bundle size (`vite build`):

| | Before (`dev`) | After |
|---|---|---|
| JavaScript | `index-*.js` 11.71 kB (gzip 5.06 kB) | `index-legacy-*.js` 12.60 kB (gzip 5.45 kB) + `polyfills-legacy-*.js` 49.77 kB (gzip 18.63 kB) |
| Total JS | 11.71 kB (gzip 5.06 kB) | 62.37 kB (gzip 24.08 kB) |
| `.ipk` | 91,398 bytes | 110,288 bytes (+18.9 kB) |

The polyfills chunk is mostly a fixed cost (SystemJS and the core-js baseline for Chrome 53); it grows only when code uses more ES built-ins. It loads from the TV's disk, so no network cost. Not a reason to raise the minimum to webOS 6.

**Device test on the 55UR80** (not run in this session):

1. `npm run deploy` (or install the `.ipk` artifact of the PR's "Build" run with `ares-install -d lgtv …` and `ares-launch -d lgtv com.ipvio.stream.webos`).
2. The hello screen appears as before: logo, "IPVIO Stream", version 0.0.1, dark background, centred.
3. Optional: `ares-inspect -d lgtv --app com.ipvio.stream.webos --open`; the console shows no errors.

**Emulator smoke test** (webOS 4 and webOS 6): steps in `docs/CHROMIUM-53.md`, section "Emulator smoke check". Expected: the same hello screen in both.
