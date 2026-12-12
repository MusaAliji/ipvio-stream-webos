import { ParseStop } from './models';
import { isHostMismatch } from './tls-fallback-logic';

/**
 * Validation of playlist inputs and error texts, Android `PlaylistLogic.kt` (1.4.8 `f4a0360`).
 *
 * The errors are the ones webOS gives instead of Java's exception classes: a failed `fetch`
 * (`TypeError`) and Node's messages through the JS service ("getaddrinfo ENOTFOUND …",
 * "connect ECONNREFUSED …", OpenSSL texts), `Timed out` from the HTTP layer.
 */

/** A load failure whose message is shown as it is (a German key for `tr`). */
export class PlaylistError extends Error {
  constructor(
    message: string,
    readonly incomplete = false,
  ) {
    super(message);
  }
}

const HTTP_URL = /^https?:\/\/[^\s/?#:@]+(:\d{1,5})?([/?#]\S*)?$/i;
const CREDENTIALS = /^(https?:\/\/)[^/@\s]*@/i;
const MAX_LEN = 4096;

// Android `UnknownHostException`, `ConnectException`, `SSLException` from Node's messages.
const UNKNOWN_HOST = /ENOTFOUND|EAI_AGAIN/;
const REFUSED = /ECONNREFUSED/;
const TIMEOUT = /^Timed out$|ETIMEDOUT/;
const TLS = /certificate|SSL|EPROTO/i;
const NO_SPACE = /ENOSPC|No space left/i;
/** V8's out-of-memory messages (Android `OutOfMemoryError`). */
const OUT_OF_MEMORY = /Invalid (?:string|array|typed array) length|allocation failed/;
const PROGRAM = new Set(['RangeError', 'ReferenceError', 'SyntaxError', 'EvalError']);

/**
 * A fault of the app itself, not of the connection (Android: anything not an `IOException`). A
 * `TypeError` is one too, except `fetch`'s own network failures ("Failed to fetch", "network error", "Error in body stream").
 */
const program = (e: Error) =>
  PROGRAM.has(e.name) || (e.name === 'TypeError' && !/fetch|network|body stream/i.test(e.message));
const outOfMemory = (e: Error) => e.name === 'RangeError' && OUT_OF_MEMORY.test(e.message);

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Java `URLEncoder.encode(s, "UTF-8")`: space as "+", only `. - * _` kept. */
export const urlEncode = (s: string): string =>
  encodeURIComponent(s)
    .replace(/[!'()~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, '+');

export const PlaylistLogic = {
  /** Memory too small for the list: the add screen then offers "Choose languages". */
  TOO_BIG_HINT: 'Die Playlist ist zu groß für den Speicher dieses Geräts.',
  NO_SPACE:
    'Zu wenig freier Speicherplatz auf dem Gerät. Bitte Platz schaffen (z. B. unbenutzte Apps löschen) und erneut versuchen.',

  /** First element per key, order kept (the same movie in HD and 4K only once in the rows). */
  firstPerKey<T>(list: readonly T[], key: (x: T) => string): T[] {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const x of list) {
      const k = key(x);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(x);
      }
    }
    return out;
  },

  /** Cleaned address or null if it is not a valid http(s) address. Login data in the address is allowed. */
  normalizeUrl(raw: string): string | null {
    const u = raw.trim();
    if (u === '' || u.length > MAX_LEN) return null;
    // shortcut: a Stalker portal ("stalker:…") is refused here until T-061 ports `StalkerLogic`.

    // shortcut: an uploaded file in Android's app folder; T-064 points this at the webOS upload.
    if (u.startsWith('file:///'))
      return u.includes('/files/imports/') && u.toLowerCase().endsWith('.m3u') && !u.includes('..')
        ? u
        : null;
    return HTTP_URL.test(u.replace(CREDENTIALS, '$1')) ? u : null;
  },

  /** Xtream address from server, user and password (special characters encoded), or null if details are missing. */
  xtreamUrl(host: string, user: string, pass: string): string | null {
    let h = host.trim().replace(/\/+$/, '');
    const u = user.trim();
    const p = pass.trim();
    if (h === '' || u === '' || p === '') return null;
    if (!/^https?:\/\//i.test(h)) h = `http://${h}`;
    if (PlaylistLogic.normalizeUrl(h) === null) return null;
    return `${h}/get.php?username=${urlEncode(u)}&password=${urlEncode(p)}&type=m3u_plus&output=ts`;
  },

  httpError(code: number): string {
    if (code === 401 || code === 403)
      return `Zugang abgelehnt (${code}). Benutzername, Passwort oder Abo prüfen.`;
    if (code === 404) return 'Playlist nicht gefunden (404). Adresse prüfen.';
    if (code === 429 || code === 458 || code === 509)
      return `Der Anbieter begrenzt gerade die Verbindungen (${code}). Später erneut versuchen.`;
    if (code === 512)
      return 'Der Server des Anbieters lehnt die Verbindung ab (512). Meist ist die Server-Adresse nicht mehr aktuell oder gesperrt. Beim Anbieter nach der aktuellen Adresse fragen.';
    if (code >= 500 && code <= 599)
      return `Der Anbieter hat gerade ein Problem (${code}). Später erneut versuchen.`;
    return `Server antwortet mit Fehler ${code}.`;
  },

  /** Storage full (Node "ENOSPC", IndexedDB `QuotaExceededError`). */
  noSpace(e: unknown): boolean {
    return (e instanceof Error && e.name === 'QuotaExceededError') || NO_SPACE.test(message(e));
  },

  /** Is a retry worthwhile? Yes on a lost connection or timeout; no on a wrong address, certificate, full storage. */
  retryable(e: unknown): boolean {
    if (!(e instanceof Error)) return false;
    if (e instanceof PlaylistError || e instanceof ParseStop || e.name === 'AbortError')
      return false;
    if (program(e) || PlaylistLogic.noSpace(e)) return false;
    const m = e.message;
    return !UNKNOWN_HOST.test(m) && !REFUSED.test(m) && !TLS.test(m) && m !== 'Bad address';
  },

  /** Error text for the user (a German key). Never passes on a message from elsewhere: it can contain address and password. */
  friendlyError(e: unknown): string {
    if (e instanceof PlaylistError) return e.message || 'Laden fehlgeschlagen.';
    if (!(e instanceof Error)) return 'Laden fehlgeschlagen.';
    const m = e.message;
    if (UNKNOWN_HOST.test(m))
      return 'Server nicht gefunden. Adresse und Internetverbindung prüfen.';
    if (TIMEOUT.test(m)) return 'Zeitüberschreitung: Der Server antwortet nicht.';
    if (REFUSED.test(m)) return 'Keine Verbindung zum Server.';
    if (isHostMismatch(e))
      return 'Das Zertifikat des Anbieters passt nicht zur Server-Adresse. Beim Anbieter nach einer aktuellen Adresse fragen.';
    if (TLS.test(m)) return 'Sichere Verbindung fehlgeschlagen (Zertifikat).';
    if (m === 'Bad address') return 'Ungültige Adresse.';
    if (PlaylistLogic.noSpace(e)) return PlaylistLogic.NO_SPACE;
    if (outOfMemory(e)) return PlaylistLogic.TOO_BIG_HINT;
    if (program(e)) return `Laden fehlgeschlagen (${e.name}).`;
    return 'Verbindung unterbrochen. Bitte erneut versuchen.';
  },
};
