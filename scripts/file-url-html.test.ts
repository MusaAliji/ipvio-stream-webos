import { describe, expect, it } from 'vitest';
import { toFileUrlHtml } from './file-url-html';

describe('toFileUrlHtml', () => {
  it('drops crossorigin from the legacy polyfill and entry scripts', () => {
    const html =
      '<script crossorigin id="vite-legacy-polyfill" src="./assets/polyfills-legacy-Ab1.js"></script>' +
      '<script crossorigin id="vite-legacy-entry" data-src="./assets/index-legacy-Cd2.js">System.import(document.getElementById(\'vite-legacy-entry\').getAttribute(\'data-src\'))</script>';

    expect(toFileUrlHtml(html)).toBe(
      '<script id="vite-legacy-polyfill" src="./assets/polyfills-legacy-Ab1.js"></script>' +
        '<script id="vite-legacy-entry" data-src="./assets/index-legacy-Cd2.js">System.import(document.getElementById(\'vite-legacy-entry\').getAttribute(\'data-src\'))</script>',
    );
  });

  it('drops crossorigin from the stylesheet link', () => {
    const html = '<link rel="stylesheet" crossorigin href="./assets/index-Cd2.css">';

    expect(toFileUrlHtml(html)).toBe('<link rel="stylesheet" href="./assets/index-Cd2.css">');
  });

  it('fails the build when a module script is left, which file:// cannot load', () => {
    const html = '<script type="module" crossorigin src="./assets/index-Ab1.js"></script>';

    expect(() => toFileUrlHtml(html)).toThrow(/module script/);
  });
});
