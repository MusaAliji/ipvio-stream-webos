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
import { AddPlaylistScreen, PlaylistLoadingOverlay } from '../ui/add-playlist-screen';
import { useStoreUpdates } from '../ui/use-store';
import { AddFlowLogic } from '../logic/add-flow-logic';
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
  /** Start on the add screen: no playlist saved, or an add was cut off and continues. */
  adding: boolean;
}

/**
 * The app shell, ported from `App`/`AppContent` in Android `MainActivity.kt`:
 * one screen at a time by a fixed priority (`screenOf`), Back like the
 * Android BackHandlers, back to Home after a relaunch, overlays on top.
 *
 * T-055: the profile picker ("Who's watching?") goes in front of this when
 * `Profiles.needsPicker` (Android `App(pick)`).
 */
export function App({ confirmExit, aspect, store, profile, playlists, adding }: AppProps) {
  // shortcut: start tab Home until the settings exist (T-052, `resolveStartTab`).
  const [nav, setNav] = useState(() => startNav(TAB_HOME, adding));
  const lastBack = useRef(0);
  // shortcut: the shell re-renders on every store change, load progress included; subscribe to only the
  // fields it reads once Home (T-030) is costly to render.
  useStoreUpdates(playlists);
  // shortcut: no Boomer mode and no loaded list until T-059 and T-025 (the store loads the saved
  // playlist at start).
  const boomer = false;
  const hasList = false;
  const canCancelAdd = playlists.lists.length > 0 || playlists.loaded !== null;
  const screen = screenOf(nav, boomer, hasList);
  const listEmpty = playlists.merged.items.length === 0;

  // Closing the add screen reloads the saved playlist only if nothing was ever shown (Android `AppContent`)
  const wasAdding = useRef(nav.adding);
  useEffect(() => {
    const p = playlists;
    if (
      AddFlowLogic.shouldReloadAfterAddClosed(
        wasAdding.current,
        nav.adding,
        listEmpty,
        p.state.loading,
        p.loaded !== null,
      )
    ) {
      const u = p.savedUrl();
      if (u !== null) void p.load(u, { skipNetworkWhenCached: true });
    }
    wasAdding.current = nav.adding;
  }, [nav.adding]);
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
      ) : screen === 'add' ? (
        <AddPlaylistScreen
          store={playlists}
          prefs={store}
          canCancel={canCancelAdd}
          onDone={() => setNav((n) => ({ ...n, adding: false }))}
        />
      ) : playlists.state.loading && listEmpty ? (
        // Android `HomeScreen`: the loading screen while a switched or reloaded list is read
        <PlaylistLoadingOverlay store={playlists} />
      ) : (
        <Placeholder
          key={`${screen}-${nav.trail.length}`}
          screen={screen}
          nav={nav}
          setNav={setNav}
          store={store}
          profile={profile}
          playlists={playlists}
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
