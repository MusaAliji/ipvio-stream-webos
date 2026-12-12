import { describe, expect, it } from 'vitest';
import { memoryStore } from '../platform/storage';
import { openPrefs } from './prefs';
import { variantPref } from './variant-pref';

describe('variantPref (Android VariantPref, ipvio_variants)', () => {
  it('stores "q|lang|label" per profile and reads blanks as no choice', () => {
    const store = memoryStore();
    const v = variantPref(store, 1);
    expect(v.get('x')).toEqual({ quality: null, lang: null, label: null });
    v.set('x', { quality: 'FHD', lang: null, label: 'B · EN' });
    expect(openPrefs(store, 'ipvio_variants', 1).getString('x')).toBe('FHD||B · EN');
    expect(v.get('x')).toEqual({ quality: 'FHD', lang: null, label: 'B · EN' });
    expect(variantPref(store, 0).get('x').quality).toBeNull();
  });
});
