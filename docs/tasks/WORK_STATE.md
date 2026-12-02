# Work state

- **Current task:** T-004 Legacy build target for webOS 4 (#4), branch `feat/T-004-legacy-target` from `dev`. PR #90 into `dev` (refs #4, not closes: emulator check open).
- **Done:** `@vitejs/plugin-legacy` 8.2.4 (legacy chunks only, `chrome >= 53`, core-js by usage, SystemJS); `build.cssTarget: 'chrome53'`; `scripts/classic-script.ts` → `scripts/file-url-html.ts` (drops `crossorigin`, fails on module scripts); Chromium 53 CSS check `scripts/css-compat.ts` + `scripts/check-css.mjs` in `npm run lint`; `docs/CHROMIUM-53.md` checklist with emulator smoke steps; ARCHITECTURE, CHANGELOG, task file with test results and bundle sizes. Review fixes: `css-compat.ts` refactor (shared `skipPast`, one at-rule branch, block kind `opaque`), Chrome version column dropped from the `CHROMIUM-53.md` table, ADR 0007 reworded (ES2015 syntax Chromium 53 runs, not full ES5).
- **Changed files:** `package.json`, `package-lock.json`, `vite.config.ts`, `scripts/file-url-html.ts` (+ test, renamed from `classic-script`), `scripts/css-compat.ts` (+ test), `scripts/check-css.mjs`, `docs/CHROMIUM-53.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`, `docs/tasks/T-004-legacy-target.md`, `docs/tasks/WORK_STATE.md`, `docs/adr/0007-minimum-webos-4.md`. Unrelated to T-004, same branch: `.sandcastle/` agent orchestrator, `npm run sandcastle` scripts, dev dependencies `@ai-hero/sandcastle` 0.18.0, `tsx` 4.23.15, `zod` 4.6.7 (exact pins), `.sandcastle/.env.example` (commit `9f27400` and later).
- **Test results:** on the PC: lint (ESLint, Prettier, CSS check), typecheck, Vitest (3 files, 75 tests), package pass. Built chunks parse as ES2016 (the `dev` bundle does not: `??`). `dist/index.html` from `file://` renders in headless Edge. JS 11.7 kB → 62.4 kB (gzip 5.1 → 24.1 kB), `.ipk` +18.9 kB.
- **Open problems:**
  - Emulator smoke test (webOS 4 and 6) not run: no emulator VM installed on the PC. Steps in `docs/CHROMIUM-53.md`.
  - Real Chromium 53 run not done: the session's permission check blocked starting the downloaded snapshot binary.
  - Device test on the 55UR80 not run.
  - Sandcastle was not run. `{{TARGET_BRANCH}}` in `review.md` and `merge.md` is a Sandcastle built-in: the branch the host is on, so start `npm run sandcastle` from `dev`.
  - CI on PR #90 still pending when this was written.
  - From T-001: TypeScript stays on 6.0 for typescript-eslint; Prettier ignores Markdown.
- **Next step:** maintainer reviews PR #90: accepts the ES5 reading, approves the dev dependencies (plugin-legacy, Sandcastle, tsx, zod) and the lint change (CLAUDE.md section 6), runs the emulator and 55UR80 tests, then merges. Close #4 after the emulator check passes.
