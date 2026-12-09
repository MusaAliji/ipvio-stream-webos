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
