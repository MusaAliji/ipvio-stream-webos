/**
 * Puts the browser's own `Array.prototype.push` back. The legacy build's core-js replaces it on
 * every Chrome, because V8 fails core-js's check for an array length past 2^32, and the
 * replacement reads the length descriptor on every call: on the 55UR80 that cost seconds per
 * 100,000 playlist entries. That edge case never occurs here. `index.html` saves the native
 * function before the polyfill chunk runs; `main.tsx` imports this module first. Without the
 * polyfill (dev server, tests) nothing changes.
 */
const saved = (window as { __ipvioNativePush?: typeof Array.prototype.push }).__ipvioNativePush;
if (saved && Array.prototype.push !== saved) Array.prototype.push = saved;
