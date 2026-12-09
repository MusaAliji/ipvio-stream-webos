import { render } from 'preact';
import { App } from './app/App';
import { TokenPage } from './ui/tokens-page';
import { applyTheme } from './ui/theme';
import './ui/fonts.css';
import './app/global.css';

// Design tokens as CSS variables on :root, so themes switch at runtime (T-005).
applyTheme();

const root = document.getElementById('app');
if (root) {
  // Dev-only token preview at index.html#tokens, kept in the build so it can be
  // checked on the TV; the app shell is T-010.
  render(location.hash === '#tokens' ? <TokenPage /> : <App />, root);
}
