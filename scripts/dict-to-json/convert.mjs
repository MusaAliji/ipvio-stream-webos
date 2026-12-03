// Generates src/i18n/<code>.json from the Android Dict*.kt dictionaries.
//
//   node scripts/dict-to-json/convert.mjs <android-stream-dir>
//
// <android-stream-dir> is the folder that holds the Dict*.kt files of the
// reference version, e.g.
//   "D:/Projects/IPVIO Stream/app/src/main/java/com/ipvio/stream"  (commit f4a0360).
//
// The output is committed; never edit it by hand (CLAUDE.md §4, ADR 0005).
// Re-run after an Android parity sync (T-083). German needs no file: it is the key.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODES, buildDictionaries, extractBlocks, placeholderDigits } from './dict-convert.ts';

const androidDir = process.argv[2];
if (!androidDir) {
  console.error('usage: node scripts/dict-to-json/convert.mjs <android-stream-dir>');
  process.exit(1);
}

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const outDir = join(repoRoot, 'src', 'i18n');
mkdirSync(outDir, { recursive: true });

// Read every Dict*.kt and collect its `val Name = """ … """` blocks.
const blocks = {};
for (const file of readdirSync(androidDir)) {
  if (/^Dict.*\.kt$/.test(file)) {
    Object.assign(blocks, extractBlocks(readFileSync(join(androidDir, file), 'utf8')));
  }
}
if (Object.keys(blocks).length === 0) {
  console.error(`dict-to-json: no Dict*.kt blocks found in ${androidDir}`);
  process.exit(1);
}

const dicts = buildDictionaries(blocks);

// A translated text must carry the same placeholders as its German key.
const problems = [];
for (const code of CODES.slice(1)) {
  for (const [de, value] of Object.entries(dicts[code])) {
    const want = [...placeholderDigits(de)].sort().join(',');
    const have = [...placeholderDigits(value)].sort().join(',');
    if (want !== have) problems.push(`${code}: {${have}} ≠ {${want}}  ${de}`);
  }
}
if (problems.length > 0) {
  console.error(`dict-to-json: placeholder mismatch\n${problems.join('\n')}`);
  process.exit(1);
}

let rows = 0;
for (const code of CODES.slice(1)) {
  const sorted = {};
  for (const key of Object.keys(dicts[code]).sort()) sorted[key] = dicts[code][key];
  rows = Object.keys(sorted).length;
  writeFileSync(join(outDir, `${code}.json`), `${JSON.stringify(sorted, null, 2)}\n`);
}

console.log(`dict-to-json: wrote ${CODES.length - 1} languages × ${rows} rows to src/i18n/`);
