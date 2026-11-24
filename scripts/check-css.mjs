// Fails when a stylesheet under src/ uses CSS that Chromium 53 (webOS 4.0)
// lacks. Part of `npm run lint`; the rules are in css-compat.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findUnsupportedCss } from './css-compat.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'src');

const files = readdirSync(src, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.css'))
  .map((entry) => join(entry.parentPath, entry.name))
  .sort();

let count = 0;
for (const file of files) {
  for (const finding of findUnsupportedCss(readFileSync(file, 'utf8'))) {
    const where = `${relative(root, file).replaceAll('\\', '/')}:${finding.line}`;
    console.error(`${where}  ${finding.text}\n  ${finding.reason}`);
    count++;
  }
}

if (count > 0) {
  console.error(`\n${count} CSS problem(s) for Chromium 53 (webOS 4). See docs/CHROMIUM-53.md.`);
  process.exit(1);
}
console.log(`CSS check: ${files.length} stylesheet(s) OK for Chromium 53.`);
