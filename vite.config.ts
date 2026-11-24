import legacy from '@vitejs/plugin-legacy';
import { defineConfig, type Plugin } from 'vitest/config';
import { toFileUrlHtml } from './scripts/file-url-html.ts';

/** Oldest Chrome the app supports: webOS 4.0 ships Chromium 53 (ADR 0007). */
const MIN_CHROME_VERSION = 53;

/** Rewrites the built index.html so it loads from file:// on the TV. */
function fileUrlHtml(): Plugin {
  return {
    name: 'ipvio:file-url-html',
    apply: 'build',
    transformIndexHtml: { order: 'post', handler: toFileUrlHtml },
  };
}

export default defineConfig({
  // webOS serves the app from file://, so every URL must be relative.
  base: './',
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'preact' },
  },
  plugins: [
    // Only legacy chunks: Babel lowers the syntax for Chromium 53, core-js
    // polyfills what the bundle uses, SystemJS loads the entry. No module
    // scripts, which a file:// page cannot load.
    legacy({ targets: [`chrome >= ${MIN_CHROME_VERSION}`], renderModernChunks: false }),
    // After the legacy plugin, so its script tags are rewritten too.
    fileUrlHtml(),
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Lets the CSS minifier rewrite what it can for Chromium 53 (prefixes,
    // colours). Not a licence for newer CSS: `npm run lint` blocks it.
    cssTarget: `chrome${MIN_CHROME_VERSION}`,
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
  },
});
