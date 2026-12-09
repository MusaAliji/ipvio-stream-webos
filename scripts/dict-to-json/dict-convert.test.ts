import { describe, expect, it } from 'vitest';
import { CODES } from '../../src/i18n/codes';
import {
  COLUMN_ORDER,
  MAIN_ORDER,
  buildDictionaries,
  checkBlocks,
  extractBlocks,
  parts,
  placeholderDigits,
} from './dict-convert';

// Synthetic blocks shaped like the Android Dict*.kt files. The real dictionaries
// are converted and checked by convert.mjs against an Android checkout; here
// only the rules are exercised, so the test needs no Android checkout.
function blocks(overrides: Record<string, string> = {}): Record<string, string> {
  const empty: Record<string, string> = {};
  for (const name of [...MAIN_ORDER, ...Object.values(COLUMN_ORDER).flat()]) {
    empty[name] = '';
  }
  return { ...empty, ...overrides };
}

describe('extractBlocks', () => {
  it('pulls every val Name = """ … """ block out of a file', () => {
    const source = 'package x\nval DictW = """\na¦b\n"""\nval DictNlW = """\nc¦d\n"""\n';
    expect(extractBlocks(source)).toEqual({ DictW: '\na¦b\n', DictNlW: '\nc¦d\n' });
  });
});

describe('parts', () => {
  it('trims cells and turns literal \\n into a line break', () => {
    expect(parts(' de ¦ en \\n more ')).toEqual(['de', 'en \n more']);
  });
});

describe('buildDictionaries', () => {
  it('uses column 1 for English and the German key when it is empty', () => {
    const dicts = buildDictionaries(blocks({ DictA: 'Live TV¦\nFehler¦Error' }));
    expect(dicts.en!['Live TV']).toBe('Live TV'); // empty en falls back to the German key
    expect(dicts.en!['Fehler']).toBe('Error');
  });

  it('falls hr/sr back to bs, and the other languages back to en', () => {
    // de¦en¦tr¦bs¦hr¦sr¦es¦fr¦it — hr/sr/es empty
    const dicts = buildDictionaries(blocks({ DictA: 'Haus¦House¦Ev¦Kuća¦¦¦¦Maison¦Casa' }));
    expect(dicts.bs!['Haus']).toBe('Kuća');
    expect(dicts.hr!['Haus']).toBe('Kuća'); // empty hr → bs
    expect(dicts.sr!['Haus']).toBe('Kuća'); // empty sr → bs
    expect(dicts.es!['Haus']).toBe('House'); // empty es → en
    expect(dicts.fr!['Haus']).toBe('Maison');
  });

  it('lets a later block win on a duplicate German key', () => {
    const dicts = buildDictionaries(blocks({ DictA: 'X¦First', DictB: 'X¦Second' }));
    expect(dicts.en!['X']).toBe('Second');
  });

  it('fills nl/ar/pl with English, then overrides from the two-column blocks', () => {
    const dicts = buildDictionaries(
      blocks({
        DictA: 'Fehler¦Error',
        DictNl1: 'Fehler¦Fout',
        DictPl1: 'Fehler¦Błąd',
        // DictAr* leaves Fehler untranslated → English fallback
      }),
    );
    expect(dicts.nl!['Fehler']).toBe('Fout');
    expect(dicts.pl!['Fehler']).toBe('Błąd');
    expect(dicts.ar!['Fehler']).toBe('Error');
  });

  it('ignores a column row whose German key is not in a main block', () => {
    const dicts = buildDictionaries(
      blocks({ DictA: 'Fehler¦Error', DictNl1: 'Unbekannt¦Onbekend' }),
    );
    expect(dicts.nl!['Unbekannt']).toBeUndefined();
  });

  it('skips blank lines, # comments and lines without a separator', () => {
    const dicts = buildDictionaries(
      blocks({ DictA: '\n# a comment\nno separator here\nFehler¦Error' }),
    );
    expect(Object.keys(dicts.en!)).toEqual(['Fehler']);
  });

  it('throws when a block named in the registration order is missing', () => {
    const incomplete = blocks();
    delete incomplete.DictW;
    expect(() => buildDictionaries(incomplete)).toThrow(/DictW/);
  });

  it('produces no German file (German is the key)', () => {
    const dicts = buildDictionaries(blocks({ DictA: 'Fehler¦Error' }));
    expect(dicts.de).toBeUndefined();
    expect(Object.keys(dicts).sort()).toEqual([...CODES].slice(1).sort());
  });
});

describe('placeholderDigits', () => {
  it('lists the placeholder numbers of both {0} and {#0}', () => {
    expect(placeholderDigits('{0} von {#1}')).toEqual(['0', '1']);
    expect(placeholderDigits('no placeholders')).toEqual([]);
  });
});

// Ported from the raw-row checks of Android I18nCoreTest, DictConsistencyTest
// and DictEn1Test; convert.mjs runs checkBlocks on the real dictionaries.
describe('checkBlocks', () => {
  // A main row with its Polish row, so the Polish coverage check stays quiet.
  const clean = { DictA: 'Fehler¦Error', DictPl1: 'Fehler¦Błąd' };

  it('accepts clean blocks', () => {
    expect(checkBlocks(blocks(clean))).toEqual([]);
  });

  it('flags a pictograph in DictA–DictI', () => {
    expect(checkBlocks(blocks({ ...clean, DictB: 'Stern ★¦Star' }))).toEqual([
      'DictB: pictograph U+2605',
      'DictB: no Polish row: Stern ★',
    ]);
  });

  it('flags a placeholder numbered twice in the German key', () => {
    const problems = checkBlocks(
      blocks({ DictA: '{0} und {0}¦{0} and {0}', DictPl1: '{0} und {0}¦{0} i {0}' }),
    );
    expect(problems).toContain('DictA: duplicate placeholder: {0} und {0}');
  });

  it('flags a translation that drops or adds a placeholder', () => {
    const problems = checkBlocks(
      blocks({ DictA: 'alle {#0} s¦every s', DictPl1: 'alle {#0} s¦co {#0} s' }),
    );
    expect(problems).toEqual(['DictA: placeholder missing: alle {#0} s | every s']);
  });

  it('flags a main key without a Polish row', () => {
    expect(checkBlocks(blocks({ DictA: 'Fehler¦Error' }))).toEqual([
      'DictA: no Polish row: Fehler',
    ]);
  });

  it('flags a DictEn row without English and a repeated German key', () => {
    const problems = checkBlocks(blocks({ ...clean, DictEn1: 'Haus¦\nTür¦Door\nTür¦Door' }));
    expect(problems).toEqual([
      'DictEn1: row without German¦English: Haus¦',
      'DictEn1: duplicate key: Tür',
    ]);
  });
});
