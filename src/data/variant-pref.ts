import type { KeyValueStore } from '../platform/storage';
import { openPrefs } from './prefs';

/** The chosen source of a title, the arguments of `pickVariant`; null = no choice. */
export interface VariantChoice {
  quality: string | null;
  lang: string | null;
  label: string | null;
}

/**
 * The source the user picked per title (quality, language, playlist label): Android `VariantPref`
 * in `Variants.kt` (1.4.8 `f4a0360`), file `ipvio_variants` per profile, value "q|lang|label".
 */
export function variantPref(store: KeyValueStore, profile: number) {
  const prefs = () => openPrefs(store, 'ipvio_variants', profile);
  const orNull = (s: string | undefined) => (s === undefined || s.trim() === '' ? null : s);
  return {
    get(id: string): VariantChoice {
      const p = (prefs().getString(id, '||') ?? '||').split('|');
      return { quality: orNull(p[0]), lang: orNull(p[1]), label: orNull(p[2]) };
    },

    set(id: string, c: VariantChoice): void {
      prefs()
        .edit()
        .putString(id, `${c.quality ?? ''}|${c.lang ?? ''}|${c.label ?? ''}`)
        .apply();
    },
  };
}
