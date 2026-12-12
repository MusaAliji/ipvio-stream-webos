import { describe, expect, it } from 'vitest';
import { ParentalLogic } from './parental-logic';

// Ported from Android `ParentalLogicTest.kt` (1.4.8 `f4a0360`), the `isAdult` cases; the PIN cases come with T-056.

describe('ParentalLogic.isAdult', () => {
  it('detects adult groups', () => {
    for (const g of [
      'XXX | Adult',
      'Adults 18+',
      '+18 Movies',
      'Erotik',
      'Erwachsene',
      'porn hub',
      'FSK 18',
      'Hentai',
      'DE | ADULT',
    ])
      expect(ParentalLogic.isAdult(g, 'Film'), g).toBe(true);
  });

  it('keeps normal content', () => {
    for (const g of [
      'Action',
      'Essex Stories',
      'Sussex',
      'Sextett Musik',
      'Kinder',
      'DE | Filme',
      '',
    ])
      expect(ParentalLogic.isAdult(g, 'Sex and the City'), g).toBe(false);
    expect(ParentalLogic.isAdult('Filme', 'Essex Boys')).toBe(false);
    expect(ParentalLogic.isAdult('Filme', 'Something XXX')).toBe(true);
    expect(ParentalLogic.isAdult('Filme', 'Anime [ADULT]')).toBe(true);
  });
});
