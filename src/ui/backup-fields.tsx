import { useEffect } from 'preact/hooks';
import { langCode, tr } from '../i18n';
import { health, onHealth } from '../data/host-failover';
import { HostFailoverLogic } from '../logic/host-failover-logic';
import { Field } from './components';
import { AppIcon } from './icons';
import { useBump } from './use-store';
import './backup-fields.css';

/**
 * Backup servers of an Xtream login, shared by the add screen and the edit window (Android
 * `AddPlaylistScreen.kt`: `BackupFields`, `HostHealthLine`, `BACKUP_HINT`, `backupsValid`).
 */

/** Explanation under the backup fields (Add playlist and the edit window). */
export const BACKUP_HINT =
  'Fällt der Server aus, wechselt die App von selbst zu einem Backup-Server. Anbieter nennen sie oft als weitere Server- oder DNS-Adressen; Benutzername und Passwort bleiben gleich.';
export const BACKUP_INVALID =
  'Backup-Server ungültig: Adresse wie http://server.tld:8080 eingeben.';

/** Empty fields are allowed; filled ones must be a valid server address. */
export const backupsValid = (b: readonly string[]): boolean =>
  b.every((s) => s.trim() === '' || HostFailoverLogic.normalize(s) !== null);

/** Editable backup servers, with at least one (empty) field. */
export const backupList = (saved: readonly string[]): string[] =>
  saved.length > 0 ? [...saved] : [''];

/** Android `HostHealthLine`: "Reachable" or "Not reachable since …"; nothing while never used. */
export function HostHealthLine({ addr }: { addr: string }) {
  const bump = useBump();
  useEffect(() => onHealth(bump), []);
  const base = HostFailoverLogic.normalize(addr);
  const h = base === null ? null : health(base);
  if (!h) return null;
  const color = h.ok ? 'var(--c-accent2)' : 'var(--c-danger)';
  // Android `DateFormat.SHORT` date and time; written out, Chromium 53 has no `dateStyle`
  const at = new Date(h.at).toLocaleString(langCode(), {
    year: '2-digit',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <div class="host-health" style={{ color }}>
      <AppIcon icon={h.ok ? 'Check' : 'Close'} size={16} color={color} />
      <span>{tr(h.ok ? 'Erreichbar' : `Nicht erreichbar seit ${at}`)}</span>
    </div>
  );
}

/** Android `BackupFields`: one field per backup server, each with its state line. */
export function BackupFields({
  list,
  onChange,
}: {
  list: readonly string[];
  onChange: (list: string[]) => void;
}) {
  return (
    <>
      {list.map((b, i) => (
        <div key={i}>
          <Field
            value={b}
            onChange={(v) => onChange(list.map((x, k) => (k === i ? v : x)))}
            hint={`Backup-Server ${i + 1} (optional)`}
          />
          <HostHealthLine addr={b} />
        </div>
      ))}
    </>
  );
}
