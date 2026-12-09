# Third-party notices

IPVIO Stream for webOS bundles the third-party components listed below. The
full licence texts are in [`licenses/`](licenses/). This file and those licences
ship inside the `.ipk` (`scripts/package.mjs` copies them into `dist/`).

The application's own source is GPL-3.0-only (see [`LICENSE`](LICENSE)). Build-
and test-time dependencies declared in `package.json` are not redistributed in
the app and are not listed here.

## Fonts

Both bundled fonts are the same files IPVIO Stream for Android ships, under the
**SIL Open Font License, Version 1.1**.

| Font | Files | Copyright | Licence |
|---|---|---|---|
| Outfit | `src/ui/fonts/outfit_regular.ttf`, `outfit_bold.ttf` | 2021 The Outfit Project Authors (https://github.com/Outfitio/Outfit-Fonts) | [`licenses/OFL_Outfit.txt`](licenses/OFL_Outfit.txt) |
| Inter | `src/ui/fonts/inter_regular.otf`, `inter_medium.otf`, `inter_semibold.otf`, `inter_bold.otf`, `inter_extrabold.otf` | 2016–2023 The Inter Project Authors (https://github.com/rsms/inter) | [`licenses/OFL_Inter.txt`](licenses/OFL_Inter.txt) |

The remaining font choices ("System", "Kompakt", "Serif", "Leicht",
"Monospace") use the TV's own system fonts and bundle nothing.

## JavaScript libraries

Bundled into the app's JavaScript, under the **MIT License**.

| Library | Version | Copyright | Licence |
|---|---|---|---|
| `@noriginmedia/norigin-spatial-navigation-core` | 4.2.1 | 2022 NoriginMedia (https://github.com/NoriginMedia/Norigin-Spatial-Navigation) | [`licenses/MIT_norigin-spatial-navigation.txt`](licenses/MIT_norigin-spatial-navigation.txt) |
| `lodash-es` (dependency of the above) | 4.18.1 | OpenJS Foundation and other contributors (https://lodash.com) | [`licenses/MIT_lodash-es.txt`](licenses/MIT_lodash-es.txt) |

## Playback engines (T-012 probe)

Bundled for the dev playback probe at `index.html#playback` (T-012); T-013
decides which engines stay. Each loads only when the probe uses it. Declared
as devDependencies, but they ship in the `.ipk`.

| Library | Version | Copyright | Licence |
|---|---|---|---|
| `hls.js` | 1.7.5 | 2017 Dailymotion; 2013–2015 Brightcove (https://github.com/video-dev/hls.js) | Apache-2.0, [`licenses/Apache-2.0_hls.js.txt`](licenses/Apache-2.0_hls.js.txt) |
| `mpegts.js` | 1.8.2 | 2016 Bilibili (https://github.com/xqq/mpegts.js) | Apache-2.0, [`licenses/Apache-2.0.txt`](licenses/Apache-2.0.txt) |
| `dashjs` (dash.js), its prebuilt `dist/legacy/umd/dash.all.min.js` shipped unchanged | 5.3.0 | 2015 Dash Industry Forum (https://github.com/Dash-Industry-Forum/dash.js) | BSD-3-Clause, [`licenses/BSD-3-Clause_dashjs.txt`](licenses/BSD-3-Clause_dashjs.txt) |

Modules bundled inside these builds:

| Module | In | Licence |
|---|---|---|
| `es6-promise`, `events` | mpegts.js | MIT, [`licenses/MIT_es6-promise.txt`](licenses/MIT_es6-promise.txt), [`licenses/MIT_events.txt`](licenses/MIT_events.txt) |
| `imsc` | dash.js | BSD-2-Clause, [`licenses/BSD-2-Clause_imsc.txt`](licenses/BSD-2-Clause_imsc.txt) |
| `sax` (via `imsc`) | dash.js | ISC, [`licenses/ISC_sax.txt`](licenses/ISC_sax.txt) |
| `localforage`, `@svta/cml-*` (608, cmcd, cmsd, cta, dash, id3, request, structured-field-values, utils, xml) | dash.js | Apache-2.0, [`licenses/Apache-2.0.txt`](licenses/Apache-2.0.txt) |
| `lie`, `immediate` (via `localforage`) | dash.js | MIT, [`licenses/MIT_lie.txt`](licenses/MIT_lie.txt), [`licenses/MIT_immediate.txt`](licenses/MIT_immediate.txt) |
| `html-entities`, `fast-deep-equal`, `path-browserify`, `codem-isoboxer` | dash.js | MIT, `licenses/MIT_<module>.txt` |
| `buffer`, `ieee754`, `base64-js`, `regenerator-runtime`, `fromcodepoint` (build polyfills) | dash.js | as listed in [`licenses/dashjs_bundled-notices.txt`](licenses/dashjs_bundled-notices.txt), dash.js's own notice file |
