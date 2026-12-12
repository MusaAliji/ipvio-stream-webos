import { describe, expect, it } from 'vitest';
import { LinePump } from './line-pump';

// No Android test exists for `LinePump`; the expected lines are those of Java's `BufferedReader.readLine`.

/** Feeds [text] in pieces of [size] bytes and returns the lines. */
function lines(text: string | Uint8Array, size: number, charset?: string): string[] {
  const bytes = typeof text === 'string' ? new TextEncoder().encode(text) : text;
  const out: string[] = [];
  const p = new LinePump((l) => out.push(l), charset);
  for (let i = 0; i < bytes.length; i += size) p.push(bytes.subarray(i, i + size));
  p.end();
  return out;
}

describe('LinePump', () => {
  it('splits like readLine, in any chunk size', () => {
    const text = '#EXTM3U\r\n#EXTINF:-1,Ä Ö Ü 日本\nhttp://h/1.ts\r\rlast';
    for (const size of [1, 2, 3, 5, 1000])
      expect(lines(text, size), String(size)).toEqual([
        '#EXTM3U',
        '#EXTINF:-1,Ä Ö Ü 日本',
        'http://h/1.ts',
        '',
        'last',
      ]);
  });

  it('a trailing line break adds no empty line', () => {
    expect(lines('a\nb\n', 1)).toEqual(['a', 'b']);
    expect(lines('a\r\n', 1)).toEqual(['a']);
    expect(lines('a\r', 1)).toEqual(['a']);
    expect(lines('a\n\n', 1)).toEqual(['a', '']);
    expect(lines('', 1)).toEqual([]);
  });

  it('decodes the given charset and falls back to UTF-8', () => {
    expect(lines(new Uint8Array([0x47, 0x72, 0xf6, 0xdf, 0x65]), 1, 'iso-8859-1')).toEqual([
      'Größe',
    ]);
    expect(lines('Größe', 1, 'no-such-charset')).toEqual(['Größe']);
  });

  it('counts the lines', () => {
    const p = new LinePump(() => {});
    p.push(new TextEncoder().encode('a\nb\nc'));
    p.end();
    expect(p.lines).toBe(3);
  });
});
