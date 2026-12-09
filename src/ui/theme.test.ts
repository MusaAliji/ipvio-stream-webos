import { afterEach, describe, expect, it } from 'vitest';
import { Look } from './look';
import { buildThemeVars } from './theme';

afterEach(() => Look.reset());

describe('buildThemeVars', () => {
  it('gives the default IPVIO design: green on navy', () => {
    const v = buildThemeVars();
    expect(v['--c-accent1']).toBe('rgb(74, 222, 128)');
    expect(v['--c-bg']).toBe('rgb(11, 15, 25)');
    // CardFocus = surf2 #1F2739 lerp white 0.08 in Oklab, as Compose does.
    expect(v['--c-card-focus']).toBe('rgb(46, 54, 71)');
    expect(v['--font-family']).toBe("'Outfit', sans-serif");
  });

  it('converts sizes at the default display size (85 %)', () => {
    const v = buildThemeVars();
    expect(v['--page-x']).toBe('81.6px'); // 48 dp * 2 * 0.85
    expect(v['--focus-border']).toBe('5.1px');
    expect(v['--sidebar-collapsed']).toBe('106.538px'); // 92 * 1920 / 1658
    expect(v['--text-body']).toBe('27.2px');
    expect(v['--fit-x']).toBe('0px');
    // Units for component CSS: calc(N * var(--dp)).
    expect(v['--dp']).toBe('1.7px'); // 2 * 0.85
    expect(v['--sp']).toBe('1.7px');
    expect(v['--dpx']).toBe('1.158px'); // 1920 / 1658
  });

  it('follows a theme change in Look', () => {
    Look.bgIdx = 2; // OLED-Schwarz
    expect(buildThemeVars()['--c-bg']).toBe('rgb(0, 0, 0)');
  });

  it('applies the "Adjust screen" inset to the frame and the design-pixel grid', () => {
    const v = buildThemeVars({ fitX: 5, fitY: 5 });
    expect(v['--fit-x']).toBe('96px');
    expect(v['--fit-y']).toBe('54px');
    expect(v['--sidebar-collapsed']).toBe(`${Number(((92 * 1728) / 1658).toFixed(3))}px`);
  });
});
