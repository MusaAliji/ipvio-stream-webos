import { render } from 'preact';
import { App } from './app/App';
import { initFocus } from './ui/focus';
import { KeysPage } from './ui/keys-page';
import { SecretsPage } from './ui/secrets-page';
import { TokenPage } from './ui/tokens-page';
import { applyTheme } from './ui/theme';
import './ui/fonts.css';
import './app/global.css';

// Design tokens as CSS variables on :root, so themes switch at runtime (T-005).
applyTheme();
// Spatial navigation and remote keys (T-006). Back (461) reaches the app because
// appinfo.json sets disableBackHistoryAPI; nothing exits until the T-010 exit flow.
initFocus();

const root = document.getElementById('app');
if (root) {
  // Dev-only pages, kept in the build so they can be checked on the TV:
  // token preview at index.html#tokens, key test at index.html#keys, secrets
  // check at index.html#secrets. The app shell is T-010.
  const pages: Record<string, () => preact.JSX.Element> = {
    '#tokens': TokenPage,
    '#keys': KeysPage,
    '#secrets': SecretsPage,
  };
  const Page = pages[location.hash] ?? App;
  render(<Page />, root);
}
