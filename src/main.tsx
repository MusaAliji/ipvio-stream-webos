import { render } from 'preact';
import { App } from './app/App';
import { readGeneral } from './data/general';
import { indexForSetting, isRtl, setLanguage } from './i18n';
import { exitApp } from './platform/lifecycle';
import { localStorageStore } from './platform/storage';
import { initBack } from './ui/back';
import { initFocus, setRtl } from './ui/focus';
import { KeysPage } from './ui/keys-page';
import { PlaybackPage } from './ui/playback-page';
import { SecretsPage } from './ui/secrets-page';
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
// index.html#secrets, playback probe (T-012) at index.html#playback. They see Back as a plain key.
const pages: Record<string, () => preact.JSX.Element> = {
  '#tokens': TokenPage,
  '#keys': KeysPage,
  '#secrets': SecretsPage,
  '#playback': PlaybackPage,
};
const Page = pages[location.hash];
if (root && Page) render(<Page />, root);
else if (root) {
  // Startup order of Android MainActivity.onCreate, as far as ported: settings,
  // then the UI language (dictionary loaded before the first frame), then the shell.
  // shortcut: profile 0 only; the active profile and its picker come with T-055.
  const general = readGeneral(localStorageStore(), 0);
  const lang = indexForSetting(general.lang, navigator.language.split('-')[0] ?? '');
  // Back reaches the app because appinfo.json sets disableBackHistoryAPI; with no handler Back quits, like Android.
  initBack(exitApp);
  const start = () => {
    setRtl(isRtl(lang));
    render(<App lang={lang} confirmExit={general.confirmExit} />, root);
  };
  // A dictionary that fails to load leaves the German keys; the app still starts.
  setLanguage(lang).then(start, start);
}
