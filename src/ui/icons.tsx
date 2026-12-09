import type { JSX } from 'preact';

/**
 * Every Android icon as SVG, ported from `AppIcons.kt` (`AIcon`),
 * `FilterIcons.kt` (`FIcon`) and `PlayerIcons.kt` (`PIcon`), 1.4.8 `f4a0360`.
 * Android draws them on a 24x24 Canvas grid; the same coordinates, stroke
 * widths and caps are used here as a 24x24 viewBox. They take the CSS
 * `color` (currentColor), like the Compose `tint`. The sidebar's `MenuIcon`
 * belongs to the sidebar (T-027).
 */

type Svg = JSX.Element;

const n = (v: number): number => Number(v.toFixed(3));
const pts = (p: number[]): string => {
  let s = '';
  for (let i = 0; i < p.length; i += 2) s += `${i ? ' ' : ''}${n(p[i]!)},${n(p[i + 1]!)}`;
  return s;
};

/** Compose `drawLine` with a round cap (`l`/`ln` on Android). */
const line = (x1: number, y1: number, x2: number, y2: number, w = 2): Svg => (
  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke-width={w} />
);

/** Outline through the points (`poly`, `strokeShape`). */
const poly = (w: number, closed: boolean, ...p: number[]): Svg =>
  closed ? (
    <polygon points={pts(p)} stroke-width={w} />
  ) : (
    <polyline points={pts(p)} stroke-width={w} />
  );

/** Filled shape with a thin round outline, so corners are soft (`fillPoly`, `fillShape`). */
const fill = (w: number, ...p: number[]): Svg => (
  <polygon points={pts(p)} fill="currentColor" stroke-width={w} />
);

const ring = (cx: number, cy: number, r: number, w = 2): Svg => (
  <circle cx={cx} cy={cy} r={r} stroke-width={w} />
);

const dot = (cx: number, cy: number, r: number): Svg => (
  <circle cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />
);

const rect = (x: number, y: number, w: number, h: number, r: number, sw: number | null = 2): Svg =>
  sw === null ? (
    <rect x={x} y={y} width={w} height={h} rx={r} fill="currentColor" stroke="none" />
  ) : (
    <rect x={x} y={y} width={w} height={h} rx={r} stroke-width={sw} />
  );

const oval = (x: number, y: number, w: number, h: number, sw = 2): Svg => (
  <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} stroke-width={sw} />
);

/**
 * SVG path of a Compose `drawArc` on the oval centred at (cx, cy): angles in
 * degrees from 3 o'clock, clockwise on screen, as on Android.
 */
export function arcPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  start: number,
  sweep: number,
): string {
  const at = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${n(cx + rx * Math.cos(a))} ${n(cy + ry * Math.sin(a))}`;
  };
  const large = Math.abs(sweep) > 180 ? 1 : 0;
  const dir = sweep > 0 ? 1 : 0;
  return `M${at(start)} A${n(rx)} ${n(ry)} 0 ${large} ${dir} ${at(start + sweep)}`;
}

/** `arc` on Android: a circle arc with a round cap. */
const arc = (cx: number, cy: number, r: number, start: number, sweep: number, w = 2): Svg => (
  <path d={arcPath(cx, cy, r, r, start, sweep)} stroke-width={w} />
);

/** Five-pointed star around (12, cy), outer and inner radius. */
function starPoints(cy: number, outer: number, inner: number): number[] {
  const p: number[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    p.push(12 + r * Math.cos(a), cy + r * Math.sin(a));
  }
  return p;
}

const STAR = starPoints(12.8, 9.2, 4.0);
const starFilled = (): Svg => <polygon points={pts(STAR)} fill="currentColor" stroke-width={1.4} />;
const starOutline = (): Svg => <polygon points={pts(STAR)} stroke-width={1.9} />;

/** Mirrors the children left to right (Compose `scale(-1f, 1f)`). */
const mirror = (...c: Svg[]): Svg => <g transform="matrix(-1 0 0 1 24 0)">{c}</g>;

const bell = (): Svg[] => [
  <path d="M5 17L6.5 14.5L6.5 10.5C6.5 7 9 4.5 12 4.5C15 4.5 17.5 7 17.5 10.5L17.5 14.5L19 17Z" />,
  arc(12, 18.6, 2.2, 0, 180),
  line(12, 2.8, 12, 4.5),
];

const clockArrow = (): Svg[] => [
  arc(12.5, 12.5, 8, 200, 300),
  fill(1.2, 2.6, 8.6, 6.8, 8.2, 4.2, 12.6),
];

const eye = (): Svg[] => [<path d="M2.5 12Q12 2.5 21.5 12Q12 21.5 2.5 12Z" />, ring(12, 12, 3)];

const HEART =
  'M12 19.5C5 14.5 3 11.5 3 8.6C3 6 5 4 7.5 4C9.4 4 11 5.1 12 6.8C13 5.1 14.6 4 16.5 4C19 4 21 6 21 8.6C21 11.5 19 14.5 12 19.5Z';

/** Gear teeth: 8 butt-capped strokes between radius 6 and 9.2. */
function gearTeeth(): Svg[] {
  const out: Svg[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    out.push(
      <line
        x1={n(12 + 6 * Math.cos(a))}
        y1={n(12 + 6 * Math.sin(a))}
        x2={n(12 + 9.2 * Math.cos(a))}
        y2={n(12 + 9.2 * Math.sin(a))}
        stroke-width={3.6}
        stroke-linecap="butt"
      />,
    );
  }
  return out;
}

const APP = {
  Play: () => [fill(1.2, 8, 5.5, 18.5, 12, 8, 18.5)],
  Star: () => [starFilled()],
  StarOutline: () => [starOutline()],
  Check: () => [poly(2.6, false, 5, 12.5, 10, 17.5, 19, 7)],
  Close: () => [line(6.5, 6.5, 17.5, 17.5, 2.4), line(17.5, 6.5, 6.5, 17.5, 2.4)],
  Plus: () => [line(12, 5, 12, 19, 2.4), line(5, 12, 19, 12, 2.4)],
  Warning: () => [
    poly(2, true, 12, 3.5, 21.5, 20, 2.5, 20),
    line(12, 9.5, 12, 14, 2.2),
    dot(12, 17, 1.3),
  ],
  Bell: bell,
  BellOff: () => [...bell(), line(4, 3.5, 20, 20.5, 2.2)],
  Mic: () => [
    rect(9, 3, 6, 11, 3),
    arc(12, 11, 6, 0, 180),
    line(12, 17, 12, 20.5),
    line(8.5, 20.5, 15.5, 20.5),
  ],
  Phone: () => [rect(7, 2.5, 10, 19, 2.4), line(10.5, 18, 13.5, 18, 1.8)],
  Info: () => [ring(12, 12, 9), line(12, 11, 12, 16.5, 2.2), dot(12, 7.8, 1.3)],
  Grid: () => [
    rect(4, 4, 6.5, 6.5, 1.6),
    rect(4, 13.5, 6.5, 6.5, 1.6),
    rect(13.5, 4, 6.5, 6.5, 1.6),
    rect(13.5, 13.5, 6.5, 6.5, 1.6),
  ],
  Categories: () => [
    rect(3.5, 4, 7, 7, 1.6),
    ring(17, 7.5, 3.6),
    rect(3.5, 13.5, 7, 7, 1.6),
    poly(2, true, 17, 13.5, 20.8, 20.5, 13.2, 20.5),
  ],
  Lists: () => [6.5, 12, 17.5].flatMap((y) => [dot(4.8, y, 1.4), line(9, y, 20, y)]),
  Refresh: () => [arc(12, 12.5, 7.5, -60, 300), fill(1.2, 15.2, 2.8, 19.8, 6.4, 14.8, 8.4)],
  External: () => [
    poly(2, false, 10, 5, 5, 5, 5, 19, 19, 19, 19, 14),
    line(12.5, 11.5, 19.5, 4.5),
    poly(2, false, 14.5, 4.5, 19.5, 4.5, 19.5, 9.5),
  ],
  Up: () => [poly(2.4, false, 5.5, 15, 12, 8.5, 18.5, 15)],
  Down: () => [poly(2.4, false, 5.5, 9, 12, 15.5, 18.5, 9)],
  Left: () => [poly(2.4, false, 15, 5.5, 8.5, 12, 15, 18.5)],
  Right: () => [poly(2.4, false, 9, 5.5, 15.5, 12, 9, 18.5)],
  Caret: () => [fill(1.2, 7, 9.5, 17, 9.5, 12, 15.5)],
  Dot: () => [dot(12, 12, 4.5)],
  Gear: () => [...gearTeeth(), ring(12, 12, 6.4, 2.6), ring(12, 12, 2.2, 2)],
  Sparkle: () => [
    fill(1.2, 10, 3, 12, 9, 18, 11, 12, 13, 10, 19, 8, 13, 2, 11, 8, 9),
    fill(1.2, 18, 14.5, 19, 17, 21.5, 18, 19, 19, 18, 21.5, 17, 19, 14.5, 18, 17, 17),
  ],
  Music: () => [
    line(9, 17, 9, 5),
    line(19, 15, 19, 3.5),
    line(9, 5, 19, 3.5, 2.6),
    dot(6.6, 17.4, 2.6),
    dot(16.6, 15.4, 2.6),
  ],
  Tag: () => [poly(2, true, 3.5, 4.5, 11.5, 4.5, 20, 13, 13, 20, 3.5, 11.5), dot(7.8, 8.8, 1.6)],
  Live: () => [
    dot(12, 12, 2.4),
    arc(12, 12, 5.5, -40, 80),
    arc(12, 12, 5.5, 140, 80),
    arc(12, 12, 9, -40, 80),
    arc(12, 12, 9, 140, 80),
  ],
  Download: () => [
    line(12, 3.5, 12, 14.5),
    poly(2, false, 7.5, 10.5, 12, 15, 16.5, 10.5),
    poly(2, false, 4.5, 15.5, 4.5, 20, 19.5, 20, 19.5, 15.5),
  ],
  Person: () => [ring(12, 8, 4), arc(12, 21, 7.5, 180, 180)],
  Lock: () => [
    rect(5, 10.5, 14, 10, 2.2),
    arc(12, 10.5, 4.5, 180, 180),
    line(7.5, 10.5, 7.5, 9.5),
    line(16.5, 10.5, 16.5, 9.5),
    dot(12, 15.5, 1.4),
  ],
  Storage: () => [
    oval(4.5, 3.5, 15, 5),
    line(4.5, 6, 4.5, 18),
    line(19.5, 6, 19.5, 18),
    <path d={arcPath(12, 12, 7.5, 2.5, 0, 180)} stroke-linecap="butt" />,
    <path d={arcPath(12, 18, 7.5, 2.5, 0, 180)} stroke-linecap="butt" />,
  ],
  Pulse: () => [poly(2.2, false, 2.5, 12.5, 7, 12.5, 9.5, 6, 13.5, 18.5, 16, 12.5, 21.5, 12.5)],
  Backspace: () => [
    poly(2, true, 8, 5.5, 20.5, 5.5, 20.5, 18.5, 8, 18.5, 2.5, 12),
    line(11.5, 9, 17, 15),
    line(17, 9, 11.5, 15),
  ],
  History: () => [...clockArrow(), line(12.5, 8, 12.5, 12.8), line(12.5, 12.8, 15.6, 14.8)],
  Tomato: () => [
    dot(12, 13.5, 8),
    <polygon
      points={pts([12, 3, 14, 6.5, 18, 5.5, 15, 8.5, 9, 8.5, 6, 5.5, 10, 6.5])}
      fill="#2E9E4F"
      stroke="#2E9E4F"
      stroke-width={1.2}
    />,
  ],
  Rewind: () => [fill(1.2, 12, 6, 12, 18, 3, 12), fill(1.2, 21, 6, 21, 18, 12, 12)],
  FastForward: () => [fill(1.2, 3, 6, 3, 18, 12, 12), fill(1.2, 12, 6, 12, 18, 21, 12)],
  Catchup: () => [...clockArrow(), fill(1.2, 10.5, 9, 16, 12.5, 10.5, 16)],
  Eye: eye,
  EyeOff: () => [...eye(), line(4, 4, 20, 20, 2.2)],
  Globe: () => [
    ring(12, 12, 9),
    oval(8, 3, 8, 18, 1.8),
    line(3.5, 9, 20.5, 9, 1.8),
    line(3.5, 15, 20.5, 15, 1.8),
  ],
  Edit: () => [
    poly(2, true, 15.5, 4.5, 19.5, 8.5, 9, 19, 4.5, 19.5, 5, 15),
    line(13.5, 6.5, 17.5, 10.5),
  ],
  Heart: () => [<path d={HEART} />],
  HeartFilled: () => [<path d={HEART} fill="currentColor" />],
  Sliders: () => [line(4, 7, 20, 7), line(4, 17, 20, 17), dot(9, 7, 2.6), dot(15, 17, 2.6)],
  Layers: () => [poly(2, true, 12, 4, 21, 9, 12, 14, 3, 9), poly(2, false, 3, 13, 12, 18, 21, 13)],
} satisfies Record<string, () => Svg[]>;

const FILTER = {
  Sort: () => [line(4, 6, 20, 6), line(4, 12, 15, 12), line(4, 18, 10, 18)],
  Rating: () => [<polygon points={pts(starPoints(12.8, 9.5, 4.2))} />],
  Year: () => [
    rect(3.5, 5.5, 17, 15, 3),
    line(3.5, 10.5, 20.5, 10.5),
    line(8, 3, 8, 7),
    line(16, 3, 16, 7),
  ],
  Genre: () => [
    rect(3.5, 9.5, 17, 11, 2.5),
    line(3.5, 9.5, 5.5, 4.5),
    line(5.5, 4.5, 20.5, 4.5),
    line(10, 9.5, 12, 4.5),
    line(15.5, 9.5, 17.5, 4.5),
  ],
  Country: () => [ring(12, 12, 9), line(3, 12, 21, 12), oval(8, 3, 8, 18)],
  Language: () => [
    rect(3.5, 4.5, 17, 12, 3),
    line(8, 16.5, 6, 20.5),
    line(6, 20.5, 12, 16.5),
    line(7, 9, 17, 9),
    line(7, 12.5, 14, 12.5),
  ],
  View: () => [
    rect(3.5, 4, 17, 9.5, 2.5),
    rect(3.5, 16.5, 4, 3.5, 1),
    rect(10, 16.5, 4, 3.5, 1),
    rect(16.5, 16.5, 4, 3.5, 1),
  ],
  Grid: () => [
    rect(3.5, 3.5, 7, 7, 2),
    rect(3.5, 13.5, 7, 7, 2),
    rect(13.5, 3.5, 7, 7, 2),
    rect(13.5, 13.5, 7, 7, 2),
  ],
  Reset: () => [
    <path d={arcPath(12, 12, 7.5, 7.5, 40, 290)} />,
    poly(2, false, 17.5, 2.5, 18.8, 7.2, 14, 7.8),
  ],
} satisfies Record<string, () => Svg[]>;

const replay = (): Svg[] => [
  <path d={arcPath(12, 13.5, 8, 8, 270, 300)} />,
  fill(1.2, 9.2, 5.5, 13, 2.8, 13, 8.2),
];
const prevEp = (): Svg[] => [
  rect(5.5, 5.5, 2.2, 13, 1.1, null),
  fill(1.4, 18.5, 6.5, 10, 12, 18.5, 17.5),
];
const aspectCorner = (...p: number[]): Svg => poly(2, false, ...p);

const PLAYER = {
  Play: () => [fill(2, 9, 6.5, 17.5, 12, 9, 17.5)],
  Pause: () => [rect(6.5, 5, 3.8, 14, 1.4, null), rect(13.7, 5, 3.8, 14, 1.4, null)],
  Replay: replay,
  Forward: () => [mirror(...replay())],
  PrevEp: prevEp,
  NextEp: () => [mirror(...prevEp())],
  AudioSubs: () => [
    rect(3, 5, 18, 14, 3),
    line(7, 10.4, 11, 10.4, 1.8),
    line(13, 10.4, 17, 10.4, 1.8),
    line(7, 14.2, 9.8, 14.2, 1.8),
    line(11.8, 14.2, 17, 14.2, 1.8),
  ],
  Speed: () => [
    <path d={arcPath(12, 14, 8.5, 8.5, 180, 180)} />,
    line(3.5, 14, 6, 14),
    line(18, 14, 20.5, 14),
    line(12, 14, 16.2, 9.8),
    dot(12, 14, 1.7),
  ],
  Episodes: () => [
    line(7, 4.8, 17, 4.8, 1.8),
    rect(4, 8.2, 16, 11.8, 2.6),
    fill(1, 10.6, 11.4, 14.8, 14.1, 10.6, 16.8),
  ],
  Settings: () =>
    (
      [
        [6.5, 15],
        [12, 8.5],
        [17.5, 14],
      ] as const
    ).flatMap(([y, k]) => [line(4, y, k - 3.6, y), line(k + 3.6, y, 20, y), ring(k, y, 2.3, 1.9)]),
  Channels: () => [7, 12, 17].flatMap((y) => [dot(5, y, 1.5), line(9, y, 20, y)]),
  Guide: () => [
    rect(3.5, 4.5, 17, 15, 2.6),
    line(3.5, 9.6, 20.5, 9.6, 1.8),
    line(7, 13, 11, 13, 1.8),
    line(13, 13, 17, 13, 1.8),
    line(7, 16.2, 9.6, 16.2, 1.8),
    line(11.6, 16.2, 17, 16.2, 1.8),
  ],
  StarOn: () => [starFilled()],
  StarOff: () => [starOutline()],
  Aspect: () => [
    aspectCorner(4, 9, 4, 4, 9, 4),
    aspectCorner(15, 4, 20, 4, 20, 9),
    aspectCorner(20, 15, 20, 20, 15, 20),
    aspectCorner(9, 20, 4, 20, 4, 15),
    rect(8.6, 9.2, 6.8, 5.6, 1.2, 1.8),
  ],
  External: () => [
    <path d="M10 5L7 5Q4 5 4 8L4 17Q4 20 7 20L16 20Q19 20 19 17L19 14" />,
    line(12.5, 11.5, 19.5, 4.5),
    poly(2, false, 14.5, 4.5, 19.5, 4.5, 19.5, 9.5),
  ],
  Check: () => [poly(2.4, false, 5, 12.5, 10, 17.5, 19, 7)],
  Chevron: () => [poly(2.4, false, 9, 5.5, 15.5, 12, 9, 18.5)],
  Close: () => [line(6, 6, 18, 18, 2.4), line(18, 6, 6, 18, 2.4)],
} satisfies Record<string, () => Svg[]>;

export type AIcon = keyof typeof APP;
export type FIcon = keyof typeof FILTER;
export type PIcon = keyof typeof PLAYER;

/** Icon names in Android enum order, for the gallery. */
export const AICONS = Object.keys(APP) as AIcon[];
export const FICONS = Object.keys(FILTER) as FIcon[];
export const PICONS = Object.keys(PLAYER) as PIcon[];

interface IconProps {
  /** Size in dp (Android `size`), or a CSS length (for design-pixel sizes). */
  size?: number | string;
  /** CSS colour (Android `tint`); defaults to the inherited text colour. */
  color?: string;
  class?: string;
}

function svg(children: Svg[], { size, color, class: cls }: IconProps, fallback: number): Svg {
  const s = typeof size === 'string' ? size : `calc(${size ?? fallback} * var(--dp))`;
  return (
    <svg
      class={cls ? `icon ${cls}` : 'icon'}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width={2}
      stroke-linecap="round"
      stroke-linejoin="round"
      style={{ width: s, height: s, color }}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** Android `AppIcon` (default 20 dp). */
export const AppIcon = ({ icon, ...p }: IconProps & { icon: AIcon }) => svg(APP[icon](), p, 20);
/** Android `FilterIcon` (default 20 dp). */
export const FilterIcon = ({ icon, ...p }: IconProps & { icon: FIcon }) =>
  svg(FILTER[icon](), p, 20);
/** Android `PlayerIcon` (default 26 dp). */
export const PlayerIcon = ({ icon, ...p }: IconProps & { icon: PIcon }) =>
  svg(PLAYER[icon](), p, 26);
