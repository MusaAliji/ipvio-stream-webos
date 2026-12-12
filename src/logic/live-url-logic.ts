/**
 * A live channel recognised by its address, Android `LiveUrlLogic.kt` (1.4.8 `f4a0360`): Xtream
 * and Stalker live streams use a "/live/" segment, movies "/movie/" and series "/series/". A live
 * address is never a movie, even if its group name says "Movies".
 */
export const LiveUrlLogic = {
  isLiveUrl(url: string): boolean {
    return url.toLowerCase().includes('/live/');
  },

  /**
   * Xtream live address without the "/live/" segment: "http://host:port/user/pass/12345", with at
   * most ".ts" or ".m3u8". Movies and series of such panels always have "/movie/", "/series/" or a
   * video file extension.
   */
  isXtreamLiveTail(url: string): boolean {
    const qi = url.indexOf('?');
    const q = qi < 0 ? url.length : qi;
    const slash = q > 0 ? url.lastIndexOf('/', q - 1) : -1;
    if (slash < 0 || slash + 1 >= q) return false;
    let end = q;
    const dot = url.lastIndexOf('.', q - 1);
    if (dot > slash) {
      const ext = url.slice(dot + 1, q).toLowerCase();
      if (ext !== 'ts' && ext !== 'm3u8') return false;
      end = dot;
    }
    if (end <= slash + 1) return false;
    for (let i = slash + 1; i < end; i++) {
      const c = url.charCodeAt(i);
      if (c < 48 || c > 57) return false;
    }
    // host, user and password before the number: at least three more path segments
    let segs = 0;
    const scheme = url.indexOf('://');
    for (let i = scheme < 0 ? 0 : scheme + 3; i < slash; i++) if (url[i] === '/') segs++;
    return segs >= 2;
  },

  /** Live by address: "/live/" or the Xtream form without it, and never a movie or series address. */
  isLive(url: string): boolean {
    return (
      !url.includes('/movie/') &&
      !url.includes('/series/') &&
      (LiveUrlLogic.isLiveUrl(url) || LiveUrlLogic.isXtreamLiveTail(url))
    );
  },
};
