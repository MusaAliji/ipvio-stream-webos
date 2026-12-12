import { describe, expect, it } from 'vitest';
import { ParseStop } from './models';
import { PlaylistError, PlaylistLogic } from './playlist-logic';

// Ported from Android `PlaylistLogicTest.kt` (1.4.8 `f4a0360`): `adressen`,
// `xtreamKodiertSonderzeichen`, `fehlertexteZeigenNieDieAdresse` and `Runde14ListTest.ersterJeSchluessel`.
// `PinGuard` comes with the parental lock (T-056). The error cases use the errors webOS gives:
// `fetch` and Node's messages through the JS service instead of Java exception classes.

const err = (message: string, name?: string) => {
  const e = new Error(message);
  if (name) e.name = name;
  return e;
};

describe('PlaylistLogic', () => {
  it('normalises addresses', () => {
    expect(PlaylistLogic.normalizeUrl('  http://a.tv/get.php?x=1 ')).toBe(
      'http://a.tv/get.php?x=1',
    );
    expect(PlaylistLogic.normalizeUrl('https://a.tv:8080/list.m3u')).toBe(
      'https://a.tv:8080/list.m3u',
    );
    expect(PlaylistLogic.normalizeUrl('http://u:p@a.tv/x')).toBe('http://u:p@a.tv/x');
    expect(PlaylistLogic.normalizeUrl('')).toBeNull();
    expect(PlaylistLogic.normalizeUrl('a.tv/list.m3u')).toBeNull();
    expect(PlaylistLogic.normalizeUrl('file:///sdcard/x.m3u')).toBeNull();
    expect(PlaylistLogic.normalizeUrl('javascript:alert(1)')).toBeNull();
    expect(PlaylistLogic.normalizeUrl('http://')).toBeNull();
    expect(PlaylistLogic.normalizeUrl('http://a b.tv/x')).toBeNull();
  });

  it('encodes special characters in an Xtream address', () => {
    expect(PlaylistLogic.xtreamUrl('server.tv:8080/', ' max ', 'p&ss#1+2')).toBe(
      'http://server.tv:8080/get.php?username=max&password=p%26ss%231%2B2&type=m3u_plus&output=ts',
    );
    expect(
      PlaylistLogic.xtreamUrl('https://s.tv', 'a', 'b')!.startsWith('https://s.tv/get.php'),
    ).toBe(true);
    expect(PlaylistLogic.xtreamUrl('', 'a', 'b')).toBeNull();
    expect(PlaylistLogic.xtreamUrl('s.tv', '', 'b')).toBeNull();
    expect(PlaylistLogic.xtreamUrl('s.tv', 'a', ' ')).toBeNull();
    // Java `URLEncoder`: space as "+", "*" kept, "~" and "'" encoded
    expect(PlaylistLogic.xtreamUrl('s.tv', 'a b', "x*~'")).toBe(
      'http://s.tv/get.php?username=a+b&password=x*%7E%27&type=m3u_plus&output=ts',
    );
  });

  it('never shows the address in an error text', () => {
    const secret = 'http://s.tv/get.php?username=max&password=geheim';
    const list = [
      err(`Expected URL scheme but was ${secret}`),
      err('getaddrinfo ENOTFOUND s.tv'),
      err(`timeout ${secret}`),
      new TypeError('Failed to fetch'),
      err(`unexpected end of stream on ${secret}`),
      err(secret, 'RangeError'),
      secret,
    ];
    for (const e of list) expect(PlaylistLogic.friendlyError(e)).not.toContain('geheim');
    expect(
      PlaylistLogic.friendlyError(new PlaylistError('Keine Sender in der Playlist gefunden.')),
    ).toBe('Keine Sender in der Playlist gefunden.');
    expect(PlaylistLogic.httpError(403)).toContain('403');
  });

  it('names the cause of a failed connection', () => {
    const f = PlaylistLogic.friendlyError;
    expect(f(err('getaddrinfo ENOTFOUND s.tv'))).toBe(
      'Server nicht gefunden. Adresse und Internetverbindung prüfen.',
    );
    expect(f(err('Timed out'))).toBe('Zeitüberschreitung: Der Server antwortet nicht.');
    expect(f(err('connect ECONNREFUSED 10.0.0.1:80'))).toBe('Keine Verbindung zum Server.');
    expect(
      f(err("Hostname/IP does not match certificate's altnames: Host: a. is not in the cert")),
    ).toBe(
      'Das Zertifikat des Anbieters passt nicht zur Server-Adresse. Beim Anbieter nach einer aktuellen Adresse fragen.',
    );
    expect(f(err('certificate has expired'))).toBe(
      'Sichere Verbindung fehlgeschlagen (Zertifikat).',
    );
    expect(f(err('Bad address'))).toBe('Ungültige Adresse.');
    expect(f(err('quota', 'QuotaExceededError'))).toBe(PlaylistLogic.NO_SPACE);
    expect(f(err('read ECONNRESET'))).toBe('Verbindung unterbrochen. Bitte erneut versuchen.');
    expect(f(new TypeError('Failed to fetch'))).toBe(
      'Verbindung unterbrochen. Bitte erneut versuchen.',
    );
    expect(f(new TypeError('network error'))).toBe(
      'Verbindung unterbrochen. Bitte erneut versuchen.',
    );
    // a fault of the app itself (Android: not an IOException), never shown as a lost connection
    expect(f(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(
      'Laden fehlgeschlagen (TypeError).',
    );
    expect(f(err('x', 'RangeError'))).toBe('Laden fehlgeschlagen (RangeError).');
    // out of memory (Android `OutOfMemoryError`): the add screen then offers fewer languages
    expect(f(new RangeError('Invalid string length'))).toBe(PlaylistLogic.TOO_BIG_HINT);
    expect(f(new RangeError('Array buffer allocation failed'))).toBe(PlaylistLogic.TOO_BIG_HINT);
  });

  it('retries only a lost connection or a timeout', () => {
    const r = PlaylistLogic.retryable;
    expect(r(err('read ECONNRESET'))).toBe(true);
    expect(r(err('Timed out'))).toBe(true);
    expect(r(new TypeError('Failed to fetch'))).toBe(true);
    expect(r(new PlaylistError('x'))).toBe(false);
    expect(r(new ParseStop('Speicher'))).toBe(false);
    expect(r(err('Cancelled', 'AbortError'))).toBe(false);
    expect(r(err('getaddrinfo ENOTFOUND s.tv'))).toBe(false);
    expect(r(err('connect ECONNREFUSED 10.0.0.1:80'))).toBe(false);
    expect(r(err('self signed certificate'))).toBe(false);
    expect(r(err('Bad address'))).toBe(false);
    expect(r(err('write ENOSPC'))).toBe(false);
    expect(r(err('x', 'RangeError'))).toBe(false);
    expect(r(new RangeError('Invalid array length'))).toBe(false);
    expect(r(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false);
  });

  it('keeps the first element per key', () => {
    expect(PlaylistLogic.firstPerKey(['a1', 'b1', 'a2', 'c1', 'b2'], (s) => s.slice(0, 1))).toEqual(
      ['a1', 'b1', 'c1'],
    );
    expect(PlaylistLogic.firstPerKey([] as string[], (s) => s)).toEqual([]);
  });
});
