import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { tr } from '../i18n';
import { opaque, toCss } from './color';
import { useFocusable, reveal, type FocusableOptions } from './focus';
import { AppIcon, FilterIcon, type AIcon, type FIcon } from './icons';
import { Look, focusScale } from './look';
import { kFor, typeSize } from './scale';
import { DS, buttonColors } from './tokens';
import './components.css';

/**
 * Shared widgets, ported from the Android `Ui.kt`, `Components.kt` and
 * `Dropdown.kt` (1.4.8, `f4a0360`). Sizes are Android dp/sp, written as
 * `calc(N * var(--dp))` so the display-size setting applies. Texts are German
 * keys translated with `tr`, unless `raw` (content such as titles), like the
 * Android `Text`.
 */

/** CSS colour of an `0xAARRGGBB` token. */
export const argb = toCss;
/** CSS colour of an `0xRRGGBB` design colour (`Look`). */
export const rgb = (c: number): string => toCss(opaque(c));
/** Android `dp` / `sp` / `dpx` as CSS lengths. */
export const dp = (v: number): string => `calc(${v} * var(--dp))`;
export const sp = (v: number): string => `calc(${v} * var(--sp))`;
export const dpx = (v: number): string => `calc(${v} * var(--dpx))`;
/**
 * Android `spx`: a design-pixel font size with the 3 m legibility floor.
 * shortcut: assumes no "Adjust screen" inset in `k`; pass it once T-051 ports that setting.
 */
export const spx = (v: number): string => sp(typeSize(v, kFor(Look.uiScale)));

/** Focus enlargement as a CSS transform (Compose `graphicsLayer` scale). */
export const scaleOf = (focused: boolean, target: number): string | undefined =>
  focused ? `scale(${focusScale(target)})` : undefined;

/** Translates a UI text unless it is content. */
export const text = (s: string, raw?: boolean): string => (raw ? s : tr(s));

/**
 * Brief give on confirming (Android `rememberPulse`): the element shrinks to
 * 93 % and springs back. Still when motion is off.
 */
function usePulse<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  const pulse = () => {
    const el = ref.current;
    if (!el || Look.motion === 0) return;
    el.classList.remove('pulse');
    void el.offsetWidth; // restart the animation
    el.classList.add('pulse');
  };
  return { ref, pulse };
}

/** Focus key and remote-key actions every focusable widget takes. */
export interface Actions extends Pick<FocusableOptions, 'focusKey' | 'onLongOk' | 'onMenu'> {
  onOk: () => void;
}

interface IconLabelProps {
  icon?: AIcon;
  label: string;
  /** Font size in sp. */
  size: number;
  iconSize: number;
  trailing?: AIcon;
  raw?: boolean;
  weight?: number;
}

/** Android `IconLabel`: icon, text and trailing icon in one row. */
export function IconLabel({
  icon,
  label,
  size,
  iconSize,
  trailing,
  raw,
  weight = 600,
}: IconLabelProps) {
  return (
    <span class="icon-label" style={{ fontSize: sp(size), fontWeight: weight }}>
      {icon && <AppIcon icon={icon} size={iconSize} />}
      {label !== '' && <span class="ellipsis">{text(label, raw)}</span>}
      {trailing && <AppIcon icon={trailing} size={iconSize} />}
    </span>
  );
}

interface PillProps extends Actions {
  label: string;
  /** Primary (tinted with colour 1). */
  light?: boolean;
  icon?: AIcon;
  trailing?: AIcon;
  raw?: boolean;
}

/** Android `PillButton`. */
export function PillButton({ label, light, icon, trailing, raw, onOk, ...keys }: PillProps) {
  const { ref: body, pulse } = usePulse<HTMLSpanElement>();
  const { ref, focused } = useFocusable<HTMLDivElement>({ ...keys, onOk: () => (pulse(), onOk()) });
  const c = buttonColors(focused, Boolean(light));
  return (
    <div ref={ref} class="pill" style={{ transform: scaleOf(focused, 1.07) }}>
      <span
        ref={body}
        class="pill__body pill__body--big"
        style={{ background: argb(c.bg), color: argb(c.text) }}
      >
        <IconLabel
          icon={icon}
          label={label}
          size={17}
          iconSize={18}
          trailing={trailing}
          raw={raw}
        />
      </span>
    </div>
  );
}

/** Android `SmallPill`. */
export function SmallPill({ label, icon, trailing, raw, onOk, ...keys }: Omit<PillProps, 'light'>) {
  const { ref: body, pulse } = usePulse<HTMLSpanElement>();
  const { ref, focused } = useFocusable<HTMLDivElement>({ ...keys, onOk: () => (pulse(), onOk()) });
  const c = buttonColors(focused, false);
  return (
    <div ref={ref} class="pill" style={{ transform: scaleOf(focused, 1.07) }}>
      <span
        ref={body}
        class="pill__body pill__body--small"
        style={{ background: argb(c.bg), color: argb(c.text) }}
      >
        <IconLabel
          icon={icon}
          label={label}
          size={DS.TextSmall}
          iconSize={15}
          trailing={trailing}
          raw={raw}
        />
      </span>
    </div>
  );
}

/** Android `FocusButton`. */
export function FocusButton({
  label,
  primary,
  compact,
  onOk,
  ...keys
}: Actions & { label: string; primary?: boolean; compact?: boolean }) {
  const { ref, focused } = useFocusable<HTMLDivElement>({ ...keys, onOk });
  const c = buttonColors(focused, Boolean(primary));
  return (
    <div
      ref={ref}
      class={compact ? 'focus-btn focus-btn--compact' : 'focus-btn'}
      style={{ transform: scaleOf(focused, 1.07), background: argb(c.bg), color: argb(c.text) }}
    >
      {tr(label)}
    </div>
  );
}

interface BadgeProps {
  label: string;
  /** `0xAARRGGBB`. */
  bg?: number;
  fg?: number;
  icon?: AIcon;
  iconTint?: number;
  raw?: boolean;
}

/** Android `Badge`. */
export function Badge({
  label,
  bg = 0x26ffffff,
  fg = 0xffffffff,
  icon,
  iconTint = fg,
  raw,
}: BadgeProps) {
  return (
    <span
      class={icon ? 'badge badge--icon' : 'badge'}
      style={{ background: argb(bg), color: argb(fg) }}
    >
      {icon && <AppIcon icon={icon} size={14} color={argb(iconTint)} />}
      {label !== '' && <span>{text(label, raw)}</span>}
    </span>
  );
}

/** Android `RatingBadge`: star and the rating with one decimal, in the device's number format. */
export function RatingBadge({ rating, bg = DS.Scrim }: { rating: number; bg?: number }) {
  const label = rating.toLocaleString(undefined, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return <Badge label={label} raw bg={bg} fg={DS.Gold} icon="Star" />;
}

/** Android `QualityBadge`: 4K in gold, the rest dark. */
export function QualityBadge({ quality }: { quality: string }) {
  const gold = quality === '4K';
  return (
    <Badge
      label={quality}
      raw
      bg={gold ? 0xffffb300 : 0xcc000000}
      fg={gold ? 0xff000000 : 0xffffffff}
    />
  );
}

/** Android `SectionHeader`. */
export function SectionHeader({ title, raw }: { title: string; raw?: boolean }) {
  return (
    <div class="section-header">
      <span class="section-header__bar" />
      <span class="section-header__title">{text(title, raw)}</span>
    </div>
  );
}

interface FilterPillProps extends Actions {
  label: string;
  active: boolean;
  icon?: FIcon;
  aicon?: AIcon;
  caret?: boolean;
  raw?: boolean;
}

/** Android `FilterPill` (`Dropdown.kt`). */
export function FilterPill({
  label,
  active,
  icon,
  aicon,
  caret,
  raw,
  onOk,
  ...keys
}: FilterPillProps) {
  const { ref, focused } = useFocusable<HTMLDivElement>({ ...keys, onOk });
  const bg = focused ? DS.FocusFill : active ? 0x4dffffff : 0x33ffffff;
  const border = focused ? DS.FocusFill : active ? 0xb3ffffff : 0x40ffffff;
  const ink = focused ? DS.FocusInk : 0xffffffff;
  return (
    <div
      ref={ref}
      class="filter-pill"
      style={{
        transform: scaleOf(focused, 1.06),
        background: argb(bg),
        borderColor: argb(border),
        color: argb(ink),
      }}
    >
      {icon && <FilterIcon icon={icon} size={20} />}
      {aicon && <AppIcon icon={aicon} size={17} />}
      {label !== '' && <span style={{ fontSize: spx(14.3) }}>{text(label, raw)}</span>}
      {caret && <AppIcon icon="Caret" size={16} />}
    </div>
  );
}

/** Android `OptionRow`: check mark for the selected entry, else its icon. */
export function OptionRow({
  label,
  selected,
  icon,
  raw,
  onOk,
  ...keys
}: Actions & { label: string; selected: boolean; icon?: AIcon; raw?: boolean }) {
  const { ref, focused } = useFocusable<HTMLDivElement>({ ...keys, onOk });
  return (
    <div ref={ref} class={focused ? 'option-row option-row--focused' : 'option-row'}>
      <span class="option-row__mark">
        {selected ? (
          <AppIcon icon="Check" size={18} color="var(--c-accent2)" />
        ) : (
          icon && (
            <AppIcon
              icon={icon}
              size={18}
              color={icon === 'Star' ? 'var(--c-gold)' : 'var(--c-muted)'}
            />
          )
        )}
      </span>
      <span class="ellipsis" style={{ fontWeight: selected ? 700 : 400 }}>
        {text(label, raw)}
      </span>
    </div>
  );
}

/** Android `StepButton`: round plus or minus; the sign is drawn so it sits exactly centred. */
export function StepButton({ plus, onOk, ...keys }: Actions & { plus: boolean }) {
  const { ref, focused } = useFocusable<HTMLDivElement>({ ...keys, onOk });
  const c = buttonColors(focused, false);
  return (
    <div
      ref={ref}
      class="step-btn"
      style={{ transform: scaleOf(focused, 1.1), background: argb(c.bg), color: argb(c.text) }}
    >
      <svg
        viewBox="0 0 16 16"
        style={{ width: dp(16), height: dp(16) }}
        stroke="currentColor"
        stroke-width={2.4}
        stroke-linecap="round"
      >
        <line x1={0} y1={8} x2={16} y2={8} />
        {plus && <line x1={8} y1={0} x2={8} y2={16} />}
      </svg>
    </div>
  );
}

/** Android `StepRow`: label, minus, value, plus. */
export function StepRow({
  label,
  value,
  onMinus,
  onPlus,
}: {
  label: string;
  value: string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <div class="step-row">
      <span class="step-row__label">{tr(label)}</span>
      <StepButton plus={false} onOk={onMinus} />
      <span class="step-row__value">{value}</span>
      <StepButton plus onOk={onPlus} />
    </div>
  );
}

/** Android `Spinner`: a faint ring with a turning arc; still when motion is off. */
export function Spinner({ color = 'currentColor', size = 24 }: { color?: string; size?: number }) {
  const w = 24 * 0.09;
  const r = (24 - w) / 2;
  return (
    <svg
      class={Look.motion > 0 ? 'spinner spinner--turning' : 'spinner'}
      viewBox="0 0 24 24"
      style={{ width: dp(size), height: dp(size), color }}
      fill="none"
      stroke="currentColor"
      stroke-width={w}
    >
      <circle cx={12} cy={12} r={r} stroke-opacity={0.18} />
      {/* -90 to +10 degrees: 100 degrees from 12 o'clock */}
      <path
        d={`M12 ${12 - r} A${r} ${r} 0 0 1 ${12 + r * Math.cos(Math.PI / 18)} ${12 + r * Math.sin(Math.PI / 18)}`}
        stroke-linecap="round"
      />
    </svg>
  );
}

/** Android `SkeletonBox` with `shimmerColor`: a grey placeholder that pulses gently; still when motion is off. */
export function SkeletonBox({ class: cls, style }: { class?: string; style?: JSX.CSSProperties }) {
  return (
    <div
      class={`skeleton ${Look.motion > 0 ? 'skeleton--pulsing' : ''} ${cls ?? ''}`}
      style={style}
    />
  );
}

/** Android `StatusLine`: a message below a settings page's buttons that scrolls itself into view. */
export function StatusLine({
  message,
  color = 'var(--c-accent2)',
  size = 16,
}: {
  message?: string | null;
  color?: string;
  size?: number;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (ref.current) reveal(ref.current);
  }, [message]);
  if (!message || message.trim() === '') return null;
  return (
    <p ref={ref} class="status-line" style={{ color, fontSize: sp(size) }}>
      {tr(message)}
    </p>
  );
}

/** A column with the Android `Arrangement.spacedBy` gap, in dp (no flex `gap` on Chromium 53). */
export function Stack({
  gap,
  row,
  children,
  class: cls,
}: {
  gap: number;
  row?: boolean;
  children: ComponentChildren;
  class?: string;
}) {
  return (
    <div
      class={`${row ? 'stack-row' : 'stack'} ${cls ?? ''}`}
      style={{ '--gap': dp(gap) } as JSX.CSSProperties}
    >
      {children}
    </div>
  );
}
