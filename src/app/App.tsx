import { useEffect, useRef, useState } from 'preact/hooks';
import { translate } from '../i18n';
import { TAB_HOME, back, exitNow, homeSignal, screenOf, startNav } from '../logic/nav-logic';
import { exitApp, onRelaunch } from '../platform/lifecycle';
import { useBack } from '../ui/back';
import { Placeholder } from './placeholder';

/** Android `Toast.LENGTH_SHORT`. */
const TOAST_MS = 2000;

export interface AppProps {
  /** UI language index (`CODES`), loaded before the first frame. */
  lang: number;
  /** "Confirm exit" (`ipvio_general` `confirm_exit`). */
  confirmExit: boolean;
}

/**
 * The app shell, ported from `App`/`AppContent` in Android `MainActivity.kt`:
 * one screen at a time by a fixed priority (`screenOf`), Back like the
 * Android BackHandlers, back to Home after a relaunch, overlays on top.
 *
 * T-055: the profile picker ("Who's watching?") goes in front of this when
 * `Profiles.needsPicker` (Android `App(pick)`).
 */
export function App({ lang, confirmExit }: AppProps) {
  // shortcut: start tab Home and nothing to add until the settings (T-052, `resolveStartTab`)
  // and the playlist store (T-019: `adding` when no playlist is saved) exist.
  const [nav, setNav] = useState(() => startNav(TAB_HOME));
  const [toast, setToast] = useState<string | null>(null);
  const lastBack = useRef(0);
  // shortcut: no Boomer mode, no loaded list, add screen not cancellable, until T-059, T-019 and T-024.
  const boomer = false;
  const hasList = false;
  const canCancelAdd = false;
  const screen = screenOf(nav, boomer, hasList);

  useEffect(() => onRelaunch(() => setNav(homeSignal)), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  // The outermost Back of the current screen; the screens add their inner levels (sidebar, filters) later.
  useBack(() => {
    const next = back(nav, screen, canCancelAdd);
    if (next === null) return;
    if (typeof next === 'object') return setNav(next);
    if (next === 'exit') return exitApp();
    const now = Date.now();
    if (exitNow(confirmExit, now, lastBack.current)) return exitApp();
    lastBack.current = now;
    setToast(translate('Noch einmal Zurück drücken zum Beenden', lang));
  });

  return (
    <div class="shell">
      <Placeholder
        key={`${screen}-${nav.trail.length}`}
        screen={screen}
        nav={nav}
        setNav={setNav}
      />
      {/* Overlays slot, in Android's order: remote overlay (phone remote, T-063), What's new when no
          player and not adding (T-060), View settings live panel (T-051), MetaBadge when no player and
          not adding (T-029), reminder card (T-040). */}
      {/* shortcut: in-app toast for the exit hint only, until the toast component (T-011). */}
      {toast && <div class="toast">{toast}</div>}
    </div>
  );
}
