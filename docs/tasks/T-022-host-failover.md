# T-022 Xtream backup servers (host failover)

**Status:** in review  
**Issue:** #22  
**Milestone:** M2 Sources

## What to build

Port backup server handling: ordered hosts per playlist, failover on errors, login sent to backup servers (privacy note as in README).

## Acceptance criteria

- [x] Ported tests pass.
- [x] Failover visible in Diagnostics: through the store's `report` hook (`console.warn` until T-058) and the dev page `#playlist` (maintainer, 2026-12-12; the Diagnostics screen is T-058).

## Decisions (maintainer, 2026-12-12)

- Streams fail over per stream load, not per request: the engines fetch segments themselves (`docs/PARITY.md`).
- "Visible in Diagnostics" = the report hook plus the server state on the dev page `#playlist`; T-058 shows both.
- The backup-server fields and the reachable line go to the add screen (T-024) and the playlist edit dialog (T-054); export and import of backup servers to the phone transfer (T-063). Notes there.
- After the device run: every error of the TV's own `<video>` counts as "server down" (it reports an unreachable server as MediaError 4, "not supported"); an unsupported file then costs one try per backup server. The missing connect timeout is a follow-up task, T-086 (#111).
- Test seams: `HostFailoverLogic` (ported test), `withFailover` over a fake inner stream, the store over `memoryStore`, `createPlayer` with the fake engine.

## Done

- `src/logic/host-failover-logic.ts` (+ ported `HostFailoverLogicTest`): `normalize`, `baseIndex`, `candidates`, `group`, `pickGroup`.
- `src/data/host-failover.ts` (+ test): groups, the server that answered last (until restart), server state saved in `ipvio` `xt_host_health` (`{base: [ok, since]}`, Android's format), `onHealth`; `withFailover` (Android `HostFailover.Interceptor`) around `providerStream`: a connection error, 5xx, 401, 403 or 404 before the body moves on to the next server; if none works the last refusal is passed on, else the last error; a cancel tries no other server; "Backup server used because the first one did not answer" goes to the report hook.
- `src/data/playlist-store.ts`: `backups`, `setBackups` (`xt_backup_<hash>` = `[main, backup…]` in `ipvio`, Android's key and format), `downServers`, the groups handed over at start, after an add, `setBackups`, `remove` and `clearPending` (Android `syncFailover`, `adding`).
- `src/player/player.ts`: `hosts` dep (`StreamHosts`); a stream opens on the last working server; a connection error or 5xx (Android `serverDown`) moves it to the next server at once without a retry message; once all failed, the normal retry starts again on the first candidate. `player-screen.tsx` passes the failover with the TLS fallback's `playUrl` per server.
- `main.tsx`: the app store uses `withFailover(providerStream)`. Dev page `#playlist`: key 2 saves `localStorage['dev_backups']` as backup servers of `dev_m3u_url`; the servers' state shows above the progress line, reports in the log.
- The privacy note ("Xtream backup servers receive the login of their playlist") is already in `README.md`.

## Review (two-axis, 2026-12-12)

- Fixed: ARCHITECTURE rows for `player.ts` and `main.tsx`; the dev page reads the Xtream address with `XtreamLogic.fromUrl`.
- Not changed: a refusal passed on after all servers failed carries only its head (`shortcut:`; the store and the API read only the status). `main.tsx` passes no report to `withFailover` yet (console, like the store; T-058 note). The failover state is module-wide like Android's `object`; one store per page (the app or a dev page). `serverDown` takes the engines' network codes 2001/2002 or a 5xx; Android treats every non-status data source error as down (check on the device). Small clean-ups (one key helper, `origin`/`servers`/`at` as one value) left as they are.

## Android reference (1.4.8, pinned to `f4a0360`)

- [`HostFailover.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/main/java/com/ipvio/stream/HostFailover.kt)

## Android tests to port

- [`HostFailoverLogicTest.kt`](https://github.com/MusaAliji/IPVIO-Stream/blob/f4a0360/app/src/test/java/com/ipvio/stream/HostFailoverLogicTest.kt)

## Risks

Low.

## Blocked by

- #21 (T-021) Xtream source

## Test results

- PC: typecheck, lint, Vitest (63 files, 607 tests), `npm run package` pass.
- 55UR80 (webOS 25, 2026-12-12), installed with `npm run deploy`, driven by the agent through `ares-inspect`. Main server: a closed port on the PC (the firewall drops the packets, so it never answers); backup: a synthetic Xtream server on the PC.
  - Steps 1–2 pass: key 2 saves the backup; both servers "never used".
  - Step 3 passes: the main server fails after 120 s (the store's idle timeout), get.php comes from the backup, "Backup server used because the first one did not answer" is logged, 50 items loaded; the three category requests go straight to the backup; main "not reachable since …" (first failure time kept), backup "reachable".
  - Step 4 passes: both states survive an app restart (`xt_host_health`). Fixed on the way: the dev page now starts the store on load, so the servers line shows the saved states.
  - Step 5 (temporary build exposing the store, not committed): **passes with mpegts.js** (live `.ts`): the main fails after about 130 s, the player moves to the backup at once without a retry message, one request reaches the backup, the stream plays. **Failed with the TV's own `<video>`** (`.mp4`): the TV reports the unreachable server as MediaError 4 (source not supported), not as a network error, so `serverDown` was false and the player retried the main server with "Connection lost – retrying (1/3)" after 81 s, never the backup. Fixed by the maintainer's decision (every native error counts, player test added); run again: **passes**, the TV's player gives up on the main server after 82 s, the player moves to the backup without a retry message, one request reaches the backup, the movie plays.
  - Found: a main server that drops packets costs 120 s per request before the backup is tried (Android: 20 s connect timeout for the playlist, `Net.withTimeouts(20, 120)`). The HTTP layer has one idle timeout, no connect timeout . Follow-up task T-086 (#111), maintainer decision.
  - Also seen, as on Android: a 404 from the backup on a `player_api.php` action marks the backup "not reachable" and sends the request back to the main server.
- Emulator: **not run**.

## Device test steps (55UR80)

1. `npm run deploy`, open `index.html#playlist`. Through `ares-inspect` set `localStorage['dev_m3u_url']` to an Xtream get.php address whose host does not answer (for example `http://10.255.255.1:8080/get.php?username=u&password=p`) and `localStorage['dev_backups']` to the provider's real address (never in the repository or a log).
2. Key 2: the log shows "Backup servers: saved: http://…"; the servers line shows both addresses as "never used".
3. Key 0, then Blue: the log shows "Backup server used because the first one did not answer" and "Download and parse: N items …"; the servers line shows the first address "not reachable since …" and the backup "reachable".
4. Reload the page (`location.reload()`): the servers line keeps both states (`xt_host_health`).
5. In the app, play a channel of that list (once T-025 loads it at start): it plays from the backup server without a retry message.

