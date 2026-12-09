import { useEffect, useState } from 'preact/hooks';
import { tr } from '../i18n';
import {
  LiveCard,
  LiveCardView,
  PosterCard,
  PosterCardView,
  type Kind,
  type PosterCardData,
} from './cards';
import {
  Badge,
  FilterPill,
  FocusButton,
  PillButton,
  QualityBadge,
  RatingBadge,
  SectionHeader,
  SkeletonBox,
  SmallPill,
  Spinner,
  Stack,
  StatusLine,
  StepRow,
} from './components';
import { DesignPreviewPanel } from './design-preview';
import { setFocus } from './focus';
import { AICONS, AppIcon, FICONS, FilterIcon, PICONS, PlayerIcon } from './icons';
import { LoadingOverlay } from './loading-overlay';
import { CardMenu, Dialog, DropdownPill, ToastHost, showToast, type MenuAction } from './overlays';
import { VirtualGrid } from './virtual-grid';
import './gallery-page.css';

/**
 * Dev-only component gallery (T-011 acceptance), at `index.html#components`:
 * every shared component, the design preview panel of the Android design page
 * (`DesignPreview.kt`), every icon, and a virtual grid of 20,000 cards for
 * the 60 fps check on the TV. Section titles are English developer text; the
 * component labels are real UI strings, so they show the translation.
 */

const KINDS: Kind[] = ['movie', 'series', 'live'];
const GRID_COUNT = 20_000;
const GRID_COLS = 6;
// Android's default poster card is 141 dp wide (LocalCardGrid).
const CARD_W = 240;

function demoPoster(i: number): PosterCardData {
  return {
    title: `Title ${i + 1}`,
    kind: KINDS[i % 3]!,
    subtitle: String(1990 + (i % 35)),
    rating: i % 4 === 0 ? 5 + (i % 50) / 10 : undefined,
    quality: i % 5 === 0 ? '4K' : i % 7 === 0 ? 'HD' : undefined,
    progress: i % 6 === 0 ? (i % 10) / 10 : undefined,
    watch: i % 9 === 0,
    dead: i % 13 === 0,
    posterHeight: 140,
  };
}

const MENU: MenuAction[] = [
  { label: 'Zu Favoriten', icon: 'Star', run: () => showToast(tr('Zu Favoriten')) },
  { label: 'Nach oben', icon: 'Up', run: () => showToast(tr('Nach oben')) },
  { label: 'Neue Senderliste …', icon: 'Plus', run: () => showToast(tr('Neue Senderliste …')) },
];

const SORTS = ['Neu hinzugefügt', 'Beliebtheit', 'Jahr: neueste zuerst'];

export function GalleryPage() {
  const [sort, setSort] = useState(0);
  const [step, setStep] = useState(3);
  const [status, setStatus] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const [loading, setLoading] = useState(false);
  const [bytes, setBytes] = useState(0);
  const [gridMenu, setGridMenu] = useState<HTMLElement | null>(null);
  useEffect(() => setFocus('g-first'), []);

  return (
    <div class="gallery">
      <div class="gallery__preview">
        <DesignPreviewPanel />
      </div>
      <h1 class="gallery__h1">Components</h1>

      <h2 class="gallery__h2">Buttons</h2>
      <Stack gap={16} row>
        <PillButton
          focusKey="g-first"
          label="Abspielen"
          icon="Play"
          light
          onOk={() => showToast(tr('Abspielen'))}
        />
        <PillButton label="Meine Liste" icon="Plus" onOk={() => showToast(tr('Meine Liste'))} />
        <SmallPill
          label="Alle anzeigen"
          trailing="Right"
          onOk={() => showToast(tr('Alle anzeigen'))}
        />
        <FocusButton label="Speichern" primary onOk={() => showToast(tr('Speichern'))} />
        <FocusButton label="Abbrechen" compact onOk={() => showToast(tr('Abbrechen'))} />
      </Stack>

      <h2 class="gallery__h2">Badges and header</h2>
      <Stack gap={12} row>
        <Badge label="LIVE" />
        <RatingBadge rating={7.6} />
        <QualityBadge quality="4K" />
        <QualityBadge quality="HD" />
        <Badge label="Liste" bg={0xaa000000} fg={0xff86efac} icon="Check" />
        <Badge label="Gestört" bg={0xaa000000} fg={0xffffd166} icon="Warning" />
      </Stack>
      <SectionHeader title="Neu" />

      <h2 class="gallery__h2">Filters, dropdown, steps</h2>
      <Stack gap={12} row>
        <FilterPill label="Alle" active onOk={() => showToast(tr('Alle'))} />
        <FilterPill label="" icon="Grid" active={false} onOk={() => showToast('Grid')} />
        <DropdownPill
          label="Sortierung"
          value={SORTS[sort]!}
          options={SORTS}
          selected={sort}
          onPick={setSort}
        />
        <DropdownPill
          label="Genre"
          value={SORTS[sort]!}
          options={SORTS}
          selected={sort}
          icon="Genre"
          active
          onPick={setSort}
        />
        <StepRow
          label="Schriftgröße"
          value={String(step)}
          onMinus={() => setStep(step - 1)}
          onPlus={() => setStep(step + 1)}
        />
      </Stack>

      <h2 class="gallery__h2">Feedback and overlays</h2>
      <Stack gap={16} row>
        <Spinner size={32} color="var(--c-accent2)" />
        <SkeletonBox style={{ width: 200, height: 40 }} />
        <SmallPill raw label="Status" onOk={() => setStatus(status ? null : 'Gespeichert')} />
        <SmallPill
          raw
          label="Toast"
          onOk={() => showToast(tr('Noch einmal Zurück drücken zum Beenden'))}
        />
        <SmallPill raw label="Dialog" onOk={() => setDialog(true)} />
        <SmallPill
          raw
          label="Loading"
          onOk={() => {
            setBytes(0);
            setLoading(true);
          }}
        />
        <StatusLine message={status} />
      </Stack>

      <h2 class="gallery__h2">Cards (long OK or Menu opens the card menu)</h2>
      <Stack gap={24} row class="gallery__cards">
        {[0, 1, 2].map((i) => (
          <div style={{ width: CARD_W }}>
            <PosterCard data={demoPoster(i)} menu={MENU} onOk={() => showToast(`Title ${i + 1}`)} />
          </div>
        ))}
        <div style={{ width: 260 }}>
          <LiveCard
            data={{ title: 'Das Erste HD', group: 'Deutschland', fav: true }}
            onLong={() => showToast(tr('Aus Favoriten entfernt'))}
            onOk={() => showToast('Das Erste HD')}
          />
        </div>
        <div style={{ width: 260 }}>
          <LiveCard
            data={{ title: 'arte', group: 'Kultur', quality: 'HD', dead: true }}
            menu={MENU}
            onOk={() => showToast('arte')}
          />
        </div>
      </Stack>

      <h2 class="gallery__h2">Icons ({AICONS.length + FICONS.length + PICONS.length})</h2>
      <div class="gallery__icons">
        {AICONS.map((n) => (
          <span class="gallery__icon">
            <AppIcon icon={n} size={24} />
            <span>{n}</span>
          </span>
        ))}
        {FICONS.map((n) => (
          <span class="gallery__icon">
            <FilterIcon icon={n} size={24} />
            <span>F.{n}</span>
          </span>
        ))}
        {PICONS.map((n) => (
          <span class="gallery__icon">
            <PlayerIcon icon={n} size={24} />
            <span>P.{n}</span>
          </span>
        ))}
      </div>

      <h2 class="gallery__h2">Virtual row (60 channels)</h2>
      <VirtualGrid
        row
        count={60}
        cellWidth={300}
        cellHeight={320}
        class="gallery__row"
        pad={24}
        render={(i, f) => (
          <div style={{ width: 280 }}>
            <LiveCardView
              data={{ title: `Channel ${i + 1}`, group: 'Group', fav: i % 4 === 0 }}
              focused={f}
            />
          </div>
        )}
        onOk={(i) => showToast(`Channel ${i + 1}`)}
      />

      <h2 class="gallery__h2">Virtual grid ({GRID_COUNT.toLocaleString()} posters)</h2>
      <VirtualGrid
        count={GRID_COUNT}
        cols={GRID_COLS}
        cellWidth={CARD_W + 30}
        cellHeight={380}
        class="gallery__grid"
        pad={24}
        render={(i, f) => (
          <div style={{ width: CARD_W }}>
            <PosterCardView data={demoPoster(i)} focused={f} />
          </div>
        )}
        onOk={(i) => showToast(`Title ${i + 1}`)}
        onLongOk={(_, card) => setGridMenu(card)}
        onMenu={(_, card) => setGridMenu(card)}
      />

      {gridMenu && <CardMenu actions={MENU} anchor={gridMenu} onClose={() => setGridMenu(null)} />}
      {dialog && (
        <Dialog
          title="Alle Einstellungen zurücksetzen?"
          initialFocus="dlg-cancel"
          onClose={() => setDialog(false)}
        >
          <p class="gallery__dialog-text">
            {tr(
              'Alle Einstellungen gehen auf die Standardwerte zurück. Playlists, Favoriten, Verlauf und Fortsetzen-Positionen bleiben erhalten. Das lässt sich nicht rückgängig machen.',
            )}
          </p>
          <Stack gap={12} row>
            <PillButton
              focusKey="dlg-cancel"
              label="Abbrechen"
              light
              onOk={() => setDialog(false)}
            />
            <PillButton label="Zurücksetzen" onOk={() => setDialog(false)} />
          </Stack>
        </Dialog>
      )}
      {loading && (
        <LoadingOverlay
          phase="Playlist wird heruntergeladen …"
          bytesRead={bytes}
          totalBytes={bytes > 0 ? 50_000_000 : 0}
          done={false}
          slowHint={bytes > 0}
          onChooseLanguages={() => setBytes(bytes + 12_345_678)}
          onCloseHint={() => setBytes(0)}
          onCancel={() => setLoading(false)}
        />
      )}
      {loading && bytes === 0 && <LoadingKick onKick={() => setBytes(4_200_000)} />}
      <ToastHost />
    </div>
  );
}

/** After 2 s of unknown size, the demo overlay "learns" the size and shows the slow hint. */
function LoadingKick({ onKick }: { onKick: () => void }) {
  useEffect(() => {
    const t = setTimeout(onKick, 2000);
    return () => clearTimeout(t);
  }, []);
  return null;
}
