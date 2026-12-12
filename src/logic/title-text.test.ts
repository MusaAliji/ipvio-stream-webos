import { describe, expect, it } from 'vitest';
import { TitleText } from './title-text';

// Ported from Android `TitleTextTest` in `PlaylistLogicTest.kt` (1.4.8 `f4a0360`);
// the parser case moves to T-020, `short` to T-032.

describe('TitleText', () => {
  it('resolves HTML characters', () => {
    expect(TitleText.decode('Asterix &amp; Obelix: The Big Fight')).toBe(
      'Asterix & Obelix: The Big Fight',
    );
    expect(TitleText.decode('Agatha Christie&#039;s Seven Dials')).toBe(
      "Agatha Christie's Seven Dials",
    );
    expect(TitleText.decode('Agatha Christie&amp;#039;s')).toBe("Agatha Christie's"); // double-encoded
    expect(TitleText.decode('Caf&eacute; &quot;Gr&ouml;&szlig;e&quot;')).toBe('Café "Größe"');
    expect(TitleText.decode('A&#x27;B')).toBe("A'B");
    expect(TitleText.decode('Tom & Jerry')).toBe('Tom & Jerry'); // no entity: stays
    expect(TitleText.decode('a &foo; b')).toBe('a &foo; b');
    expect(TitleText.decode('x &#0; y')).toBe('x &#0; y'); // no control characters
  });

  it('removes a language tag at the start', () => {
    expect(TitleText.title('|EN| When The War Is Over')).toBe('When The War Is Over');
    expect(TitleText.title('EN| When The War Is Over')).toBe('When The War Is Over');
    expect(TitleText.title('EN| Agatha Christie&#039;s Seven Dials')).toBe(
      "Agatha Christie's Seven Dials",
    );
    expect(TitleText.title('[DE] Dark')).toBe('Dark');
    expect(TitleText.title('CSI: Miami')).toBe('CSI: Miami'); // colon stays
    expect(TitleText.title('EN|')).toBe('EN|'); // nothing left: unchanged
    expect(TitleText.title('Rock | Pop')).toBe('Rock | Pop');
  });
});
