import { useEffect, useState } from 'preact/hooks';
import { secrets } from '../data/secrets';
import { localStorageStore } from '../platform/storage';

/**
 * Dev-only check of secrets at rest (T-009 acceptance), at `index.html#secrets`:
 * whether `crypto.subtle` exists here, an encrypt/decrypt round trip, and whether
 * the token saved at the previous start still decrypts (the key survived the
 * restart). Uses a fixed probe text, never user data. English developer text,
 * not UI strings (CLAUDE.md section 4).
 */

const PROBE = 'T-009 probe http://user:pass@example.invalid/get.php';
// Outside the `ipvio_*` names, so no preference file or backup ever sees it.
const SAVED = 'dev_secrets_probe';
const store = localStorageStore();

async function check(): Promise<string[]> {
  const lines = [`crypto.subtle: ${globalThis.crypto?.subtle ? 'yes' : 'no'}`];
  const previous = store.getItem(SAVED);
  lines.push(
    previous === null
      ? 'Previous start: no token saved yet (restart the app to check)'
      : `Previous start: ${(await secrets.decrypt(previous)) === PROBE ? 'PASS' : 'FAIL'}`,
  );
  const token = await secrets.encrypt(PROBE);
  if (token === null) {
    store.removeItem(SAVED);
    lines.push('Round trip: no key, plain text fallback');
  } else {
    store.setItem(SAVED, token);
    lines.push(`Round trip: ${(await secrets.decrypt(token)) === PROBE ? 'PASS' : 'FAIL'}`);
  }
  lines.push(`plainFallback: ${secrets.plainFallback}`);
  return lines;
}

export function SecretsPage() {
  const [lines, setLines] = useState<string[]>(['Checking…']);
  useEffect(() => {
    check().then(setLines, (e: unknown) => setLines([`Error: ${String(e)}`]));
  }, []);
  return (
    <div style={{ padding: '96px', fontSize: '40px', lineHeight: 1.6 }}>
      <h1 style={{ margin: '0 0 32px' }}>Secrets at rest (T-009)</h1>
      {lines.map((l) => (
        <div key={l}>{l}</div>
      ))}
    </div>
  );
}
