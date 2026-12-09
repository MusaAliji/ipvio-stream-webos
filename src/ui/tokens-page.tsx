import { hexOf } from './theme-math';
import { ACCENTS, BGS, Look } from './look';
import { DS } from './tokens';
import './tokens-page.css';

/**
 * Dev-only token preview (T-005 acceptance): shows the default IPVIO design -
 * brand green #4ADE80 on navy #0B0F19 - plus the spacing, radii and type
 * tokens, all through the CSS variables from `theme.ts`. Reached at
 * `index.html#tokens`; not part of the shipped app shell (that is T-010).
 * Its labels are English developer text, not UI strings, so they do not come
 * from the dictionaries (CLAUDE.md section 4).
 */

const SPACES: [string, string][] = [
  ['SpaceXs', '--space-xs'],
  ['PageY', '--page-y'],
  ['PageX', '--page-x'],
];

const RADII: [string, string][] = [
  ['Xs', '--radius-xs'],
  ['S', '--radius-s'],
  ['M', '--radius-m'],
  ['L', '--radius-l'],
  ['Xl', '--radius-xl'],
];

const TYPE: [string, string][] = [
  ['Caption', '--text-caption'],
  ['Small', '--text-small'],
  ['Body', '--text-body'],
  ['Lead', '--text-lead'],
];

export function TokenPage() {
  return (
    <div class="tok">
      <h1 class="tok__h1">Design tokens</h1>
      <p class="tok__sub">
        IPVIO default: green {hexOf(Look.accent1)} on navy {hexOf(Look.bg)}
      </p>

      <h2 class="tok__h2">Accent presets</h2>
      <div class="tok__row">
        {ACCENTS.map((a) => (
          <div class="tok__swatch" style={{ background: hexOf(a.fill) }}>
            <span class="tok__swatch-hi" style={{ background: hexOf(a.highlight) }} />
            <span class="tok__swatch-name">{a.name}</span>
          </div>
        ))}
      </div>

      <h2 class="tok__h2">Backgrounds</h2>
      <div class="tok__row">
        {BGS.map((b) => (
          <div class="tok__bg" style={{ background: hexOf(b.bg) }}>
            <span class="tok__bg-surf" style={{ background: hexOf(b.surf) }} />
            <span class="tok__bg-surf" style={{ background: hexOf(b.surf2) }} />
            <span class="tok__swatch-name">{b.name}</span>
          </div>
        ))}
      </div>

      <h2 class="tok__h2">Surfaces &amp; focus</h2>
      <div class="tok__row">
        <div class="tok__card">Card</div>
        <div class="tok__card tok__card--focus">Card focus (border {DS.FocusBorder} dp)</div>
        <button class="tok__btn">Button</button>
        <button class="tok__btn tok__btn--focus">Button focus</button>
      </div>

      <h2 class="tok__h2">Spacing</h2>
      <div class="tok__bars">
        {SPACES.map(([name, varName]) => (
          <div class="tok__bar-line">
            <span class="tok__bar" style={{ width: `var(${varName})` }} />
            <span class="tok__bar-label">{name}</span>
          </div>
        ))}
      </div>

      <h2 class="tok__h2">Radii</h2>
      <div class="tok__row">
        {RADII.map(([name, varName]) => (
          <div class="tok__radius" style={{ borderRadius: `var(${varName})` }}>
            {name}
          </div>
        ))}
      </div>

      <h2 class="tok__h2">Type</h2>
      <div class="tok__bars">
        {TYPE.map(([name, varName]) => (
          <p class="tok__type" style={{ fontSize: `var(${varName})` }}>
            {name} - IPVIO Stream
          </p>
        ))}
      </div>
    </div>
  );
}
