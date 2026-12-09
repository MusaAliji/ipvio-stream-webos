import { describe, expect, it } from 'vitest';
import { memoryStore } from '../platform/storage';
import { readGeneral } from './general';
import { openPrefs } from './prefs';

describe('readGeneral (General.kt, ipvio_general)', () => {
  it('defaults like Android: device language, confirm exit on, aspect fit', () => {
    expect(readGeneral(memoryStore(), 0)).toEqual({ lang: '', confirmExit: true, aspect: 0 });
  });

  it('reads the profile file the settings wrote', () => {
    const store = memoryStore();
    openPrefs(store, 'ipvio_general', 2)
      .edit()
      .putString('lang', 'tr')
      .putBoolean('confirm_exit', false)
      .putInt('aspect', 4)
      .commit();
    expect(readGeneral(store, 2)).toEqual({ lang: 'tr', confirmExit: false, aspect: 4 });
    expect(readGeneral(store, 0)).toEqual({ lang: '', confirmExit: true, aspect: 0 });
  });

  it('clamps an aspect mode out of range, like coerceIn', () => {
    const store = memoryStore();
    openPrefs(store, 'ipvio_general', 0).edit().putInt('aspect', 9).commit();
    expect(readGeneral(store, 0).aspect).toBe(5);
  });
});
