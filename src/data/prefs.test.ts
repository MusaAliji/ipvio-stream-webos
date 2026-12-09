import { describe, expect, it, vi } from 'vitest';
import type { KeyValueStore } from '../platform/storage';
import { memoryStore } from '../platform/storage';
import { Prefs, openPrefs } from './prefs';

const open = (seed?: Record<string, string>) => new Prefs(memoryStore(seed), 'ipvio_settings');

describe('Prefs round-trip', () => {
  it('round-trips every value type with the matching getter', () => {
    const p = open();
    p.edit()
      .putString('audio_lang', 'de')
      .putBoolean('skip_intro', true)
      .putInt('grid_cols', 6)
      .putLong('at', 1_700_000_000_000)
      .putFloat('sub_scale', 0.7)
      .putStringSet('ignored', ['News', 'VOD', 'News'])
      .commit();

    expect(p.getString('audio_lang')).toBe('de');
    expect(p.getBoolean('skip_intro')).toBe(true);
    expect(p.getInt('grid_cols')).toBe(6);
    expect(p.getLong('at')).toBe(1_700_000_000_000);
    expect(p.getFloat('sub_scale')).toBeCloseTo(0.7);
    expect(p.getStringSet('ignored')).toEqual(new Set(['News', 'VOD']));
  });

  it('returns the default for an absent key or a type mismatch', () => {
    const p = open();
    p.edit().putInt('grid_cols', 6).commit();

    expect(p.getString('missing')).toBeNull();
    expect(p.getString('missing', 'x')).toBe('x');
    expect(p.getBoolean('missing', true)).toBe(true);
    expect(p.getInt('missing', -1)).toBe(-1);
    // grid_cols is an int: the string getter must not return it.
    expect(p.getString('grid_cols', 'fallback')).toBe('fallback');
    expect(p.getStringSet('missing')).toBeNull();
    expect(p.getStringSet('missing', new Set(['d']))).toEqual(new Set(['d']));
  });

  it('truncates ints and longs, keeps floats', () => {
    const p = open();
    p.edit().putInt('i', 6.9).putLong('l', 10.9).putFloat('f', 1.5).commit();
    expect(p.getInt('i')).toBe(6);
    expect(p.getLong('l')).toBe(10);
    expect(p.getFloat('f')).toBe(1.5);
  });

  it('keeps a string set unique', () => {
    const p = open();
    p.edit().putStringSet('s', ['a', 'b', 'a', 'c', 'b']).commit();
    expect([...(p.getStringSet('s') as Set<string>)].sort()).toEqual(['a', 'b', 'c']);
  });

  it('contains() reports presence, all() exposes native values', () => {
    const p = open();
    p.edit().putString('k', 'v').putStringSet('set', ['x']).commit();
    expect(p.contains('k')).toBe(true);
    expect(p.contains('nope')).toBe(false);
    expect(p.all()).toEqual({ k: 'v', set: new Set(['x']) });
  });
});

describe('Prefs backup tags', () => {
  it('tags each type as the backup format does, a string set as "t"', () => {
    const p = open();
    p.edit()
      .putString('s', 'v')
      .putBoolean('b', false)
      .putInt('i', 3)
      .putLong('l', 9)
      .putFloat('f', 0.5)
      .putStringSet('t', ['one', 'two'])
      .commit();

    expect(p.entriesTagged()).toEqual({
      s: ['s', 'v'],
      b: ['b', false],
      i: ['i', 3],
      l: ['l', 9],
      f: ['f', 0.5],
      t: ['t', ['one', 'two']],
    });
  });

  it('entriesTagged() is a copy that cannot mutate the stored data', () => {
    const p = open();
    p.edit().putStringSet('t', ['a']).commit();
    const tagged = p.entriesTagged();
    (tagged['t'] as ['t', string[]])[1].push('b');
    expect(p.getStringSet('t')).toEqual(new Set(['a']));
  });
});

describe('Prefs editor semantics', () => {
  it('remove() drops a single key', () => {
    const p = open();
    p.edit().putString('a', '1').putString('b', '2').commit();
    p.edit().remove('a').commit();
    expect(p.contains('a')).toBe(false);
    expect(p.getString('b')).toBe('2');
  });

  it('clear() wipes the file but keeps puts of the same editor', () => {
    const p = open();
    p.edit().putString('old', 'gone').commit();
    p.edit().putString('new', 'kept').clear().commit();
    expect(p.contains('old')).toBe(false);
    expect(p.getString('new')).toBe('kept');
  });

  it('apply() writes like commit()', () => {
    const p = open();
    p.edit().putInt('n', 42).apply();
    expect(p.getInt('n')).toBe(42);
  });

  it('two Prefs over the same store and file see each other', () => {
    const store = memoryStore();
    const a = new Prefs(store, 'ipvio_lib');
    const b = new Prefs(store, 'ipvio_lib');
    a.edit().putString('favs', 'x\ny').commit();
    expect(b.getString('favs')).toBe('x\ny');
  });

  it('reads a missing or corrupt entry as empty, never throws', () => {
    expect(open().all()).toEqual({});
    const corrupt = new Prefs(memoryStore({ ipvio_settings: 'not json {' }), 'ipvio_settings');
    expect(corrupt.all()).toEqual({});
    expect(corrupt.getInt('x', 7)).toBe(7);
  });
});

describe('Prefs quota handling', () => {
  const throwingStore = (): KeyValueStore => ({
    getItem: () => null,
    setItem: () => {
      throw new DOMException('quota', 'QuotaExceededError');
    },
    removeItem: () => {},
  });

  it('commit() returns false on a storage failure and does not throw', () => {
    const onError = vi.fn();
    const p = new Prefs(throwingStore(), 'ipvio_settings', onError);
    let result: boolean | undefined;
    expect(() => {
      result = p.edit().putInt('grid_cols', 6).commit();
    }).not.toThrow();
    expect(result).toBe(false);
    expect(onError).toHaveBeenCalledOnce();
    expect(onError).toHaveBeenCalledWith(expect.any(DOMException), 'ipvio_settings');
  });

  it('apply() swallows a storage failure and does not throw', () => {
    const onError = vi.fn();
    const p = new Prefs(throwingStore(), 'ipvio_settings', onError);
    expect(() => p.edit().putInt('grid_cols', 6).apply()).not.toThrow();
    expect(onError).toHaveBeenCalledOnce();
  });
});

describe('openPrefs', () => {
  it('applies the profile suffix rule', () => {
    const store = memoryStore();
    expect(openPrefs(store, 'ipvio_settings', 0).file).toBe('ipvio_settings');
    expect(openPrefs(store, 'ipvio_settings', 2).file).toBe('ipvio_settings_p2');
  });
});
