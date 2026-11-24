import { describe, expect, it } from 'vitest';
import { findUnsupportedCss } from './css-compat';

describe('findUnsupportedCss', () => {
  it('flags gap, which Chromium 53 lacks in flexbox, with its line', () => {
    const css = '.row {\n  display: flex;\n  gap: 8px;\n}\n';

    expect(findUnsupportedCss(css)).toEqual([
      { line: 3, text: 'gap: 8px', reason: expect.stringMatching(/gap.*margin/i) },
    ]);
  });

  it.each([
    ['aspect-ratio: 16 / 9', /aspect-ratio/],
    ['inset: 0', /top\/right\/bottom\/left/],
    ['inset-inline-start: 0', /top\/right\/bottom\/left/],
    ['margin-inline: 4px', /physical/],
    ['padding-block-end: 2px', /physical/],
    ['inline-size: 10px', /physical/],
    ['grid-template-columns: 1fr 1fr', /grid/],
    ['place-items: center', /place-/],
    ['translate: 10px 0', /transform/],
    ['scale: 1.1', /transform/],
    ['backdrop-filter: blur(4px)', /backdrop-filter/],
    ['overscroll-behavior: none', /overscroll/],
    ['scroll-snap-type: x mandatory', /scroll/],
    ['scroll-behavior: smooth', /scroll/],
    ['user-select: none', /-webkit-user-select/],
    ['appearance: none', /-webkit-appearance/],
    ['clip-path: circle(50%)', /-webkit-clip-path/],
    ['mask-image: url(a.png)', /-webkit-mask/],
    ['caret-color: red', /caret-color/],
    ['accent-color: red', /accent-color/],
    ['content-visibility: auto', /content-visibility/],
    ['container-type: inline-size', /container/],
    ['font-display: swap', /font-display/],
    ['text-underline-offset: 2px', /text-underline-offset/],
  ])('flags the property in "%s"', (declaration, reason) => {
    const [finding, ...rest] = findUnsupportedCss(`.a { ${declaration}; }`);

    expect(rest).toEqual([]);
    expect(finding).toEqual({ line: 1, text: declaration, reason: expect.stringMatching(reason) });
  });

  it.each([
    ['display: grid', /flexbox/],
    ['display: inline-grid', /flexbox/],
    ['display: contents', /display: contents/],
    ['display: flow-root', /flow-root/],
    ['position: sticky', /sticky/],
    ['width: clamp(10px, 5vw, 20px)', /min\(\)/],
    ['width: min(100%, 40px)', /min\(\)/],
    ['height: max(10px, 2em)', /min\(\)/],
    ['padding-top: env(safe-area-inset-top)', /env\(\)/],
    ['color: #ff000080', /rgba\(\)/],
    ['color: #f008', /rgba\(\)/],
    ['color: rgb(0 0 0 / 50%)', /comma/],
    ['background: hsl(120deg 50% 50%)', /comma/],
    ['color: oklch(70% 0.1 200)', /colour functions/],
    ['background: color-mix(in srgb, red, blue)', /colour functions/],
    ['height: 100dvh', /viewport units/],
    ['background: conic-gradient(red, blue)', /conic-gradient/],
  ])('flags the value in "%s"', (declaration, reason) => {
    expect(findUnsupportedCss(`.a { ${declaration}; }`)).toEqual([
      { line: 1, text: declaration, reason: expect.stringMatching(reason) },
    ]);
  });

  it('reports a declaration once even when several rules match', () => {
    expect(findUnsupportedCss('.a { grid-gap: 8px; }')).toHaveLength(1);
  });

  it.each([
    ['.a:focus-visible', /:focus-visible/],
    ['.menu:focus-within', /:focus-within/],
    ['.a:is(.b, .c)', /:is\(\)/],
    ['.a:where(.b)', /:is\(\)/],
    ['.a:has(> img)', /:has\(\)/],
    ['li::marker', /::marker/],
    ['input::placeholder', /::-webkit-input-placeholder/],
    ['.a:not(.b, .c)', /:not\(\)/],
  ])('flags the selector "%s"', (selector, reason) => {
    expect(findUnsupportedCss(`${selector} { color: red; }`)).toEqual([
      { line: 1, text: selector, reason: expect.stringMatching(reason) },
    ]);
  });

  it.each([
    ['@layer base', /@layer/],
    ['@container (min-width: 400px)', /@container/],
    ['@property --x', /@property/],
    ['@media (width >= 600px)', /range/],
    ['@supports selector(:has(a))', /selector\(\)/],
  ])('flags the at-rule "%s"', (prelude, reason) => {
    expect(findUnsupportedCss(`${prelude} { .a { color: red; } }`)).toEqual([
      { line: 1, text: prelude, reason: expect.stringMatching(reason) },
    ]);
  });

  it('flags nested style rules, which Chromium 53 lacks', () => {
    const css = '.a {\n  color: red;\n  &:hover {\n    color: blue;\n  }\n}\n';

    expect(findUnsupportedCss(css)).toEqual([
      { line: 3, text: '&:hover', reason: expect.stringMatching(/nesting/i) },
    ]);
  });

  it('accepts style rules inside @media and keyframes inside @keyframes', () => {
    const css =
      '@media (min-width: 600px) { .a { color: red; } }\n' +
      '@keyframes fade { from { opacity: 0; } to { opacity: 1; } }\n' +
      '@supports (display: flex) { .b { display: flex; } }\n';

    expect(findUnsupportedCss(css)).toEqual([]);
  });

  it('ignores comments, strings and url() contents', () => {
    const css =
      '/* gap: 8px; .a:focus-visible { } */\n' +
      '.a::before { content: "{ gap: 1px; min( }"; background: url(img.svg#abcd); }\n';

    expect(findUnsupportedCss(css)).toEqual([]);
  });

  it('accepts the scaffold stylesheet and the CSS Chromium 53 supports', () => {
    const css =
      'html, body { margin: 0; width: 1920px; background: #01040e; color: #fff; }\n' +
      '.hello { display: flex; flex-direction: column; align-items: center; }\n' +
      '.a:hover, .a:focus, .a:not(.b) { opacity: 0.6; transform: scale(1.1); }\n' +
      '.b { background: rgba(0, 0, 0, 0.5); width: calc(100% - 10px); color: var(--x); }\n' +
      '.c { -webkit-line-clamp: 2; object-fit: cover; filter: blur(2px); will-change: transform; }\n';

    expect(findUnsupportedCss(css)).toEqual([]);
  });

  it.each([
    ['color: rgb(0, 0, 0, 0.5)', /four arguments/],
    ['color: hsl(0, 0%, 0%, 0.5)', /four arguments/],
    ['text-decoration-color: red', /text-decoration/],
    ['text-decoration-style: dotted', /text-decoration/],
  ])('flags "%s"', (declaration, reason) => {
    expect(findUnsupportedCss(`.a { ${declaration}; }`)).toEqual([
      { line: 1, text: declaration, reason: expect.stringMatching(reason) },
    ]);
  });

  it('flags an at-rule nested in a style rule', () => {
    expect(findUnsupportedCss('.a { @media (min-width: 1px) { color: red; } }')).toEqual([
      { line: 1, text: '@media (min-width: 1px)', reason: expect.stringMatching(/nesting/i) },
    ]);
  });

  it('keeps unquoted url() intact, even with ; { } inside', () => {
    const css =
      '.a { background: url(data:image/svg+xml;utf8,<svg>{}</svg>); }\n' + '.b { gap: 4px; }\n';

    expect(findUnsupportedCss(css)).toEqual([
      { line: 2, text: 'gap: 4px', reason: expect.any(String) },
    ]);
  });

  it('accepts mask-type and comma rgba()/hsla() with four arguments', () => {
    const css =
      '.a { mask-type: alpha; color: rgba(0, 0, 0, 0.5); background: hsla(0, 0%, 0%, 0.5); }';

    expect(findUnsupportedCss(css)).toEqual([]);
  });

  it('accepts the prefixed forms Chromium 53 supports', () => {
    const css =
      '.a { -webkit-user-select: none; -webkit-appearance: none; ' +
      '-webkit-clip-path: circle(50%); -webkit-mask-image: url(a.png); }';

    expect(findUnsupportedCss(css)).toEqual([]);
  });
});
