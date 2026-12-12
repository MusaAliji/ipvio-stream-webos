import { useEffect, useState } from 'preact/hooks';
import { agreePending, dismissPending, onPendingAsk } from '../data/tls-fallback';
import { tr } from '../i18n';
import { PillButton, Stack } from './components';
import { Dialog } from './overlays';

/**
 * Android `TlsConsentDialog.kt` (issue 69): asks once per host before a provider connection
 * is made without encryption, because its certificate does not match its address. Shown
 * while a host is pending; Cancel and Back send nothing over http. Mount once.
 */
export function TlsConsentDialog() {
  const [host, setHost] = useState<string | null>(null);
  useEffect(() => {
    onPendingAsk(setHost);
    return () => onPendingAsk(null);
  }, []);
  if (host === null) return null;
  // Android focuses no button on open; Cancel first here, so a stray OK never drops encryption.
  return (
    <Dialog
      title="Unverschlüsselte Verbindung?"
      width={720}
      initialFocus="tls-cancel"
      onClose={dismissPending}
    >
      <p class="tls-consent__text">
        {tr(
          'Das Zertifikat dieses Servers passt nicht zu seiner Adresse. Die Verbindung kann ohne Verschlüsselung fortgesetzt werden. Zugangsdaten und Inhalte können dann im Netzwerk mitgelesen werden.',
        )}
      </p>
      <p class="tls-consent__host">Server: {host}</p>
      <Stack gap={14} class="tls-consent__buttons">
        <PillButton label="Ohne Verschlüsselung verbinden" onOk={agreePending} />
        <PillButton focusKey="tls-cancel" label="Abbrechen" light onOk={dismissPending} />
      </Stack>
    </Dialog>
  );
}
