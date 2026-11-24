/**
 * Makes the built index.html load from file://, as webOS serves apps.
 *
 * There the page origin is null, so Chromium refuses CORS-mode requests: a
 * `crossorigin` attribute on a script or stylesheet stops it from loading.
 * plugin-legacy adds `crossorigin` to the polyfill and entry scripts, so it is
 * dropped from every script and link tag.
 *
 * Module scripts never load there. The build emits only legacy (SystemJS)
 * chunks; if a module script shows up anyway (for example because
 * `renderModernChunks` was switched on), this throws so the build fails on the
 * PC instead of the app failing only on the TV.
 */
export function toFileUrlHtml(html: string): string {
  if (/<script\b[^>]*\btype="module"/.test(html)) {
    throw new Error('file-url-html: index.html has a module script, which file:// cannot load.');
  }
  return html.replace(/(<(?:script|link)\b[^>]*?)\s+crossorigin(?:="[^"]*")?(?=[\s>])/g, '$1');
}
