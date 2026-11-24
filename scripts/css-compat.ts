/**
 * Finds CSS that Chromium 53 (webOS 4.0, ADR 0007) does not support, so
 * `npm run lint` can block it. Checks source CSS, not the build output: the
 * source must already be valid for Chromium 53, whatever the minifier rewrites.
 *
 * A blocklist, not a full compatibility database: it covers what a TV UI is
 * likely to reach for. Versions are the first Chrome with support (caniuse).
 */

export interface CssFinding {
  /** 1-based line where the declaration, selector or at-rule starts. */
  line: number;
  /** The offending declaration, selector or at-rule, whitespace collapsed. */
  text: string;
  /** What Chromium 53 lacks and what to use instead. */
  reason: string;
}

/** Matches a declaration whose property and value (when given) both match. */
interface DeclarationRule {
  property?: RegExp;
  value?: RegExp;
  reason: string;
}

const DECLARATION_RULES: DeclarationRule[] = [
  {
    property: /^(row-|column-|grid-|grid-row-|grid-column-)?gap$/,
    reason: 'gap needs Chrome 84 in flexbox (57 in grid); use margins on the children',
  },
  { property: /^aspect-ratio$/, reason: 'aspect-ratio needs Chrome 88; set width and height' },
  {
    property: /^inset(-block|-inline)?(-start|-end)?$/,
    reason: 'inset needs Chrome 87; use top/right/bottom/left',
  },
  {
    property:
      /^((margin|padding|border|scroll-margin|scroll-padding)-(block|inline)(-start|-end)?(-.+)?|(min-|max-)?(block|inline)-size)$/,
    reason:
      'logical properties need Chrome 69–89; use the physical ones (left/right/top/bottom, width/height)',
  },
  { property: /^grid(-.+)?$/, reason: 'CSS grid needs Chrome 57; use flexbox' },
  {
    property: /^place-(items|content|self)$/,
    reason: 'place-* needs Chrome 59; use align-*/justify-*',
  },
  {
    property: /^(translate|rotate|scale)$/,
    reason: 'individual transform properties need Chrome 104; use transform',
  },
  { property: /^backdrop-filter$/, reason: 'backdrop-filter needs Chrome 76' },
  { property: /^overscroll-behavior(-.+)?$/, reason: 'overscroll-behavior needs Chrome 63' },
  {
    property: /^(scroll-snap-.+|scroll-behavior|scroll-margin(-.+)?|scroll-padding(-.+)?)$/,
    reason: 'scroll snapping and scroll-behavior need Chrome 61–69; scroll from script',
  },
  {
    property: /^user-select$/,
    reason: 'unprefixed user-select needs Chrome 54; use -webkit-user-select',
  },
  {
    property: /^appearance$/,
    reason: 'unprefixed appearance needs Chrome 84; use -webkit-appearance',
  },
  {
    property: /^clip-path$/,
    reason: 'unprefixed clip-path needs Chrome 55; use -webkit-clip-path',
  },
  { property: /^mask(-.+)?$/, reason: 'unprefixed mask needs Chrome 120; use -webkit-mask' },
  { property: /^caret-color$/, reason: 'caret-color needs Chrome 57' },
  { property: /^accent-color$/, reason: 'accent-color needs Chrome 93' },
  { property: /^color-scheme$/, reason: 'color-scheme needs Chrome 81' },
  {
    property: /^(content-visibility|contain-intrinsic-.+)$/,
    reason: 'content-visibility needs Chrome 85',
  },
  { property: /^container(-.+)?$/, reason: 'container queries need Chrome 105' },
  { property: /^font-display$/, reason: 'font-display needs Chrome 60' },
  { property: /^font-variation-settings$/, reason: 'variable fonts need Chrome 62' },
  {
    property: /^(text-underline-offset|text-decoration-thickness)$/,
    reason: 'text-underline-offset and text-decoration-thickness need Chrome 87–89',
  },
  {
    property: /^display$/,
    value: /\b(inline-)?grid\b/,
    reason: 'CSS grid needs Chrome 57; use flexbox',
  },
  { property: /^display$/, value: /\bcontents\b/, reason: 'display: contents needs Chrome 65' },
  { property: /^display$/, value: /\bflow-root\b/, reason: 'display: flow-root needs Chrome 58' },
  { property: /^position$/, value: /\bsticky\b/, reason: 'position: sticky needs Chrome 56' },
  {
    value: /(^|[^\w-])(clamp|min|max)\(/,
    reason: 'clamp(), min() and max() need Chrome 79; use fixed values or media queries',
  },
  { value: /(^|[^\w-])env\(/, reason: 'env() needs Chrome 69' },
  {
    value: /#([0-9a-f]{4}|[0-9a-f]{8})\b/,
    reason: '4- and 8-digit hex colours need Chrome 62; use rgba()',
  },
  {
    value: /(^|[^\w-])(rgba?|hsla?)\(\s*[^\s,)]+\s+[^,)]*\)/,
    reason: 'space-separated rgb()/hsl() needs Chrome 65; use the comma form',
  },
  {
    value: /(^|[^\w-])(lab|lch|oklab|oklch|hwb|color|color-mix|light-dark)\(/,
    reason: 'new colour functions need Chrome 101–123; use rgb()/rgba()/hsl()',
  },
  {
    value: /\d(dv|sv|lv)(h|w|i|b|min|max)\b|\dcq(w|h|i|b|min|max)\b/,
    reason: 'dynamic viewport units and container units need Chrome 105–108; use vh/vw',
  },
  { value: /(^|[^\w-])(repeating-)?conic-gradient\(/, reason: 'conic-gradient needs Chrome 69' },
];

interface TextRule {
  pattern: RegExp;
  reason: string;
}

const SELECTOR_RULES: TextRule[] = [
  { pattern: /:focus-visible\b/, reason: ':focus-visible needs Chrome 86; use :focus' },
  { pattern: /:focus-within\b/, reason: ':focus-within needs Chrome 60' },
  {
    pattern: /:(is|where)\(/,
    reason: ':is() and :where() need Chrome 88; write the selectors out',
  },
  { pattern: /:has\(/, reason: ':has() needs Chrome 105' },
  { pattern: /::marker\b/, reason: '::marker needs Chrome 86' },
  {
    pattern: /::placeholder\b/,
    reason: '::placeholder needs Chrome 57; use ::-webkit-input-placeholder',
  },
  {
    pattern: /:not\([^)]*,/,
    reason: ':not() with a selector list needs Chrome 88; chain one :not() per selector',
  },
];

const AT_RULES: TextRule[] = [
  { pattern: /^@layer\b/, reason: '@layer needs Chrome 99' },
  { pattern: /^@container\b/, reason: '@container needs Chrome 105' },
  { pattern: /^@property\b/, reason: '@property needs Chrome 85' },
  {
    pattern: /^@media\b.*[<>]/,
    reason: 'media query range syntax needs Chrome 104; use min-width/max-width',
  },
  { pattern: /^@supports\b.*\bselector\(/, reason: '@supports selector() needs Chrome 83' },
];

const NESTING_REASON = 'CSS nesting needs Chrome 112; write the full selector';

/** At-rules whose block holds style rules, like the top level does. */
const GROUPING_AT_RULE = /^@(media|supports|document|layer)\b/;

type Block = 'style' | 'group' | 'other';

export function findUnsupportedCss(css: string): CssFinding[] {
  const findings: CssFinding[] = [];
  const report = (token: Token, reason: string) =>
    findings.push({ line: token.line, text: token.text, reason });
  const firstMatch = (rules: TextRule[], text: string) =>
    rules.find((r) => r.pattern.test(text))?.reason;

  const blocks: Block[] = [];
  for (const token of scan(css)) {
    const parent = blocks[blocks.length - 1] ?? 'group';
    if (token.kind === 'close') {
      blocks.pop();
    } else if (token.kind === 'prelude') {
      const prelude = withoutStringsAndUrls(token.text.toLowerCase());
      if (prelude.startsWith('@')) {
        const reason = firstMatch(AT_RULES, prelude);
        if (reason) report(token, reason);
        blocks.push(GROUPING_AT_RULE.test(prelude) ? 'group' : 'other');
      } else if (parent === 'other') {
        // Keyframe selectors (from, to, 50%) and similar.
        blocks.push('other');
      } else {
        const reason = parent === 'style' ? NESTING_REASON : firstMatch(SELECTOR_RULES, prelude);
        if (reason) report(token, reason);
        blocks.push('style');
      }
    } else if (token.text.startsWith('@')) {
      // A statement at-rule such as `@layer base;`.
      const reason = firstMatch(AT_RULES, withoutStringsAndUrls(token.text.toLowerCase()));
      if (reason) report(token, reason);
    } else {
      const colon = token.text.indexOf(':');
      if (colon < 0) continue;
      const property = token.text.slice(0, colon).trim().toLowerCase();
      const value = withoutStringsAndUrls(token.text.slice(colon + 1).toLowerCase());
      const rule = DECLARATION_RULES.find(
        (r) => (!r.property || r.property.test(property)) && (!r.value || r.value.test(value)),
      );
      if (rule) report(token, rule.reason);
    }
  }
  return findings;
}

interface Token {
  kind: 'prelude' | 'declaration' | 'close';
  text: string;
  line: number;
}

/**
 * Splits CSS into block preludes (selectors, at-rules; the text before `{`),
 * declarations (the text before `;` or `}`) and block ends. Skips comments,
 * keeps strings intact, and records the line each token starts on.
 */
function scan(css: string): Token[] {
  const tokens: Token[] = [];
  let text = '';
  let start = 0;
  let line = 1;

  const flush = (kind: Token['kind']) => {
    const trimmed = text.replace(/\s+/g, ' ').trim();
    if (trimmed) tokens.push({ kind, text: trimmed, line: start });
    text = '';
  };

  for (let i = 0; i < css.length; i++) {
    const ch = css[i]!;
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      const stop = end < 0 ? css.length : end + 2;
      line += countLines(css.slice(i, stop));
      i = stop - 1;
      text += ' ';
      continue;
    }
    if (ch === '{' || ch === '}' || ch === ';') {
      flush(ch === '{' ? 'prelude' : 'declaration');
      if (ch === '}') tokens.push({ kind: 'close', text: '}', line });
      continue;
    }
    if (!text.trim() && !/\s/.test(ch)) start = line;
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== ch && css[j] !== '\n') j += css[j] === '\\' ? 2 : 1;
      text += css.slice(i, j + 1);
      i = j;
      continue;
    }
    if (ch === '\n') line++;
    text += ch;
  }
  flush('declaration');
  return tokens;
}

/** Blanks quoted strings and url(…) so their contents do not match rules. */
function withoutStringsAndUrls(value: string): string {
  return value.replace(/"[^"]*"|'[^']*'|url\([^)]*\)/g, '""');
}

function countLines(s: string): number {
  return s.split('\n').length - 1;
}
