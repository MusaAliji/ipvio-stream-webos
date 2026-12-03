import { describe, expect, it } from 'vitest';
import { CODES } from './i18n-core';
import { applyDirection, type DirectionTarget } from './direction';

const AR = CODES.indexOf('ar');
const EN = CODES.indexOf('en');
const DE = 0;

describe('applyDirection', () => {
  it('mirrors the layout to RTL for Arabic', () => {
    const target: DirectionTarget = { dir: '', lang: '' };
    applyDirection(AR, target);
    expect(target.dir).toBe('rtl');
    expect(target.lang).toBe('ar');
  });

  it('stays left-to-right for English and German', () => {
    const en: DirectionTarget = { dir: '', lang: '' };
    applyDirection(EN, en);
    expect(en.dir).toBe('ltr');
    expect(en.lang).toBe('en');

    const de: DirectionTarget = { dir: '', lang: '' };
    applyDirection(DE, de);
    expect(de.dir).toBe('ltr');
    expect(de.lang).toBe('de');
  });
});
