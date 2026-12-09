import { describe, expect, it } from 'vitest';
import { memoryStore } from '../platform/storage';
import { readGeneral } from './general';
import { openPrefs } from './prefs';

describe('readGeneral (General.kt, ipvio_general)', () => {
  it('defaults like Android: device language, confirm exit on', () => {
    expect(readGeneral(memoryStore(), 0)).toEqual({ lang: '', confirmExit: true });
  });

  it('reads the profile file the settings wrote', () => {
    const store = memoryStore();
    openPrefs(store, 'ipvio_general', 2)
      .edit()
      .putString('lang', 'tr')
      .putBoolean('confirm_exit', false)
      .commit();
    expect(readGeneral(store, 2)).toEqual({ lang: 'tr', confirmExit: false });
    expect(readGeneral(store, 0)).toEqual({ lang: '', confirmExit: true });
  });
});
