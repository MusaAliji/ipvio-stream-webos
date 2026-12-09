import { useRef, useState } from 'preact/hooks';
import { javaHashCode } from '../data/java-hash';
import { tr } from '../i18n';
import { initialsOf } from '../logic/card-logic';
import { lerp, opaque, withAlpha } from './color';
import {
  Badge,
  QualityBadge,
  RatingBadge,
  argb,
  dp,
  dpx,
  rgb,
  scaleOf,
  spx,
  type Actions,
} from './components';
import { useFocusable } from './focus';
import { AppIcon, type AIcon } from './icons';
import { Look } from './look';
import { CardMenu, type MenuAction } from './overlays';
import { DS } from './tokens';

/**
 * Poster and channel cards, ported from the Android `Components.kt`
 * (`PosterCard`, `LiveCard`) and `Visuals.kt` (`ArtPlaceholder`).
 *
 * The cards only show what they are given: metadata (TMDB poster, rating),
 * the watch list, favourites, broken links and quality come from the screens
 * once those stores are ported (T-029, T-030, T-033, T-035). Each card has a
 * `…View` that draws it for a given focus state, used by the virtual grid,
 * and a focusable wrapper for normal rows.
 */

export type Kind = 'live' | 'movie' | 'series';

const PALETTE = [0xff7c5cff, 0xff00b8ae, 0xffe0566b, 0xffe59a2f, 0xff3f8ee8, 0xffa855f7];

/** Android `colorFor`: a colour per title, stable across devices (Java `String.hashCode`). */
export const colorFor = (title: string): number =>
  PALETTE[(javaHashCode(title) & 0x7fffffff) % PALETTE.length]!;

/** Android `kindLabel` (German key). */
const KIND_LABEL: Record<Kind, string> = { live: 'LIVE', movie: 'FILM', series: 'SERIE' };
const KIND_ICON: Record<Kind, AIcon> = { live: 'Live', movie: 'Play', series: 'Layers' };

/** Android `ArtPlaceholder`: gradient from the title colour, big initials, kind icon and title; lies under the image. */
export function ArtPlaceholder({
  title,
  kind,
  showTitle = true,
}: {
  title: string;
  kind: Kind;
  showTitle?: boolean;
}) {
  const base = colorFor(title);
  const bg = opaque(Look.bg);
  const g = [lerp(base, 0xff000000, 0.15), lerp(bg, base, 0.22), bg].map(argb).join(', ');
  return (
    <div class="art-placeholder" style={{ background: `linear-gradient(to bottom right, ${g})` }}>
      <span class="art-placeholder__initials" style={{ fontSize: spx(54) }}>
        {initialsOf(title)}
      </span>
      <span class="art-placeholder__kind" style={{ top: dpx(10), right: dpx(10) }}>
        <AppIcon icon={KIND_ICON[kind]} color="rgba(255, 255, 255, 0.55)" size={dpx(20)} />
      </span>
      {showTitle && (
        <span class="art-placeholder__title" style={{ fontSize: spx(16), padding: dpx(12) }}>
          {title}
        </span>
      )}
    </div>
  );
}

/** Network artwork; hidden when it fails, so the placeholder below shows (Android `ArtImage`). Key it by `src`: a reused cell must not keep a failed image hidden. */
function Art({ src, fit }: { src: string; fit: 'cover' | 'contain' }) {
  return (
    <img
      class={fit === 'cover' ? 'art art--cover' : 'art art--contain'}
      src={src}
      alt=""
      onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = 'none')}
    />
  );
}

export interface PosterCardData {
  title: string;
  kind: Kind;
  /** Poster (movies, series) or logo (channels). */
  image?: string;
  /** Second line, shown as given: year, group, or seasons already translated (Android derives it from the item). */
  subtitle?: string;
  /** Watched part 0..1, as a bar at the bottom. */
  progress?: number;
  quality?: string;
  rating?: number;
  /** Broken link (Android `DeadLinks`): a warning badge instead of the kind. */
  dead?: boolean;
  /** On the watch list (Android `Library.isWatch`). */
  watch?: boolean;
  titleLines?: number;
  /** Fixed poster height in dp instead of 2:3. */
  posterHeight?: number;
}

/** Android `PosterCard`, drawn for a focus state. */
export function PosterCardView({ data: d, focused }: { data: PosterCardData; focused: boolean }) {
  const live = d.kind === 'live';
  const tint = argb(withAlpha(colorFor(d.title), 0.75));
  return (
    <div class="poster-card" style={{ transform: scaleOf(focused, 1.08) }}>
      <div
        class={focused ? 'poster-card__art focus-ring' : 'poster-card__art'}
        style={{
          background: `linear-gradient(to bottom right, ${tint}, ${rgb(Look.surf2)})`,
          ...(d.posterHeight ? { height: dp(d.posterHeight) } : { paddingTop: '150%' }),
        }}
      >
        {!(live && d.image) && <ArtPlaceholder title={d.title} kind={d.kind} />}
        {d.image && (
          <div class="fill" style={live ? { padding: dp(20) } : undefined}>
            <Art key={d.image} src={d.image} fit={live ? 'contain' : 'cover'} />
          </div>
        )}
        <span class="corner corner--ts">
          {d.kind !== 'series' && d.dead ? (
            <Badge label="Gestört" bg={DS.Scrim} fg={DS.Gold} icon="Warning" />
          ) : (
            <Badge label={KIND_LABEL[d.kind]} bg={DS.Scrim} />
          )}
        </span>
        {d.quality && (
          <span class="corner corner--te">
            <QualityBadge quality={d.quality} />
          </span>
        )}
        {d.rating !== undefined && (
          <span class="corner corner--be">
            <RatingBadge rating={d.rating} />
          </span>
        )}
        {d.watch && (
          <span class="corner corner--bs">
            <Badge label="Liste" bg={DS.Scrim} fg={opaque(Look.accent2)} icon="Check" />
          </span>
        )}
        {d.progress !== undefined && (
          <span class="progress">
            <span class="progress__fill" style={{ width: `${Math.round(d.progress * 100)}%` }} />
          </span>
        )}
      </div>
      <span class="card-title" style={{ WebkitLineClamp: d.titleLines ?? 1 }}>
        {d.title}
      </span>
      <span class="card-sub ellipsis">{d.subtitle}</span>
    </div>
  );
}

export interface LiveCardData {
  title: string;
  group: string;
  logo?: string;
  fav?: boolean;
  quality?: string;
  dead?: boolean;
}

/** Android `LiveCard`, drawn for a focus state. */
export function LiveCardView({ data: d, focused }: { data: LiveCardData; focused: boolean }) {
  const tint = argb(withAlpha(colorFor(d.title), 0.8));
  return (
    <div
      class={focused ? 'live-card focus-ring' : 'live-card'}
      style={{ transform: scaleOf(focused, 1.08) }}
    >
      <div
        class="live-card__art"
        style={{ background: `linear-gradient(to bottom right, ${tint}, ${rgb(Look.surf2)})` }}
      >
        {d.logo ? (
          <div class="fill" style={{ padding: dp(20) }}>
            <Art key={d.logo} src={d.logo} fit="contain" />
          </div>
        ) : (
          <span class="live-card__initials">{d.title.slice(0, 2).toUpperCase()}</span>
        )}
        <span class="live-card__live">{tr('LIVE')}</span>
        {d.fav ? (
          <span class="corner corner--te" style={{ margin: dp(10) }}>
            <AppIcon icon="Star" color="var(--c-gold)" size={20} />
          </span>
        ) : (
          d.quality && (
            <span class="corner corner--te">
              <QualityBadge quality={d.quality} />
            </span>
          )
        )}
        {d.dead && (
          <span class="corner corner--be">
            <AppIcon icon="Warning" color="var(--c-gold)" size={20} />
          </span>
        )}
      </div>
      <div class="live-card__text">
        <span class="card-title ellipsis">{d.title}</span>
        <span class="card-sub ellipsis">{d.group}</span>
      </div>
    </div>
  );
}

/** Card actions: OK, and what a long OK or the Menu key does. */
interface CardActions extends Pick<Actions, 'onOk' | 'focusKey'> {
  /** Entries of the card's context menu (Android `menuKeys`). */
  menu?: MenuAction[];
  /** One action instead of a menu, e.g. toggle the favourite (Android `favKeys`). */
  onLong?: () => void;
}

/** Without `menu` or `onLong` a long OK is a normal OK. */
function useCard(actions: CardActions) {
  const [menuOpen, setMenuOpen] = useState(false);
  const open = actions.onLong ?? (actions.menu ? () => setMenuOpen(true) : undefined);
  const { ref, focused } = useFocusable<HTMLDivElement>({
    focusKey: actions.focusKey,
    onOk: actions.onOk,
    onLongOk: open,
    onMenu: open,
  });
  const anchor = useRef<HTMLDivElement | null>(null);
  const menu = menuOpen && actions.menu && (
    <CardMenu actions={actions.menu} anchor={anchor.current} onClose={() => setMenuOpen(false)} />
  );
  const bind = (el: HTMLDivElement | null) => {
    ref.current = el;
    anchor.current = el;
  };
  return { bind, focused, menu };
}

/** Focusable `PosterCard`. */
export function PosterCard({ data, ...actions }: CardActions & { data: PosterCardData }) {
  const { bind, focused, menu } = useCard(actions);
  return (
    <div ref={bind} class="card-slot">
      <PosterCardView data={data} focused={focused} />
      {menu}
    </div>
  );
}

/** Focusable `LiveCard`. Android: long OK toggles the favourite unless the row gives its own action (`onLong`). */
export function LiveCard({ data, ...actions }: CardActions & { data: LiveCardData }) {
  const { bind, focused, menu } = useCard(actions);
  return (
    <div ref={bind} class="card-slot">
      <LiveCardView data={data} focused={focused} />
      {menu}
    </div>
  );
}
