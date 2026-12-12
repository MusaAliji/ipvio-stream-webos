# Parity with Android IPVIO Stream 1.4.8

Reference: Android IPVIO Stream 1.4.8, commit `f4a0360`. Everything not listed here is ported as on Android. An entry here needs the maintainer's approval (CLAUDE.md section 6).

Status values: **removed** (not on webOS), **replaced** (same need, different mechanism), **partial** (works in some cases), **pending** (decided by a spike).

| Feature | Android files | Status | Reason | Task |
|---|---|---|---|---|
| VPN (WireGuard) | `AppVpn.kt`, `VpnSettings.kt`, `VpnLogic.kt` | removed | A web app has no tunnel or VpnService API. | – |
| Custom DNS server (plain / DoH) | `AppDns.kt`, `DnsLogic.kt` | removed | The browser uses the system resolver; it cannot be replaced. | – |
| Autostart at boot | `BootReceiver` (manifest) | removed | Not available to webOS apps. | – |
| Clipboard paste | `AddPlaylistScreen.kt`, `SettingsHub.kt` | replaced | No clipboard on the TV; use the phone remote quick setup and key paste. | T-064 |
| Donate screen | `Donate.kt` | removed | Maintainer decision (not a platform limit). | – |
| In-app updater (APK download and install) | `AppUpdate.kt`, `UpdateVerify.kt`, `UpdatePrompt.kt` | replaced | webOS apps update through Homebrew Channel or the store. A "new version available" card points there. | T-049 |
| Reminders | `Live.kt`, `ReminderReceiver` | replaced | In-app reminder card plus a webOS toast. Nothing fires while the app is closed (no AlarmManager). | T-040 |
| Background playlist refresh | `Updater.kt` (WorkManager) | replaced | Refresh on app start and while the app is open. | T-025 |
| Voice search | `VoiceSearch.kt` | replaced | The system keyboard's microphone instead of SpeechRecognizer. | T-036 |
| TLS fallback during playback | `LiveTimeshift.kt` (`TapAwareDataSource`), `PlayerNet.kt`, `PlayerScreen.kt` | partial | The engines load through the browser, which does not name a certificate mismatch: a stream of a host the user agreed to opens over http, but a mismatch during playback asks nothing, shows the general error text instead of the certificate text, and absolute https segment addresses stay https. App requests (playlist, logins) work as on Android. | T-018 |
| TLS consent dialog focus | `TlsConsentDialog.kt` | replaced | Android focuses no button on open; the webOS focus system always focuses one, so Cancel gets it and a stray OK never drops encryption. | T-018 |
| Frame-rate matching | `PlayerScreen.kt` | replaced | Left to the TV's own picture settings. | – |
| FFmpeg software audio decoder | `SoftAudio.kt` | replaced | The TV decodes AC3 / E-AC3 / DTS in hardware (verified in T-012). | T-012 |
| Audio delay | `PlayerSync.kt` | partial | Works for streams played through MSE (hls.js, mpegts.js) via the audio buffer `timestampOffset`; natively played streams show a hint to the TV's AV sync setting. | T-045 |
| Stream info on the detail page | `MediaProbe.kt`, `MediaProbeLogic.kt` | partial | No Media3 `MetadataRetriever`; rebuilt from HLS playlists and MP4 / MKV / TS headers. Other formats show provider data only. | T-072 |
| Playlist secrets at rest | `Secrets.kt` | partial | WebCrypto key in IndexedDB; plaintext fallback where `crypto.subtle` is missing (same as Android without a keystore). Keystore-encrypted values never move between devices; v2 backups do. | T-009 |
| M3U from a local file | `ImportFiles.kt` | replaced | The file is sent from the phone remote. | T-064 |
| Live rewind buffer | `LiveTap.kt`, `TapLogic.kt`, `LiveTimeshift.kt` | pending | Needs the JS service to write chunks to storage. | T-075, T-078 |
| Recording to internal storage / USB | `Recorder.kt` | pending | Needs the JS service to write files; USB access unverified. | T-076, T-079 |
| Dual view / multi view | `DualView.kt`, `MultiView.kt` | pending | TVs usually have one hardware video decoder. | T-077, T-080 |
| Playlist size limit | `LoadLogic.kt` (`FACTOR`) | partial | A parsed list needs more memory in the browser (1.67 to 2.26 bytes of JS heap per list byte on the 55UR80, Android 0.65 with its compact episode list), so the budget uses 2.3: on the 55UR80 about 63 MB of list (some 300,000 entries) load at once; bigger lists stop with "choose fewer languages" sooner than on Android. Maintainer decision 2026-12-12. | T-020 |
| Process restart | `RestartActivity` | replaced | `location.reload()`. | T-010 |
| Playback errors of natively played and DASH streams | `PlayerScreen.kt`, `PlayerLogic.kt` | partial | `<video>` and dash.js report no HTTP status. A 401 / 403 / 404 / 410 is retried like a network error (3 times for VOD and catch-up, 50 for live) instead of failing at once, the final message is the generic one, and dead-link counting (T-046) cannot tell "not found" from other errors. hls.js and mpegts.js report the status and behave as on Android. Maintainer decision 2026-12-09; T-017 may add a status probe through the JS service. | T-013 |
| Loader retry pauses | `PlayerNet.kt` | partial | 6 attempts and no retry on a final 4xx, as on Android, but hls.js pauses 1, 2, 4, 5, 5, 5 s and dash.js 1 s each instead of Media3's 0 … 5 s. mpegts.js has no loader retries; the player-level retry (3 / 50 times) covers it. Android's 15 s read timeout has no counterpart: hls.js waits at most 10 s for the first byte, the other engines use the browser's own timeouts. The "no retry on a certificate mismatch" rule cannot apply, because the engines load through the browser, which does not name the error (app requests see it through the JS service, T-018). | T-013 |
| Live stream after returning to the app (Home key, app switch) | `PlayerScreen.kt` (`ON_RESUME`) | replaced | Android jumps to the live edge (`seekToDefaultPosition`) and plays on. The engine interface has no "seek to the live edge", so the live stream reloads, which takes as long as a fresh start. A VOD plays on at its position as on Android. Maintainer decision 2026-12-09. | T-014 |
| Resuming an interrupted playlist download | `PlaylistStore.kt` (`downloadList`), `LoadLogic.kt` (`resumeHeaders`, `resumeAction`, `PartInfo`) | removed | Android downloads into `pl_*.part` and continues with `Range`/`If-Range` after a lost connection or a restart. webOS parses the list while it downloads and keeps no raw file, so a retry or a new attempt starts from zero (the remembered load job and its attempt count stay as on Android). Maintainer decision 2026-12-12. | T-019 |
| Stored whole list for another language selection | `PlaylistStore.kt` (`pl_*.m3u.gz`) | partial | Kept gzipped as on Android where the TV has `CompressionStream` (Chromium 80+, the 55UR80). Older TVs (webOS 4 to 6, Chromium 53 to 79) keep no copy, so changing the shown languages downloads the list again. Maintainer decision 2026-12-12. | T-019 |
| Font choices "Kompakt" and "Leicht" (shown untranslated, as on Android) | `General.kt` (`FONTS`) | partial | Android uses the device families `sans-serif-condensed` and `sans-serif-light`. webOS has no such families; the app asks for Roboto Condensed / Roboto Light and falls back to the TV's sans-serif, so these two choices can look like "System". The bundled defaults (Outfit, Inter) are identical to Android. | T-005 |

Settings entries for removed features (VPN, DNS, Donate) are hidden. Their preference keys are still accepted in backups and ignored, so Android backups restore without errors.
