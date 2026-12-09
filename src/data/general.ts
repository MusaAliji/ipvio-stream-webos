import type { KeyValueStore } from '../platform/storage';
import { openPrefs } from './prefs';

/**
 * The general settings the app shell reads at the start, from Android
 * `General.kt` (file `ipvio_general`, scoped per profile). The other keys of
 * that file join with the settings tasks (T-050 onwards).
 */
export interface General {
  /** UI language code; "" = device language (Android `General.lang`). */
  lang: string;
  /** Back twice on the home screen to quit ("Confirm exit"). */
  confirmExit: boolean;
}

export function readGeneral(store: KeyValueStore, profile: number): General {
  const p = openPrefs(store, 'ipvio_general', profile);
  return { lang: p.getString('lang', '') ?? '', confirmExit: p.getBoolean('confirm_exit', true) };
}
