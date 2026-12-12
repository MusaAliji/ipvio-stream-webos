import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { tr } from '../i18n';
import { TAB_HOME, back, exitNow, homeSignal, screenOf, startNav } from '../logic/nav-logic';
import type { PlaylistStore } from '../data/playlist-store';
import { exitApp, onRelaunch } from '../platform/lifecycle';
import type { KeyValueStore } from '../platform/storage';
import { useBack } from '../ui/back';
import { ToastHost, showToast } from '../ui/overlays';
import { PlayerScreen } from '../ui/player-screen';
import { TlsConsentDialog } from '../ui/tls-consent-dialog';
import { Placeholder } from './placeholder';

export interface AppProps {
  /** "Confirm exit" (`ipvio_general` `confirm_exit`). */
  confirmExit: boolean;
  /** Player aspect mode at the start ("Default aspect ratio", `ipvio_general` `aspect`). */
  aspect: number;
  /** Preference files and the active profile, for "Continue watching". */
  store: KeyValueStore;
  profile: number;
  /** The playlist store; its loaded list tells the player whether an item is listed. */
  playlists: PlaylistStore;
}

/**
 * The app shell, ported from `App`/`AppContent` in Android `MainActivity.kt`:
 * one screen at a time by a fixed priority (`screenOf`), Back like the
 * Android BackHandlers, back to Home after a relaunch, overlays on top.
 *
 * T-055: the profile picker ("Who's watching?") goes in front of this when
 * `Profiles.needsPicker` (Android `App(pick)`).
 */
export function App({ confirmExit, aspect, store, profile, playlists }: AppProps) {
  // shortcut: start tab Home and nothing to add until the settings (T-052, `resolveStartTab`)
  // and the add screen (T-024: `adding` when no playlist is saved) exist.
  const [nav, setNav] = useState(() => startNav(TAB_HOME));
  const lastBack = useRef(0);
  // shortcut: no Boomer mode, no loaded list, add screen not cancellable, until T-059, T-025 (the
  // store loads the saved playlist at start) and T-024.
  const boomer = false;
  const hasList = false;
  const canCancelAdd = false;
  const screen = screenOf(nav, boomer, hasList);
  // Android `seriesItem`: the playing title in the loaded playlist (never for live)
  const play = nav.play;
  const loaded = playlists.loaded;
  const listed = useMemo(
    () => play !== null && !play.live && (loaded?.items.some((i) => i.id === play.itemId) ?? false),
    [play, loaded],
  );

  useEffect(() => onRelaunch(() => setNav(homeSignal)), []);

  // The outermost Back of the current screen; the screens add their inner levels (sidebar, filters) later.
  useBack(() => {
    const next = back(nav, screen, canCancelAdd);
    if (next === null) return;
    if (typeof next === 'object') return setNav(next);
    if (next === 'exit') return exitApp();
    const now = Date.now();
    if (exitNow(confirmExit, now, lastBack.current)) return exitApp();
    lastBack.current = now;
    showToast(tr('Noch einmal Zurück drücken zum Beenden'));
  });

  return (
    <div class="shell">
      {nav.play ? (
        <PlayerScreen
          key={nav.play.url}
          req={nav.play}
          defaultAspect={aspect}
          store={store}
          profile={profile}
          listed={listed}
        />
      ) : (
        <Placeholder
          key={`${screen}-${nav.trail.length}`}
          screen={screen}
          nav={nav}
          setNav={setNav}
          store={store}
          profile={profile}
        />
      )}
      {/* Overlays slot, in Android's order: remote overlay (phone remote, T-063), What's new when no
          player and not adding (T-060), View settings live panel (T-051), MetaBadge when no player and
          not adding (T-029), reminder card (T-040). Above every screen: new version prompt (T-049),
          then the TLS consent dialog. */}
      <TlsConsentDialog />
      <ToastHost />
    </div>
  );
}
