# Changelog

## Unreleased

- Legacy build target (T-004): the bundle now runs on Chromium 53 (webOS 4). `@vitejs/plugin-legacy` 8.2.4 builds legacy chunks only (Babel for `chrome >= 53`, core-js polyfills by usage, SystemJS); `index.html` keeps loading from `file://` (`scripts/file-url-html.ts`, which replaces `classic-script.ts`). `npm run lint` now also blocks CSS that Chromium 53 lacks (`scripts/check-css.mjs`); checklist in `docs/CHROMIUM-53.md`. JavaScript grows from 11.7 kB to 62.4 kB (gzip 5.1 → 24.1 kB), the `.ipk` by 18.9 kB.
- CI build (T-003): `.github/workflows/build.yml` runs lint, Vitest and the `.ipk` build on pull requests and pushes to `dev` and `main`, and uploads the `.ipk` as a workflow artifact. Actions pinned to commit SHAs. CI uses Node 24 (npm 11), and `engines` now requires Node `>=24`. `.gitattributes` keeps text files LF on every platform, so `npm run lint` also passes on Windows clones with `core.autocrlf=true`. `@emnapi/core` and `@emnapi/runtime` 2.0.0-beta.2 added as dev dependencies so the lockfile written on Windows stays valid for `npm ci` on Linux.
- Repo conventions (T-002): `docs/ARCHITECTURE.md` (layers, import rules, layout, build, ADR index), pull request template with checks and 55UR80 device test steps, bug and enhancement issue forms that apply `needs-triage`.
- Project scaffold (T-001): Vite 8 + TypeScript + Preact app with a "hello" screen, `appinfo.json` (`com.ipvio.stream.webos` 0.0.1, 1920x1080, `disableBackHistoryAPI`), icons and splash from the Android launcher icon, ESLint + Prettier, Vitest, and `npm run package` / `npm run deploy` with `ares-package` / `ares-install`.
- Planning: port plan, parity list, project rules, glossary, ADRs 0001–0008 and 85 task files (T-000).
- Agent skills setup: GitHub issue tracker, default triage labels, single-context domain docs (`docs/agents/`).
