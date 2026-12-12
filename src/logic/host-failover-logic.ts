/**
 * Backup servers for Xtream logins, Android `HostFailoverLogic` (1.4.8 `f4a0360`).
 *
 * A group = main server + any number of backup servers of the same provider (same user name
 * and password, only a different address). Every URL the app builds for a playlist (playlist,
 * TV guide, streams, catch-up) starts with the main server's address; when it fails, only that
 * prefix is swapped for a backup server's.
 */

// `[^\t\n\v\f\r /?#]` is Java's `[^\s/?#]` (ASCII whitespace only).
const BASE = /^https?:\/\/[^\t\n\v\f\r /?#]+(?:\/[^\t\n\v\f\r ?#]*)?$/i;

const trimEndSlash = (s: string) => s.replace(/\/+$/, '');
const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const HostFailoverLogic = {
  /** Input as in the server field ("server.tld:8080" becomes "http://server.tld:8080"); null = invalid or empty. */
  normalize(s: string): string | null {
    let h = trimEndSlash(s.trim());
    if (h === '') return null;
    if (!/^https?:\/\//i.test(h)) h = `http://${h}`;
    return BASE.test(h) ? h : null;
  },

  /** Index of the address in [bases] that [url] starts with (the longest if several match), otherwise -1. */
  baseIndex(url: string, bases: readonly string[]): number {
    let best = -1;
    bases.forEach((b, i) => {
      if (!sameText(url.slice(0, b.length), b)) return;
      if (url.length !== b.length && !'/?#'.includes(url[b.length]!)) return;
      if (best < 0 || b.length > bases[best]!.length) best = i;
    });
    return best;
  },

  /**
   * URLs to try, in order: first on the last working server ([active]), then on the others.
   * If [url] belongs to no group, only [url] itself.
   */
  candidates(url: string, bases: readonly string[], active: number): string[] {
    const i = HostFailoverLogic.baseIndex(url, bases);
    if (i < 0 || bases.length < 2) return [url];
    const rest = url.slice(bases[i]!.length);
    const first = Math.min(Math.max(active, 0), bases.length - 1);
    return [bases[first]!, ...bases.filter((_, k) => k !== first)].map((b) => b + rest);
  },

  /** Main server + valid, distinct backup servers in the order entered; empty entries are dropped. */
  group(primary: string, backups: readonly string[]): string[] {
    const out = [trimEndSlash(primary)];
    for (const b of backups) {
      const n = HostFailoverLogic.normalize(b);
      if (n !== null && !out.some((o) => sameText(o, n))) out.push(n);
    }
    return out;
  },

  /**
   * The group [url] belongs to, or null when failover must not apply.
   *
   * [groups] has one entry per Xtream playlist, `[main, backup1, …]`, including playlists
   * without backups (size 1). The request carries the credentials of one playlist, so it must
   * only ever be retried on servers entered for that playlist:
   * - A URL on the main server of a playlist belongs to that playlist. If that playlist has no
   *   backups, there is no failover, even when the same address is a backup of another playlist.
   * - A URL that only matches a backup server (after a failover, or a stream URL from a playlist
   *   loaded through a backup) belongs to that group, but only if every matching group has the
   *   same main server. Otherwise it is ambiguous and gets no failover.
   */
  pickGroup(url: string, groups: readonly (readonly string[])[]): readonly string[] | null {
    const asMain = groups.filter(
      (g) => g.length > 0 && HostFailoverLogic.baseIndex(url, g.slice(0, 1)) === 0,
    );
    if (asMain.length > 0) return asMain.find((g) => g.length > 1) ?? null;
    const asBackup = groups.filter((g) => g.length > 1 && HostFailoverLogic.baseIndex(url, g) > 0);
    if (asBackup.length === 0) return null;
    if (new Set(asBackup.map((g) => g[0]!.toLowerCase())).size > 1) return null;
    return asBackup[0]!;
  },
};
