# T-016 JS service scaffold and Luna bridge

**Status:** in review (branch `feat/T-016-js-service`)  
**Issue:** #16  
**Milestone:** M2 Sources

## What to build

Add the webOS JS service `com.ipvio.stream.webos.service` (Node, packaged in the same `.ipk`): `services.json`, `package.json`, a `ping` and a `version` method, and an app-side client over the Luna bus. Record the Node version on webOS 23 and webOS 4, and keep service code within that language level.

## Acceptance criteria

- [x] App calls `ping` and shows the service Node version in a debug screen on the 55UR80.
- [x] Service starts on demand and survives app suspend for the time we need (measured, documented). Measured: it does not outlive its calls; it exits 5 s after the last one, visible or hidden, and restarts in about 1 s. Enough for one fallback request per call; longer work (T-063) needs an activity. Accepted by the maintainer (2026-12-10).
- [x] Node versions recorded in `docs/ARCHITECTURE.md`. Measured only on webOS 25 (the 55UR80 was updated); webOS 4 (v0.12.2) and webOS 23 (v12.22.2) are LG's documented values; the ES5 service has not run on Node 0.12 yet. Accepted by the maintainer (2026-12-10); verified in T-082.

## Decisions (maintainer, 2026-12-10)

- Plan approved as proposed: service in plain ES5 (LG lists Node v0.12.2 for webOS 4.x), `lunaCall` over `PalmServiceBridge` instead of LG's webOSTV.js (no new dependency), dev page `#service`, `ares-package dist service`, ESLint parses `service/**/*.js` as ES5.
- Test seams: `lunaCall`/`serviceCall` with a fake `PalmServiceBridge`; a check that `services.json`, `service/package.json` and `service.js` agree. The service itself only on the TV (`webos-service` exists only there).
- The agent may install on the 55UR80 and drive the `#service` page through `ares-inspect`.
- After review (2026-12-10): the lifetime criterion is met as "lives per call" (exits 5 s after the last call, restarts in about 1 s); long-lived work holds an activity (T-063). The Node criterion is met with LG's values for webOS 4 and 23, checked on the webOS 4 emulator in T-082. `service/package.json` keeps `version` (third copy of the app version, guarded by `service.test.ts`). The 55UR80 is recorded as webOS 25 in CLAUDE.md and the PR template.

## Done

- `service/`: `services.json` (service `com.ipvio.stream.webos.service`, commands `ping` and `version`), `package.json` (version equal to the app), `service.js` (`ping` answers pid and uptime, `version` answers `process.version` and the service version).
- `src/platform/luna.ts`: `lunaCall(uri, params)` (one call, rejects off the TV and on `returnValue: false` with `errorText`; keeps the bridge referenced until the answer) and `serviceCall(method, params)`; tests in `luna.test.ts`.
- `src/ui/service-page.tsx` at `index.html#service`: Node version, ping log with pid, uptime, call time and idle seconds; pings on load, OK, hide and show; Green runs the idle probe (pings after 3, 4, 5, 6, 8, 10, 15, 30, 60 s idle).
- `scripts/package.mjs` packages `dist` and `service`; `eslint.config.js` keeps the TypeScript configs off `service/` and parses it as ES5 with Node globals; `scripts/service.test.ts`.
- Docs: `docs/ARCHITECTURE.md` (Node table, lifetime, layout rows), ADR 0003 pointer, CHANGELOG.

## Review (two-axis, 2026-12-10)

- Fixed: stale "version recorded by T-016" pointers (ARCHITECTURE section 3, ADR 0003); `shortcut:` comment for the missing `lunaCall` timeout; Node 0.12 built-ins in the notes; the command check accepts either quote; `logLine` name; unused fake `cancel`.
- Not changed: `version` in `service/package.json` is a third copy of the app version (guarded by `service.test.ts`); the service id literal repeats (frozen id); the dev page's idle probe runs twice if Green is pressed twice and its timers outlive the page (dev only); `globalThis` relies on the core-js polyfill on Chromium 53, as `secrets.ts` does; commands are not `public` (only the app calls them).
- CLAUDE.md section 1 and `.github/pull_request_template.md` now say the 55UR80 runs webOS 25 (maintainer, 2026-12-10).

## Notes for later tasks

- The service exits 5 s after its last answered call. Fallback requests (T-017 onwards) must not rely on state kept in the service; T-063 (phone remote server) must hold an ActivityManager activity or a subscription and measure how long webOS lets it run while the app is suspended.
- Service code stays ES5 for Node v0.12.2 (webOS 4) unless the minimum moves (ADR 0007). Lint checks syntax only, not built-ins: Node 0.12 has `Promise` but no `fetch`, `Object.assign` (use a loop), `Buffer.from` (use `new Buffer`) or `Array.prototype.includes`; use `http`/`https`.
- The 55UR80 now runs webOS 25 (Node v16.20.2), not webOS 23 as CLAUDE.md says; webOS 23's Node v12 is not covered by a device.

## Android reference (1.4.8, pinned to `f4a0360`)

- None (webOS-only work).

## Android tests to port

- None.

## Risks

Medium: service lifetime and Node version on old TVs.

## Blocked by

- #1 (T-001) Project scaffold: Vite, TypeScript, Preact, packaging

## Test results

- PC: typecheck, lint (ESLint rejects `const` and `?.` in `service/`, checked by hand), Vitest (38 files, 383 tests), `npm run package` pass; ares-package warns about the device's Node version (expected).
- 55UR80 (2026-12-10), installed with `npm run deploy`, driven by the agent through `ares-inspect` (page read and keys sent through the DevTools protocol): `#service` shows "Node v16.20.2, service 0.0.1"; `getSystemInfo`: `sdkVersion` 10.3.2 (webOS 25), firmware 33.31.90. First ping 1575 ms (cold start after install). Idle probe: same pid after 4 s idle (7 ms), new pid after 5, 6, 8, 10, 15, 30, 60 s (cold start 929–999 ms each). Home launcher opened: ping on hide answered (1599 ms, new process); a direct Luna call 60 s later from the hidden page answered (870 ms, new process); back in the app the "shown" ping answered (1022 ms), OK 3 s later reached the same process (8 ms).
- Not run: webOS 4 emulator (Node v0.12.2 is from LG's docs; VirtualBox not installed), a real remote press (keys were synthetic). A synthetic OK sent while the app was hidden did not log a ping (key events seem not to reach a hidden app; the direct call above shows the bus itself works).

## Device test steps (55UR80)

1. `npm run deploy`, then open `index.html#service` (from `ares-inspect`: `location.hash='#service'; location.reload()`).
2. The second line shows "Node v16.20.2, service 0.0.1"; the log shows "load: pid …, first call".
3. Press OK twice within 4 s: the second line says "same process", a few ms.
4. Press Green and wait about 2.5 minutes: from "probe 5 s" on each line says "NEW process".
5. Press Home, wait a minute, open the app again: a "hidden" and a "shown" line, both answered.
