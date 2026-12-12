import { useState } from 'preact/hooks';
import { tr } from '../i18n';
import { hostOf, type PlaylistStore } from '../data/playlist-store';
import { PlaylistManageLogic, type Draft } from '../logic/playlist-manage-logic';
import { PlaylistModeLogic } from '../logic/playlist-mode-logic';
import { XtreamLogic } from '../logic/xtream-logic';
import {
  BACKUP_HINT,
  BACKUP_INVALID,
  BackupFields,
  HostHealthLine,
  backupList,
  backupsValid,
} from './add-playlist-screen';
import { ConfirmPill, Field, Hint, PillButton, Stack, StatusLine } from './components';
import { Dialog, SelectRow } from './overlays';
import './add-playlist-screen.css';

const MODES = [...PlaylistModeLogic.labels];
const ON_OFF = ['An', 'Aus'];

/**
 * All settings of one playlist in one window, ported from Android `PlaylistEditDialog.kt`
 * (1.4.8 `f4a0360`). Name, content mode, "Shown additionally" and backup servers are a draft,
 * stored only with "Apply" (Cancel and Back drop it). "Make main list" and "Delete" run at once.
 * The refresh plan of the playlist joins with T-025; the window opens from Settings > Playlists
 * (T-054), until then from the stand-in home screen.
 */
export function PlaylistEditDialog({
  store,
  index,
  onAdd,
  onClose,
}: {
  store: PlaylistStore;
  index: number;
  /** The last playlist was deleted: open the add screen. */
  onAdd: () => void;
  onClose: () => void;
}) {
  const pl = store.lists[index];
  const url = pl?.url ?? '';
  const isActive = index === store.active;
  const main = XtreamLogic.fromUrl(url)?.base;
  const [orig] = useState<Draft>(() => ({
    name: pl?.name ?? '',
    mode: store.mode(url),
    shown: store.isShown(index) && !isActive,
    backups: store.backups(url),
  }));
  const [name, setName] = useState(orig.name);
  const [mode, setMode] = useState(orig.mode);
  const [shown, setShown] = useState(orig.shown);
  const [backups, setBackups] = useState(() => backupList(orig.backups));
  const [backupErr, setBackupErr] = useState<string | null>(null);
  if (!pl) return null;

  const apply = () => {
    const ch = PlaylistManageLogic.changes(orig, { name, mode, shown, backups });
    if (ch.backups && !backupsValid(backups)) return setBackupErr(BACKUP_INVALID);
    onClose();
    void (async () => {
      if (ch.rename) await store.rename(index, name);
      if (ch.backups) await store.setBackups(url, backups);
      if (ch.mode) store.setMode(url, mode);
      if (ch.shown && !shown) await store.setShown(index, false);
      // The mode is applied while parsing the stored list again (no download); then the extra lists are rebuilt
      if (ch.mode && !(await store.reapplyLanguages())) store.applyMode();
      if (ch.shown) await store.applyMulti();
    })();
  };

  const remove = () => {
    onClose();
    void (async () => {
      await store.remove(index);
      if (store.lists.length === 0) onAdd();
      else if (isActive) await store.load(store.lists[store.active]!.url);
    })();
  };

  return (
    <Dialog onClose={onClose} title="Playlist bearbeiten" width={760}>
      <p class="pl-edit__host">{hostOf(url)}</p>
      <div class="pl-edit__body">
        <Stack gap={12}>
          <Field value={name} onChange={setName} hint="Name der Playlist" />
          <SelectRow
            label="Inhalt der Playlist"
            value={tr(MODES[mode]!)}
            options={MODES}
            selected={mode}
            active={mode !== PlaylistModeLogic.ALL}
            onPick={setMode}
          />
          {!isActive && orig.shown && (
            <SelectRow
              label="Zusätzlich angezeigt"
              value={tr(shown ? 'An' : 'Aus')}
              options={ON_OFF}
              selected={shown ? 0 : 1}
              onPick={(i) => setShown(i === 0)}
            />
          )}
          {main !== undefined && (
            <>
              <p class="pl-edit__main">{tr(`Hauptserver: ${main}`)}</p>
              <HostHealthLine addr={main} />
              <BackupFields list={backups} onChange={setBackups} />
              <PillButton label="+ Backup-Server" onOk={() => setBackups([...backups, ''])} />
              <Hint text={BACKUP_HINT} />
              <StatusLine message={backupErr} color="#ff8a80" size={15} />
            </>
          )}
          {!isActive && (
            <PillButton
              label="Zur Hauptliste machen"
              light
              onOk={() => {
                void store.switchTo(index);
                onClose();
              }}
            />
          )}
          <ConfirmPill label="Löschen" onConfirm={remove} />
        </Stack>
      </div>
      <Hint text="Änderungen gelten erst, wenn du „Übernehmen“ wählst." />
      <Stack gap={12} row>
        <PillButton label="Übernehmen" light onOk={apply} />
        <PillButton label="Abbrechen" onOk={onClose} />
      </Stack>
    </Dialog>
  );
}
