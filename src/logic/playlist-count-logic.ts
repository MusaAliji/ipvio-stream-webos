/**
 * Live channels, movies and series of one loaded playlist, stored once per load (`cnt_<hash>`).
 * Android `PlaylistCountLogic.kt` (1.4.8 `f4a0360`).
 */
export interface TypeCounts {
  live: number;
  movies: number;
  series: number;
}

export const PlaylistCountLogic = {
  /** Stored form: "live,movies,series". */
  encode(c: TypeCounts): string {
    return `${c.live},${c.movies},${c.series}`;
  },

  /** Null if missing or broken (then nothing is shown). */
  decode(s: string | null): TypeCounts | null {
    if (s === null) return null;
    const parts = s.split(',');
    if (parts.length !== 3) return null;
    const n = parts.map((p) => p.trim());
    // Kotlin `toIntOrNull`: an optional sign and digits, within the int range.
    if (!n.every((p) => /^[+-]?\d{1,10}$/.test(p) && Math.abs(Number(p)) <= 0x7fffffff))
      return null;
    const [live, movies, series] = n.map(Number) as [number, number, number];
    if (live < 0 || movies < 0 || series < 0) return null;
    return { live, movies, series };
  },

  /** Line for the settings list; the labels come from the caller. */
  summary(c: TypeCounts, liveLabel: string, moviesLabel: string, seriesLabel: string): string {
    return `${liveLabel}: ${c.live}  ·  ${moviesLabel}: ${c.movies}  ·  ${seriesLabel}: ${c.series}`;
  },
};
