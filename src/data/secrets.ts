import { indexedDbLargeStore } from '../platform/indexed-db';
import type { LargeStore } from '../platform/large-store';

/**
 * Port of Android `Secrets.kt`: encrypts small texts (playlist addresses with
 * login data) as `v1:<iv>:<ct>` (AES-256-GCM, standard Base64 without line
 * breaks, the 128-bit tag at the end of `ct` like Java). The key is a
 * non-extractable WebCrypto key kept in [keyStore] (IndexedDB on the TV), so
 * it never leaves the device.
 *
 * Without `crypto.subtle` (insecure context, old Chromium) or without a saved
 * key, `encrypt` resolves to null and sets [Secrets.plainFallback]; any other
 * failure resolves to null without the flag, like Android. The caller then
 * stores plain text as before, so nothing is ever lost. Nothing here logs.
 */
export interface Secrets {
  /** True once a value had to be stored as plain text because no key is available. */
  readonly plainFallback: boolean;
  /** The token for [plain], or null when it cannot be encrypted. */
  encrypt(plain: string): Promise<string | null>;
  /** The text in [token], or null when it is not a `v1:` token or cannot be decrypted. */
  decrypt(token: string): Promise<string | null>;
}

const ALIAS = 'ipvio_secrets_v1';
const PREFIX = 'v1:';

export function createSecrets(subtle: SubtleCrypto | undefined, keyStore: LargeStore): Secrets {
  let keyLookup: Promise<CryptoKey | null> | null = null;

  const loadOrCreate = async (): Promise<CryptoKey | null> => {
    if (!subtle) return null;
    try {
      const stored = await keyStore.get<CryptoKey>(ALIAS);
      if (stored) return stored;
      const created = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
        'encrypt',
        'decrypt',
      ]);
      // A key that is not saved would make every token unreadable after a restart.
      await keyStore.set(ALIAS, created);
      return created;
    } catch {
      return null;
    }
  };

  // One shared lookup, so concurrent first calls never create two keys; a failure is retried next call.
  const key = async (): Promise<CryptoKey | null> => {
    keyLookup ??= loadOrCreate();
    const found = await keyLookup;
    if (!found) keyLookup = null;
    return found;
  };

  const secrets = {
    plainFallback: false,
    async encrypt(plain: string): Promise<string | null> {
      const k = await key();
      if (!k || !subtle) {
        secrets.plainFallback = true;
        return null;
      }
      try {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = await subtle.encrypt(
          { name: 'AES-GCM', iv },
          k,
          new TextEncoder().encode(plain),
        );
        return PREFIX + toBase64(iv) + ':' + toBase64(new Uint8Array(ct));
      } catch {
        return null;
      }
    },
    async decrypt(token: string): Promise<string | null> {
      if (!token.startsWith(PREFIX)) return null;
      try {
        const parts = token.slice(PREFIX.length).split(':');
        const k = await key();
        if (!k || !subtle) return null;
        const iv = fromBase64(parts[0]!);
        const ct = fromBase64(parts[1]!);
        const plain = await subtle.decrypt({ name: 'AES-GCM', iv }, k, ct);
        return new TextDecoder().decode(plain);
      } catch {
        return null;
      }
    },
  };
  return secrets;
}

/**
 * The app's instance. The key has its own IndexedDB database, so clearing the
 * playlist cache or TV guide never makes the saved playlists unreadable.
 */
export const secrets = createSecrets(
  globalThis.crypto?.subtle,
  indexedDbLargeStore('ipvio_secrets'),
);

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!);
  return btoa(s);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const s = atob(text);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}
