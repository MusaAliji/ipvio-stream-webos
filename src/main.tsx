// First: undoes core-js's slow `push` before any other module runs.
import './platform/native-push';
import { render } from 'preact';
import appinfo from '../public/appinfo.json';
import { App } from './app/App';
import { readGeneral } from './data/general';
import { createM3uParser } from './data/m3u-parser';
import { createPlaylistStore } from './data/playlist-store';
import { LoadLogic } from './logic/load-logic';
import { secrets } from './data/secrets';
import { withFailover } from './data/host-failover';
import { initTls, providerStream } from './data/tls-fallback';
import { indexForSetting, isRtl, setLanguage } from './i18n';
import { indexedDbLargeStore } from './platform/indexed-db';
import { exitApp } from './platform/lifecycle';
import { localStorageStore } from './platform/storage';
import { initBack } from './ui/back';
import { initFocus, setRtl } from './ui/focus';
import { GalleryPage } from './ui/gallery-page';
import { HttpPage } from './ui/http-page';
import { KeysPage } from './ui/keys-page';
import { PlaybackPage } from './ui/playback-page';
import { PlaylistPage } from './ui/playlist-page';
import { SecretsPage } from './ui/secrets-page';
import { ServicePage } from './ui/service-page';
import { TokenPage } from './ui/tokens-page';
import { applyTheme } from './ui/theme';
import './ui/fonts.css';
import './app/global.css';

// Design tokens as CSS variables on :root, so themes switch at runtime (T-005).
applyTheme();
// Spatial navigation and remote keys (T-006).
initFocus();

const root = document.getElementById('app');
// Dev-only pages, kept in the build so they can be checked on the TV: token
// preview at index.html#tokens, key test at index.html#keys, secrets check at
// index.html#secrets, playback probe (T-012) at index.html#playback, JS service
// check (T-016) at index.html#service, HTTP layer check (T-017) at index.html#http,
// playlist store check (T-019) at index.html#playlist.
// They see Back as a plain key.
const pages: Record<string, () => preact.JSX.Element> = {
  '#tokens': TokenPage,
  '#keys': KeysPage,
  '#secrets': SecretsPage,
  '#playback': PlaybackPage,
  '#service': ServicePage,
  '#http': HttpPage,
  '#playlist': PlaylistPage,
};
const Page = pages[location.hash];
// Startup order of Android MainActivity.onCreate, as far as ported: settings,
// then the UI language (dictionary loaded before the first frame), then the shell.
// shortcut: profile 0 only; the active profile and its picker come with T-055.
const store = localStorageStore();
// Hosts the user agreed to connect to without encryption (`ipvio_tls`, T-018).
initTls(store);
const profile = 0;
const general = readGeneral(store, profile);
const lang = indexForSetting(general.lang, navigator.language.split('-')[0] ?? '');
if (root && Page) render(<Page />, root);
else if (root && location.hash === '#components') {
  // Dev-only component gallery (T-011): in the UI language, Back closes its popups and dialogs.
  initBack(() => {});
  const show = () => {
    setRtl(isRtl(lang));
    render(<GalleryPage />, root);
  };
  setLanguage(lang).then(show, show);
} else if (root) {
  // The app's playlist store (Android `PlaylistStore`); loading the saved playlist at start comes with T-025.
  const playlists = createPlaylistStore({
    prefs: store,
    large: indexedDbLargeStore(),
    secrets,
    parser: createM3uParser,
    stream: withFailover(providerStream),
    appVersion: appinfo.version,
    profile,
  });
  // Android `AppContent`: the add screen first when no playlist is saved, or an add was cut off (it continues).
  const startAdding = async () => {
    await playlists.init();
    const p = await playlists.pending();
    return playlists.savedUrl() === null || (p !== null && LoadLogic.autoResume(p));
  };
  // Back reaches the app because appinfo.json sets disableBackHistoryAPI; with no handler Back quits, like Android.
  initBack(exitApp);
  const start = (adding: boolean) => {
    setRtl(isRtl(lang));
    render(
      <App
        confirmExit={general.confirmExit}
        aspect={general.aspect}
        store={store}
        profile={profile}
        playlists={playlists}
        adding={adding}
      />,
      root,
    );
  };
  // A dictionary that fails to load leaves the German keys; the app still starts. An unreadable
  // store has no saved playlist, so it adds one.
  void Promise.all([setLanguage(lang).catch(() => 0), startAdding().catch(() => true)]).then(
    ([, adding]) => start(adding),
  );
}
