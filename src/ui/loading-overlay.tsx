import { useEffect, useState } from 'preact/hooks';
import { langCode, tr } from '../i18n';
import { useBack } from './back';
import { BrandMark } from './brand';
import { lerp, opaque, withAlpha } from './color';
import { FocusButton, Stack, argb, dp, sp } from './components';
import { FocusContext, useFocusTrap, useFocusable } from './focus';
import { Look } from './look';

/**
 * Loading screen while a playlist is added, ported from the Android
 * `LoadingOverlay.kt` (`PlaylistLoadingOverlay`, `SlowHint`), 1.4.8 `f4a0360`.
 * Calm on purpose: the logo fades in and breathes, a fine line shows the
 * progress (exact when the size is known, else a soft streak), still with
 * motion off. Back once shows a hint, twice within 3 s cancels.
 *
 * It only shows what it is given. The playlist store (T-019) feeds the bytes
 * and phase and decides when the quote and the slow hint appear (Android
 * `LoadFun`); the language picker of very large playlists (`LangPicker`)
 * comes with it.
 */

export interface LoadingOverlayProps {
  /** Current step, a German key (Android `PlaylistStore.phase`). */
  phase: string;
  bytesRead: number;
  /** Size from the server, 0 = unknown. */
  totalBytes: number;
  /** Download finished (parsing may still run). */
  done: boolean;
  /** Second Back within 3 s. */
  onCancel: () => void;
  /** Quote or saying for a long load, and its author (Android `LoadFun.line`). */
  quote?: [string, string | null] | null;
  /** The user asked for the language choice; it opens after the download. */
  askRequested?: boolean;
  /** Show the hint after 15 minutes (Android `LoadFun.stage >= 3`, until closed). */
  slowHint?: boolean;
  onChooseLanguages?: () => void;
  onCloseHint?: () => void;
}

const BACK_WINDOW_MS = 3000;

/** Android `mb`: "512 KB" below 1 MiB, else "12.3 MB" in the device's number format. */
function mb(b: number): string {
  if (b < 1_048_576) return `${Math.floor(b / 1024)} KB`;
  return `${(b / 1_048_576).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
}

export function LoadingOverlay(p: LoadingOverlayProps) {
  const moving = Look.motion > 0;
  const [lastBack, setLastBack] = useState(0);
  const hint = lastBack > 0;
  // Holds focus so the arrows do not page invisibly in the screen behind.
  const { ref, focusKey } = useFocusable<HTMLDivElement>({
    focusKey: 'loading',
    onArrow: () => false,
    // The slow hint's buttons sit inside; arrows from them must not reach the screen behind either.
    isFocusBoundary: true,
  });
  useFocusTrap(focusKey);
  useBack(() => {
    const now = Date.now();
    if (now - lastBack < BACK_WINDOW_MS) p.onCancel();
    else setLastBack(now);
  });
  useEffect(() => {
    if (!lastBack) return;
    const t = setTimeout(() => setLastBack(0), BACK_WINDOW_MS);
    return () => clearTimeout(t);
  }, [lastBack]);

  const known = p.totalBytes > 0 || p.done;
  const frac = p.done
    ? 1
    : p.totalBytes > 0
      ? Math.min(Math.max(p.bytesRead / p.totalBytes, 0), 0.99)
      : 0;
  const bg = opaque(Look.bg);
  const vignette = `radial-gradient(circle 1500px at center, ${argb(lerp(bg, 0xffffffff, 0.035))}, ${argb(lerp(bg, 0xff000000, 0.45))})`;
  const muted = 'rgba(160, 166, 184, 0.8)';

  return (
    <FocusContext.Provider value={focusKey}>
      <div ref={ref} class="loading" style={{ background: vignette }}>
        <div class={moving ? 'loading__col loading__col--enter' : 'loading__col'}>
          <BrandMark class={moving ? 'loading__mark loading__mark--breathe' : 'loading__mark'} />
          <p class="loading__title">{tr('Playlist wird geladen')}</p>
          <p class="loading__phase">{tr(p.phase)}</p>
          <div class="loading__bar">
            {known ? (
              <span class="loading__fill" style={{ width: `${frac * 100}%` }} />
            ) : (
              <span
                class={moving ? 'loading__streak loading__streak--moving' : 'loading__streak'}
              />
            )}
          </div>
          <div class="loading__nums" style={{ color: muted }}>
            <span>{p.bytesRead > 0 ? mb(p.bytesRead) : ''}</span>
            <span>{known ? `${Math.floor(frac * 100)} %` : ''}</span>
          </div>
          {p.quote && (
            <div class="loading__quote">
              <p class="loading__quote-text">“{p.quote[0]}”</p>
              {p.quote[1] && (
                <p class="loading__quote-author" style={{ color: muted }}>
                  — {p.quote[1]}
                </p>
              )}
            </div>
          )}
          {p.askRequested && (
            <p class="loading__ask">
              {tr('Die Sprachauswahl erscheint, sobald der Download fertig ist.')}
            </p>
          )}
          {p.slowHint && <SlowHint onChoose={p.onChooseLanguages} onClose={p.onCloseHint} />}
          <p class={hint ? 'loading__foot loading__foot--hint' : 'loading__foot'}>
            {tr(
              hint
                ? 'Noch einmal Zurück drücken zum Abbrechen'
                : 'Deine Angaben sind gespeichert – bei einer Unterbrechung geht es beim nächsten Start weiter.',
            )}
          </p>
        </div>
      </div>
    </FocusContext.Provider>
  );
}

/** Android `SlowHint`: first in English, below it in the app's language (unless English). */
function SlowHint({ onChoose, onClose }: { onChoose?: () => void; onClose?: () => void }) {
  const first = 'slow-hint-choose';
  const { ref, focusKey } = useFocusable<HTMLDivElement>({
    focusKey: 'slow-hint',
    preferredChildFocusKey: first,
  });
  // Focus on "Choose languages"; back to the overlay when the hint closes.
  useFocusTrap(focusKey);
  const english = langCode() === 'en';
  return (
    <FocusContext.Provider value={focusKey}>
      <div
        ref={ref}
        class="slow-hint"
        style={{ borderColor: argb(withAlpha(opaque(Look.accent2), 0.6)) }}
      >
        <Stack gap={8}>
          <p class="slow-hint__title" style={{ fontSize: sp(18) }}>
            {tr('Das dauert gerade sehr lange.')}
          </p>
          <p style={{ fontSize: sp(15) }}>
            {tr(
              'Sehr große Playlists brauchen lange. Mit der Sprachauswahl lädst du nur die Titel, die du wirklich brauchst.',
            )}
          </p>
          {!english && (
            <p class="slow-hint__local" style={{ fontSize: sp(14) }}>
              {tr(
                'Das dauert ungewöhnlich lange. Mit der Sprachauswahl lädst du nur die Titel, die du wirklich brauchst.',
              )}
            </p>
          )}
          <div style={{ paddingTop: dp(6) }}>
            <Stack gap={12} row>
              <FocusButton
                focusKey={first}
                label="Sprachen wählen"
                primary
                onOk={() => onChoose?.()}
              />
              <FocusButton label="Weiter warten" onOk={() => onClose?.()} />
            </Stack>
          </div>
        </Stack>
      </div>
    </FocusContext.Provider>
  );
}
