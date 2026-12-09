import { describe, expect, it } from 'vitest';
import { memoryLargeStore } from '../platform/large-store';
import { createSecrets } from './secrets';

const subtle = globalThis.crypto.subtle;
const PLAIN = '[{"name":"Home","url":"http://user:pässwörd@example.com/get.php?u=1"}]';

describe('createSecrets', () => {
  it('round-trips text through a v1:iv:ct token', async () => {
    const secrets = createSecrets(subtle, memoryLargeStore());
    const token = await secrets.encrypt(PLAIN);
    expect(token).toMatch(/^v1:[A-Za-z0-9+/]+=*:[A-Za-z0-9+/]+=*$/);
    expect(token).not.toContain('example.com');
    expect(await secrets.decrypt(token!)).toBe(PLAIN);
    expect(secrets.plainFallback).toBe(false);
  });

  it('uses a fresh IV for every token', async () => {
    const secrets = createSecrets(subtle, memoryLargeStore());
    expect(await secrets.encrypt(PLAIN)).not.toBe(await secrets.encrypt(PLAIN));
  });

  it('keeps the key across a restart', async () => {
    const store = memoryLargeStore();
    const token = await createSecrets(subtle, store).encrypt(PLAIN);
    expect(await createSecrets(subtle, store).decrypt(token!)).toBe(PLAIN);
  });

  it('creates one key when the first calls overlap', async () => {
    const store = memoryLargeStore();
    const secrets = createSecrets(subtle, store);
    const [a, b] = await Promise.all([secrets.encrypt('a'), secrets.encrypt('b')]);
    const restarted = createSecrets(subtle, store);
    expect(await restarted.decrypt(a!)).toBe('a');
    expect(await restarted.decrypt(b!)).toBe('b');
  });

  it('falls back to plain text without crypto.subtle', async () => {
    const secrets = createSecrets(undefined, memoryLargeStore());
    expect(secrets.plainFallback).toBe(false);
    expect(await secrets.encrypt(PLAIN)).toBeNull();
    expect(secrets.plainFallback).toBe(true);
    expect(await secrets.decrypt('v1:AAAA:AAAA')).toBeNull();
  });

  it('falls back when the key cannot be saved, and retries later', async () => {
    const store = memoryLargeStore();
    const set = store.set;
    store.set = () => Promise.reject(new Error('quota'));
    const secrets = createSecrets(subtle, store);
    expect(await secrets.encrypt(PLAIN)).toBeNull();
    expect(secrets.plainFallback).toBe(true);
    store.set = set;
    const token = await secrets.encrypt(PLAIN);
    expect(await createSecrets(subtle, store).decrypt(token!)).toBe(PLAIN);
  });

  it('returns null for tokens it cannot read', async () => {
    const secrets = createSecrets(subtle, memoryLargeStore());
    const token = (await secrets.encrypt(PLAIN))!;
    const other = (await createSecrets(subtle, memoryLargeStore()).encrypt(PLAIN))!;
    const [, iv, ct] = token.split(':') as [string, string, string];
    const tampered = `v1:${iv}:${ct.startsWith('A') ? 'B' : 'A'}${ct.slice(1)}`;
    expect(await secrets.decrypt(PLAIN)).toBeNull();
    expect(await secrets.decrypt('v1:')).toBeNull();
    expect(await secrets.decrypt('v1:%%%:%%%')).toBeNull();
    expect(await secrets.decrypt(tampered)).toBeNull();
    expect(await secrets.decrypt(other)).toBeNull();
  });
});
