import { describe, expect, it } from 'vitest';
import { memoryLargeStore } from './large-store';

describe('memoryLargeStore', () => {
  it('round-trips values of any shape', async () => {
    const store = memoryLargeStore();
    await store.set('epg', { a: [1, 2, 3] });
    expect(await store.get('epg')).toEqual({ a: [1, 2, 3] });
  });

  it('returns undefined for an absent key', async () => {
    expect(await memoryLargeStore().get('nope')).toBeUndefined();
  });

  it('deletes and clears', async () => {
    const store = memoryLargeStore();
    await store.set('a', 1);
    await store.set('b', 2);
    await store.delete('a');
    expect(await store.get('a')).toBeUndefined();
    expect(await store.keys()).toEqual(['b']);
    await store.clear();
    expect(await store.keys()).toEqual([]);
  });
});
