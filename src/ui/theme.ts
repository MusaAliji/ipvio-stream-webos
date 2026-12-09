/**
 * Builds the CSS custom properties that carry the design tokens, so a theme or
 * scale change is one write to the document root and the whole app follows
 * (T-005: "expose everything as CSS variables so themes switch at runtime").
 * [buildThemeVars] reads the live `Look` but has no DOM access, and is tested
 * in `theme.test.ts`; [applyTheme] is the only part that touches the DOM.
 */

import { opaque, toCss } from './color';
import { fontStack } from './fonts';
import { Look } from './look';
import { DS, Muted, PT, Tok, rowFocus } from './tokens';
import { SCREEN_HEIGHT, SCREEN_WIDTH, dp, dpx, fitInset, sp } from './scale';

export interface ThemeOptions {
  /** Display-size setting index; defaults to the live `Look.uiScale`. */
  uiScale?: number;
  /** Text-size setting index (General.textScaleIdx); 1 = Normal. */
  textScaleIdx?: number;
  /** Font choice index (General.fontIdx); 0 = Outfit. */
  fontIdx?: number;
  /** "Adjust screen" inset per side in percent (General.fitX / fitY); 0 = none. */
  fitX?: number;
  fitY?: number;
}

/** A CSS length in px, trimmed to 3 decimals. */
const px = (v: number): string => `${Number(v.toFixed(3))}px`;

/**
 * The full set of CSS custom properties for the current theme and scale.
 * Colours read from `Look`/`Tok`/`DS`/`PT`; sizes are converted from Android
 * units to CSS px with the two scale settings applied.
 */
export function buildThemeVars(opts: ThemeOptions = {}): Record<string, string> {
  const ui = opts.uiScale ?? Look.uiScale;
  const text = opts.textScaleIdx ?? 1;
  const font = opts.fontIdx ?? 0;
  const fitX = opts.fitX ?? 0;
  const col = (rgb: number): string => toCss(opaque(rgb));

  return {
    // --- Colours from the chosen design ---
    '--c-bg': col(Look.bg),
    '--c-surf': col(Look.surf),
    '--c-surf2': col(Look.surf2),
    '--c-accent1': col(Look.accent1),
    '--c-accent2': col(Look.accent2),
    '--c-on-accent': col(Look.onAccent),
    '--c-card': toCss(Tok.Card),
    '--c-card-focus': toCss(Tok.CardFocus),
    '--c-glass': toCss(Tok.Glass),
    '--c-glass-strong': toCss(Tok.GlassStrong),
    '--c-row-focus': toCss(rowFocus()),

    // --- Neutral colours (same in every design) ---
    '--c-muted': toCss(Muted),
    '--c-text-hi': toCss(Tok.TextHi),
    '--c-text-mid': toCss(Tok.TextMid),
    '--c-text-low': toCss(Tok.TextLow),
    '--c-text-soft': toCss(DS.TextSoft),
    '--c-line': toCss(Tok.Line),
    '--c-lift': toCss(Tok.Lift),
    '--c-overlay1': toCss(DS.Overlay1),
    '--c-overlay2': toCss(DS.Overlay2),
    '--c-overlay3': toCss(DS.Overlay3),
    '--c-overlay4': toCss(DS.Overlay4),
    '--c-hairline': toCss(DS.Hairline),
    '--c-scrim': toCss(DS.Scrim),
    '--c-danger': toCss(DS.Danger),
    '--c-gold': toCss(DS.Gold),
    '--c-focus-fill': toCss(DS.FocusFill),
    '--c-focus-ink': toCss(DS.FocusInk),

    // --- Player colours ---
    '--pt-t2': toCss(PT.T2),
    '--pt-live': toCss(PT.Live),
    '--pt-ink': toCss(PT.Ink),
    '--pt-ink-soft': toCss(PT.InkSoft),
    '--pt-panel-bg': toCss(PT.PanelBg),
    '--pt-panel-border': toCss(PT.PanelBorder),
    '--pt-btn-bg': toCss(PT.BtnBg),
    '--pt-track': toCss(PT.Track),
    '--pt-buffered': toCss(PT.Buffered),
    '--pt-scrim-top': toCss(PT.ScrimTop),
    '--pt-scrim-bottom': toCss(PT.ScrimBottom),

    // --- Units, for component CSS as calc(N * var(--dp)) ---
    '--dp': px(dp(1, ui)),
    '--sp': px(sp(1, ui, text)),
    '--dpx': px(dpx(1, fitX)),

    // --- Spacing, radii, borders (dp -> px, scaled by display size) ---
    '--space-xs': px(dp(DS.SpaceXs, ui)),
    '--page-x': px(dp(DS.PageX, ui)),
    '--page-y': px(dp(DS.PageY, ui)),
    '--radius-xs': px(dp(DS.RadiusXs, ui)),
    '--radius-s': px(dp(DS.RadiusS, ui)),
    '--radius-m': px(dp(DS.RadiusM, ui)),
    '--radius-l': px(dp(DS.RadiusL, ui)),
    '--radius-xl': px(dp(DS.RadiusXl, ui)),
    '--border': px(dp(DS.Border, ui)),
    '--focus-border': px(dp(DS.FocusBorder, ui)),

    // --- "Adjust screen" inset around the main layout (not the player) ---
    '--fit-x': px(fitInset(fitX, SCREEN_WIDTH)),
    '--fit-y': px(fitInset(opts.fitY ?? 0, SCREEN_HEIGHT)),

    // --- Sidebar (design px -> px, independent of display size) ---
    '--sidebar-collapsed': px(dpx(DS.SidebarCollapsed, fitX)),
    '--sidebar-open': px(dpx(DS.SidebarOpen, fitX)),

    // --- Font sizes (sp -> px, scaled by display size and text size) ---
    '--text-caption': px(sp(DS.TextCaption, ui, text)),
    '--text-small': px(sp(DS.TextSmall, ui, text)),
    '--text-body': px(sp(DS.TextBody, ui, text)),
    '--text-lead': px(sp(DS.TextLead, ui, text)),

    // --- Player sizes (dp -> px) ---
    '--pt-margin-x': px(dp(PT.MarginX, ui)),
    '--pt-margin-y': px(dp(PT.MarginY, ui)),
    '--pt-btn-size': px(dp(PT.BtnSize, ui)),
    '--pt-btn-primary': px(dp(PT.BtnPrimary, ui)),
    '--pt-btn-gap': px(dp(PT.BtnGap, ui)),
    '--pt-panel-radius': px(dp(PT.PanelRadius, ui)),
    '--pt-row-height': px(dp(PT.RowHeight, ui)),
    '--pt-row-gap': px(dp(PT.RowGap, ui)),

    // --- Font family of the choice ---
    '--font-family': fontStack(font),
  };
}

/** Writes the theme's CSS variables onto `:root`. */
export function applyTheme(opts: ThemeOptions = {}): void {
  const vars = buildThemeVars(opts);
  const root = document.documentElement;
  for (const name in vars) root.style.setProperty(name, vars[name]!);
}
