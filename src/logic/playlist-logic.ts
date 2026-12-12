/**
 * Playlist errors and texts, the parts of Android `PlaylistLogic.kt` (1.4.8 `f4a0360`) the
 * playlist store needs; the parser helpers (`normalizeUrl`, …) come with T-020.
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

export const PlaylistLogic = {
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
};
