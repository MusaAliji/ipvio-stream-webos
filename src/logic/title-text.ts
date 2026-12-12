/**
 * Display titles from the playlist, Android `TitleText` in `PlaylistLogic.kt` (1.4.8 `f4a0360`):
 * the providers' HTML characters resolved, a language tag at the start removed.
 * `short` comes with the detail screen (T-032).
 */

const ENT = /&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z]{2,8});/g;
// prettier-ignore
const NAMED: Record<string, string> = {
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ',
  ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  eacute: 'é', egrave: 'è', aacute: 'á', agrave: 'à', ccedil: 'ç', ntilde: 'ñ',
};
const LEAD = /^\s*(?:\|\s*[A-Za-z]{2,3}\s*\||[A-Za-z]{2,3}\s*\||\[\s*[A-Za-z]{2,3}\s*\])\s*/;

// No control characters and no lone surrogates.
const cp = (c: number): string | null =>
  Number.isNaN(c) || c < 32 || c > 0x10ffff || (c >= 0xd800 && c <= 0xdfff)
    ? null
    : String.fromCodePoint(c);

export const TitleText = {
  /** Resolves HTML characters, also double-encoded ones ("&amp;#039;"). Unknown ones stay. */
  decode(s: string): string {
    let t = s;
    for (let round = 0; round < 2 && t.includes('&'); round++) {
      t = t.replace(ENT, (m: string, k: string) => {
        if (k.startsWith('#x') || k.startsWith('#X')) return cp(parseInt(k.slice(2), 16)) ?? m;
        if (k.startsWith('#')) return cp(parseInt(k.slice(1), 10)) ?? m;
        return Object.prototype.hasOwnProperty.call(NAMED, k) ? NAMED[k]! : m;
      });
    }
    return t;
  },

  /** Title of a movie or series: HTML characters resolved, a "|EN|" tag at the start removed. */
  title(s: string): string {
    const d = TitleText.decode(s);
    if (!d.includes('|') && !d.includes('[')) return d;
    const m = LEAD.exec(d);
    if (!m) return d;
    const rest = d.slice(m[0].length).trim();
    return rest === '' ? d : rest;
  },
};
