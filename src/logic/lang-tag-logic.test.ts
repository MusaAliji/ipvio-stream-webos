import { describe, expect, it } from 'vitest';
import { LangTagLogic } from './lang-tag-logic';

// Ported from Android `LangTagLogicTest.kt` (1.4.8 `f4a0360`).

describe('LangTagLogic', () => {
  it('detects an abbreviation at the start', () => {
    expect(LangTagLogic.detect('DE | Action')).toBe('de');
    expect(LangTagLogic.detect('|DE| NETFLIX')).toBe('de');
    expect(LangTagLogic.detect('TR: Yerli Filmler')).toBe('tr');
    expect(LangTagLogic.detect('VOD - DE - Comedy')).toBe('de');
    expect(LangTagLogic.detect('[EN] Movies 2024')).toBe('en');
    expect(LangTagLogic.detect('AR ▎ MBC')).toBe('ar');
  });

  it('detects an abbreviation at the end and words', () => {
    expect(LangTagLogic.detect('Netflix Serien [GER]')).toBe('de');
    expect(LangTagLogic.detect('TÜRK FİLMLERİ')).toBe('tr');
    expect(LangTagLogic.detect('Türkiye Ulusal')).toBe('tr');
    expect(LangTagLogic.detect('Filme Deutsch HD')).toBe('de');
    expect(LangTagLogic.detect('Peliculas Latino')).toBe('es');
  });

  it('raises no false alarms', () => {
    expect(LangTagLogic.detect('beIN Sports 1')).toBeNull();
    expect(LangTagLogic.detect('Al Jazeera')).toBeNull();
    expect(LangTagLogic.detect('Action 4K')).toBeNull();
    expect(LangTagLogic.detect('NO SIGNAL')).toBeNull();
    expect(LangTagLogic.detect('')).toBeNull();
  });

  it('prefers the category over the channel name', () => {
    expect(LangTagLogic.of('DE | Sport', 'TR: beIN', true)).toBe('de');
    expect(LangTagLogic.of('Sport', 'TR: beIN 1', true)).toBe('tr');
    // Movies/series: only explicit tags in the original name count
    expect(LangTagLogic.of('Netflix', 'DE: Titel', false)).toBe('de');
    expect(LangTagLogic.of('Netflix', 'Film Adı [TR]', false)).toBe('tr');
    expect(LangTagLogic.of('Netflix', 'EN - The Movie', false)).toBe('en');
    expect(LangTagLogic.of('Netflix', 'IT - Welcome to Derry', false)).toBe(LangTagLogic.UNKNOWN);
    expect(LangTagLogic.of('Netflix', 'Us (2019)', false)).toBe(LangTagLogic.UNKNOWN);
    expect(LangTagLogic.of('Netflix', 'Mr. Robot', false)).toBe(LangTagLogic.UNKNOWN);
  });

  it('stores and reads hidden languages', () => {
    const s = new Set(['tr', 'ar', '?']);
    expect(LangTagLogic.decode(LangTagLogic.encode(s))).toEqual(s);
    expect(LangTagLogic.decode('')).toEqual(new Set());
  });

  it('removes a dash tag from the title', () => {
    expect(LangTagLogic.stripDashTag('EN - Glass Onion (2022)')).toBe('Glass Onion (2022)');
    expect(LangTagLogic.stripDashTag('GER – Film')).toBe('Film');
    expect(LangTagLogic.stripDashTag('IT - Welcome to Derry')).toBe('IT - Welcome to Derry');
    expect(LangTagLogic.stripDashTag('Spider-Man')).toBe('Spider-Man');
  });
});
