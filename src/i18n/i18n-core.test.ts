import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CODES, NATIVE, direction, indexForSystem, isRtl, register, translate } from './i18n-core';
import { placeholderDigits } from '../../scripts/dict-to-json/dict-convert';
import en from './en.json';
import tr from './tr.json';
import bs from './bs.json';
import hr from './hr.json';
import sr from './sr.json';
import nl from './nl.json';
import ar from './ar.json';
import pl from './pl.json';

// Language indices in CODES, as used by the Android tests.
const DE = 0;
const EN = 1;
const TR = 2;
const BS = 3;
const HR = 4;
const SR = 5;
const NL = CODES.indexOf('nl');
const AR = CODES.indexOf('ar');
const PL = CODES.indexOf('pl');

beforeAll(() => {
  register('en', en);
  register('tr', tr);
  register('bs', bs);
  register('hr', hr);
  register('sr', sr);
  register('nl', nl);
  register('ar', ar);
  register('pl', pl);
});

// Ported from Android I18nCoreTest.kt.
describe('I18nCore', () => {
  it('translates an exact key', () => {
    expect(translate('Jugendschutz', EN)).toBe('Parental controls');
    expect(translate('Jugendschutz', TR)).toBe('Ebeveyn kontrolü');
  });

  it('returns German unchanged', () => {
    expect(translate('Jugendschutz', DE)).toBe('Jugendschutz');
  });

  it('falls Croatian and Serbian back to Bosnian where empty', () => {
    expect(translate('Jugendschutz', HR)).toBe(translate('Jugendschutz', BS));
    expect(translate('Jugendschutz', SR)).toBe(translate('Jugendschutz', BS));
  });

  it('keeps surrounding spaces around the translated core', () => {
    expect(translate('  Aktive Playlist neu laden ', EN)).toBe('  Reload active playlist ');
  });

  it('fills a number into a pattern', () => {
    expect(translate('alle 5 s', EN)).toBe('every 5 s');
  });

  it('keeps an unknown text as the German original', () => {
    expect(translate('Völlig unbekannter Text 123', EN)).toBe('Völlig unbekannter Text 123');
  });

  it('translates the guide legend', () => {
    expect(translate('ansehen', EN)).toBe('watch');
    expect(translate('schließen', EN)).toBe('close');
    expect(translate('JETZT', EN)).toBe('NOW');
    expect(translate('Untertitel-Stil', EN)).toBe('Subtitle style');
    expect(translate('Wiedergabe-Tempo', EN)).toBe('Playback speed');
  });

  it('maps a device language to an index, unknown to English', () => {
    expect(indexForSystem('tr')).toBe(TR);
    expect(indexForSystem('ja')).toBe(EN);
  });
});

// Ported from Android DictConsistencyTest.kt.
describe('dictionary coverage', () => {
  it('substitutes numbers correctly', () => {
    expect(translate('lädt 5/10', EN)).toBe('loading 5/10');
    expect(translate('8 Folgen', EN)).toBe('8 episodes');
    expect(translate('Keine Verbindung: SocketException', EN)).toBe(
      'No connection: SocketException',
    );
    expect(translate('Server nicht gefunden (DNS)', EN)).toBe('Server not found (DNS)');
  });

  it('covers Dutch', () => {
    expect(NL).toBe(9);
    expect(translate('Playlist hinzufügen', NL)).toBe('Playlist toevoegen');
    expect(translate('8 Folgen', NL)).toBe('8 afleveringen');
    expect(NATIVE[NL]).toBe('Nederlands');
  });

  it('covers Polish', () => {
    expect(PL).toBe(11);
    expect(translate('Playlist hinzufügen', PL)).toBe('Dodaj playlistę');
    expect(translate('8 Folgen', PL)).toBe('Odcinki: 8');
    expect(NATIVE[PL]).toBe('Polski');
  });
});

// Ported from Android DictEn1Test.kt / DictEn2Test.kt / DictEn3Test.kt.
describe('English dictionary rows', () => {
  it('returns the stage-1 English text', () => {
    expect(translate('Nichts gefunden', EN)).toBe('Nothing found');
    expect(translate('Fehler', EN)).toBe('Error');
  });

  it('loads the Dutch, Arabic and Polish columns for those rows', () => {
    expect(translate('Fehler', NL)).toBe('Fout');
    expect(translate('Fehler', PL)).toBe('Błąd');
    expect(translate('Fehler', AR)).toBe('خطأ');
  });

  it('resolves the stage-2 runtime texts to the English pattern', () => {
    expect(translate('OpenSubtitles: Fehler 500', EN)).toBe('OpenSubtitles: error 500');
    expect(translate('Server-Fehler 500', EN)).toBe('Server error 500');
    expect(translate('Serien · Krimi', EN)).toBe('Series · Crime');
    expect(translate('Filme · Krimi', EN)).toBe('Movies · Crime');
    expect(translate('Sender werden geladen (5000) …', EN)).toBe('Loading channels (5000) …');
    expect(translate('Kategorien werden geladen (2/9) …', EN)).toBe('Loading categories (2/9) …');
    expect(translate('Suche „Batman“ · Filme', EN)).toBe('Search „Batman“ · Movies');
  });

  it('translates the Stalker portal messages', () => {
    expect(
      translate('Das Portal antwortet nicht richtig (3). Adresse und MAC-Adresse prüfen.', EN),
    ).toBe('The portal does not respond correctly (3). Check the address and the MAC address.');
    expect(translate('Portal antwortet nicht, neuer Versuch in 30 s …', EN)).toBe(
      'Portal does not respond, new attempt in 30 s …',
    );
  });
});

// A missing key logs once and shows the German text (acceptance criterion).
describe('missing key', () => {
  afterEach(() => vi.restoreAllMocks());

  it('logs once per language and returns the German original', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const missing = 'Noch nie übersetzter Test-Text 4711';
    expect(translate(missing, EN)).toBe(missing);
    expect(translate(missing, EN)).toBe(missing);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

// Arabic mirrors the layout (acceptance criterion).
describe('reading direction', () => {
  it('is right-to-left only for Arabic', () => {
    expect(isRtl(AR)).toBe(true);
    expect(direction(AR)).toBe('rtl');
    expect(isRtl(EN)).toBe(false);
    expect(direction(EN)).toBe('ltr');
    expect(direction(DE)).toBe('ltr');
  });
});

// Ported from the placeholder check in DictConsistencyTest / DictEn1Test:
// every translated text carries the same placeholders as its German key.
describe('placeholder integrity of the generated dictionaries', () => {
  const dicts: Record<string, Record<string, string>> = { en, tr, bs, hr, sr, nl, ar, pl };
  for (const [code, dict] of Object.entries(dicts)) {
    it(`matches placeholders in ${code}`, () => {
      const problems: string[] = [];
      for (const [key, value] of Object.entries(dict)) {
        const want = [...placeholderDigits(key)].sort().join(',');
        const have = [...placeholderDigits(value)].sort().join(',');
        if (want !== have) problems.push(`${key} | ${value}`);
      }
      expect(problems).toEqual([]);
    });
  }
});
