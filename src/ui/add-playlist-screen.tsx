import { useEffect, useRef, useState } from 'preact/hooks';
import { tr } from '../i18n';
import { setNativeUa } from '../data/playlist-ua';
import type { PlaylistStore } from '../data/playlist-store';
import { LoadFun, LoadLogic } from '../logic/load-logic';
import { PlaylistLogic } from '../logic/playlist-logic';
import type { KeyValueStore } from '../platform/storage';
import { useBack } from './back';
import { BrandMark } from './brand';
import { lerp, opaque } from './color';
import { Field, FocusButton, Stack, argb } from './components';
import { FocusContext, setFocus, useFocusable } from './focus';
import {
  BACKUP_HINT,
  BACKUP_INVALID,
  BackupFields,
  backupList,
  backupsValid,
} from './backup-fields';
import { LoadingOverlay } from './loading-overlay';
import { Look } from './look';
import { useStoreUpdates } from './use-store';
import './add-playlist-screen.css';

/**
 * The add-playlist screen, ported from Android `AddPlaylistScreen.kt` (1.4.8 `f4a0360`): M3U
 * link or Xtream login with backup servers, the identifier toggle, "Add" and "Cancel"; a load
 * cut off last time is continued or its message shown. While loading, the loading screen.
 *
 * Joins with later tasks (notes there): Stalker portal (T-061/T-062), device file and phone card
 * (T-063/T-064), backup from another device (T-065), "Continue without playlist" (T-026),
 * "Choose languages" (the language question). "Paste from clipboard" is not ported (PARITY).
 */

const INCOMPLETE = 'Angaben unvollständig: Server, Benutzername und Passwort nötig.';
const INTERRUPTED =
  'Das Laden wurde mehrmals unterbrochen. Deine Angaben sind gespeichert – drücke „Hinzufügen“, um es erneut zu versuchen.';

/** The loading screen fed by the store; Back twice cancels (Android `PlaylistLoadingOverlay`). */
export function PlaylistLoadingOverlay({ store }: { store: PlaylistStore }) {
  useStoreUpdates(store);
  // shortcut: load time counted from this screen's start, not the load's (Android `loadStarted`); add it to the store with T-087's slow hint.
  const [started] = useState(Date.now);
  const [now, setNow] = useState(started);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = store.state;
  return (
    <LoadingOverlay
      phase={s.phase}
      bytesRead={s.bytesRead}
      totalBytes={Math.max(s.totalBytes, 0)}
      done={s.done}
      onCancel={() => store.cancel()}
      quote={LoadFun.line(now - started)}
    />
  );
}

const START = 'add-m3u';

/** Android: a soft glow of colour 1 in the middle of the background. */
const backdrop = () => {
  const bg = opaque(Look.bg);
  return `radial-gradient(circle 1400px at center, ${argb(lerp(bg, opaque(Look.accent1), 0.14))}, ${argb(bg)})`;
};

export function AddPlaylistScreen({
  store,
  prefs,
  canCancel,
  onDone,
}: {
  store: PlaylistStore;
  /** Preference files (the identifier flag of a playlist). */
  prefs: KeyValueStore;
  /** Playlists exist: Back and "Cancel" leave. */
  canCancel: boolean;
  onDone: () => void;
}) {
  useStoreUpdates(store);
  const [xtream, setXtream] = useState(false);
  const [url, setUrl] = useState('');
  const [host, setHost] = useState('');
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [backups, setBackups] = useState(['']);
  const [nativeUa, setNative] = useState(false);
  /** This screen's own message; the store's last error otherwise. */
  const [error, setError] = useState<string | null>(null);
  /** The remembered entry is read (Android reads it before the first frame); until then no form to type into. */
  const [ready, setReady] = useState(false);
  /** "Add" is starting (backup servers saved before the load takes its lock): a second OK waits. */
  const starting = useRef(false);

  const load = async (u: string, resumed = false) => {
    setError(null);
    if (await store.load(u, { save: true, resumed })) onDone();
  };

  // The last entered playlist that did not finish loading: prefill, and continue it if it was cut off
  useEffect(() => {
    let live = true;
    const read = store.pending().catch(() => null);
    void read.then(async (p) => {
      if (!live) return;
      setReady(true);
      if (!p) return;
      const x = LoadLogic.xtreamParts(p.url);
      setXtream(x !== null);
      if (x) {
        setHost(x[0]);
        setUser(x[1]);
        setPass(x[2]);
      } else setUrl(p.url);
      setBackups(backupList(store.backups(p.url)));
      if (LoadLogic.autoResume(p) && !store.state.loading) await load(p.url, true);
      else if (LoadLogic.interrupted(p)) setError(INTERRUPTED);
      else if (p.msg !== null) setError(p.msg);
    });
    return () => {
      live = false;
    };
  }, []);

  const cancel = () => {
    void store.clearPending();
    onDone();
  };
  useBack(cancel, canCancel);

  if (store.state.loading) return <PlaylistLoadingOverlay store={store} />;
  if (!ready) return null;
  return (
    <Form
      {...{ xtream, url, host, user, pass, showPass, backups, nativeUa, canCancel }}
      error={error ?? store.state.error}
      setXtream={setXtream}
      setUrl={setUrl}
      setHost={setHost}
      setUser={setUser}
      setPass={setPass}
      toggleShowPass={() => setShowPass((v) => !v)}
      setBackups={setBackups}
      toggleNativeUa={() => setNative((v) => !v)}
      onCancel={cancel}
      onAdd={() => {
        if (store.state.loading || starting.current) return;
        const u = xtream ? PlaylistLogic.xtreamUrl(host, user, pass) : url;
        if (u === null) return setError(INCOMPLETE);
        if (xtream && !backupsValid(backups)) return setError(BACKUP_INVALID);
        starting.current = true;
        void (async () => {
          try {
            if (xtream) await store.setBackups(u, backups);
            setNativeUa(prefs, u, nativeUa);
            await load(u);
          } finally {
            starting.current = false;
          }
        })();
      }}
    />
  );
}

interface FormProps {
  xtream: boolean;
  url: string;
  host: string;
  user: string;
  pass: string;
  showPass: boolean;
  backups: string[];
  nativeUa: boolean;
  canCancel: boolean;
  error: string | null;
  setXtream: (on: boolean) => void;
  setUrl: (v: string) => void;
  setHost: (v: string) => void;
  setUser: (v: string) => void;
  setPass: (v: string) => void;
  toggleShowPass: () => void;
  setBackups: (v: string[]) => void;
  toggleNativeUa: () => void;
  onCancel: () => void;
  onAdd: () => void;
}

function Form(p: FormProps) {
  const { ref, focusKey } = useFocusable<HTMLDivElement>({ focusKey: 'add' });
  // Start on the M3U / Xtream choice, not a field (that would open the keyboard at once)
  useEffect(() => {
    const t = setTimeout(() => setFocus(START), 120);
    return () => clearTimeout(t);
  }, []);
  return (
    <FocusContext.Provider value={focusKey}>
      <main ref={ref} class="add" style={{ background: backdrop() }}>
        <div class="add__form">
          <Stack gap={8}>
            <div class="add__head">
              <BrandMark class="add__mark" />
              <span class="add__brand">IPVIO</span>
              <span class="add__title">{tr('Playlist hinzufügen')}</span>
            </div>
            <div class="add__note">
              <p class="add__note-title">{tr('Wichtig zu wissen')}</p>
              <p class="add__note-text">
                {tr(
                  'IPVIO Stream ist nur ein Abspielgerät. Die App liefert selbst keine Sender, Filme, Serien und keine Playlist. Den Link oder die Zugangsdaten bekommst du von deinem IPTV-Anbieter oder aus deiner eigenen Quelle. Wir können dir keinen Link nennen.',
                )}
              </p>
            </div>
            <ButtonRow>
              <FocusButton
                focusKey={START}
                label="M3U-Link"
                primary={!p.xtream}
                compact
                onOk={() => p.setXtream(false)}
              />
              <FocusButton
                label="Xtream-Login"
                primary={p.xtream}
                compact
                onOk={() => p.setXtream(true)}
              />
            </ButtonRow>
            {p.xtream ? (
              <>
                <Field
                  value={p.host}
                  onChange={p.setHost}
                  hint="Server (z. B. http://server.tld:8080)"
                />
                <div class="add__pair">
                  <Field
                    value={p.user}
                    onChange={p.setUser}
                    hint="Benutzername"
                    class="add__half"
                  />
                  <Field
                    value={p.pass}
                    onChange={p.setPass}
                    hint="Passwort"
                    password={!p.showPass}
                    class="add__half"
                  />
                </div>
                <ButtonRow>
                  <FocusButton
                    label={p.showPass ? 'Passwort verbergen' : 'Passwort anzeigen'}
                    compact
                    onOk={p.toggleShowPass}
                  />
                </ButtonRow>
                <BackupFields list={p.backups} onChange={p.setBackups} />
                <ButtonRow>
                  <FocusButton
                    label="+ Backup-Server"
                    compact
                    onOk={() => p.setBackups([...p.backups, ''])}
                  />
                </ButtonRow>
                <p class="add__backup-hint">{tr(BACKUP_HINT)}</p>
              </>
            ) : (
              <Field value={p.url} onChange={p.setUrl} hint="http://…/playlist.m3u" />
            )}
            {p.error && <p class="add__error">{tr(p.error)}</p>}
            <ButtonRow>
              <FocusButton
                label={p.nativeUa ? 'Kennung: IPVIO' : 'Kennung: VLC'}
                compact
                onOk={p.toggleNativeUa}
              />
              <FocusButton label="Hinzufügen" primary compact onOk={p.onAdd} />
              {p.canCancel && <FocusButton label="Abbrechen" compact onOk={p.onCancel} />}
            </ButtonRow>
          </Stack>
        </div>
      </main>
    </FocusContext.Provider>
  );
}

/** A row of buttons with room for the enlarged focused one (Android's padded scrolling row). */
function ButtonRow({ children }: { children: preact.ComponentChildren }) {
  return (
    <div class="add__buttons">
      <Stack gap={10} row>
        {children}
      </Stack>
    </div>
  );
}
