import { toIntOrNull } from './resume-logic';

/**
 * Archive (catch-up) details from the playlist, the parse side of Android `CatchupLogic.kt`
 * (1.4.8 `f4a0360`): M3U attributes as in Kodi/TiviMate (catchup="default|append|shift|flussonic|xc",
 * catchup-days, catchup-source, the older timeshift="3" and tvg-rec="3") and the saved form.
 * Building archive addresses, the time window and the Xtream API part come with T-039.
 */

/** [mode] see [CatchupLogic] constants, [source] = the provider's template (catchup-source). */
export interface CatchupInfo {
  mode: number;
  days: number;
  source: string;
}

/** An Xtream channel from its live address: server, login, channel number, file extension. */
export interface XtreamLive {
  host: string;
  user: string;
  pass: string;
  id: string;
  ext: string;
}

const LIVE_RE = /^(https?:\/\/[^/]+)\/(?:live\/)?([^/]+)\/([^/]+)\/(\d+)(?:\.(\w+))?(?:\?.*)?$/;
const ATTR = new Map<string, RegExp>();

function attr(line: string, key: string): string | null {
  let re = ATTR.get(key);
  if (!re) ATTR.set(key, (re = new RegExp(`(?:^|\\s)${key.replace(/-/g, '\\-')}="([^"]*)"`)));
  const m = re.exec(line);
  return m ? m[1]! : null;
}

const clamp = (d: number) => Math.min(Math.max(d, 1), CatchupLogic.MAX_DAYS);

/** Derives a missing kind from the address and discards obviously unusable details. */
function finish(mode: number, days: number, source: string, url: string): CatchupInfo | null {
  // Header line of the list: the kind may stay open (-1), it follows per channel from its address
  if (url === '') return { mode, days: clamp(days), source };
  const { XC, DEFAULT, SHIFT } = CatchupLogic;
  const xt = CatchupLogic.xtreamLive(url) !== null;
  const m = mode > 0 ? mode : xt ? XC : SHIFT;
  if (m === XC && !xt && source === '') return null;
  if (m === DEFAULT && source === '' && !xt) return { mode: SHIFT, days: clamp(days), source: '' };
  return { mode: m, days: clamp(days), source };
}

export const CatchupLogic = {
  XC: 1,
  DEFAULT: 2,
  APPEND: 3,
  SHIFT: 4,
  FLUSSONIC: 5,
  MAX_DAYS: 14,
  /** Without a number of days (catchup="…" alone): offered this far back. */
  DEFAULT_DAYS: 3,

  xtreamLive(url: string): XtreamLive | null {
    const g = LIVE_RE.exec(url.trim());
    if (!g) return null;
    // Movie/series addresses have the same form but are not live channels
    if (g[2] === 'movie' || g[2] === 'series' || g[2] === 'timeshift') return null;
    return { host: g[1]!, user: g[2]!, pass: g[3]!, id: g[4]!, ext: g[5] || 'ts' };
  },

  modeOf(s: string | null): number | null {
    switch (s?.trim().toLowerCase()) {
      case 'xc':
        return CatchupLogic.XC;
      case 'default':
        return CatchupLogic.DEFAULT;
      case 'append':
        return CatchupLogic.APPEND;
      case 'shift':
      case 'timeshift':
        return CatchupLogic.SHIFT;
      case 'flussonic':
      case 'flussonic-hls':
      case 'flussonic-ts':
      case 'fs':
        return CatchupLogic.FLUSSONIC;
      default:
        return null;
    }
  },

  /** Quick pre-check before attributes are searched (most lines have none). */
  mentions(line: string): boolean {
    const l = line.toLowerCase();
    return l.includes('catchup') || l.includes('timeshift=') || l.includes('tvg-rec=');
  },

  /**
   * Catch-up from an #EXTINF line (or the #EXTM3U header line); [header] = defaults from the
   * head of the list. Null = no archive.
   */
  fromInfo(line: string, url: string, header: CatchupInfo | null = null): CatchupInfo | null {
    const has = CatchupLogic.mentions(line);
    if (!has && header === null) return null;
    const modeS = has ? (attr(line, 'catchup') ?? attr(line, 'catchup-type')) : null;
    const daysS = has
      ? (attr(line, 'catchup-days') ?? attr(line, 'timeshift') ?? attr(line, 'tvg-rec'))
      : null;
    const source = has ? (attr(line, 'catchup-source') ?? '') : '';
    if (modeS === null && daysS === null && source === '') {
      if (header === null) return null;
      return finish(header.mode, header.days, header.source, url);
    }
    const days = daysS === null ? null : toIntOrNull(daysS.trim());
    if (days !== null && days <= 0) return null;
    const mode =
      CatchupLogic.modeOf(modeS) ??
      (source !== '' ? CatchupLogic.DEFAULT : header !== null ? header.mode : -1);
    return finish(
      mode,
      days ?? header?.days ?? CatchupLogic.DEFAULT_DAYS,
      source || (header?.source ?? ''),
      url,
    );
  },

  /** One line per channel: id TAB kind TAB days TAB template. */
  encode(m: ReadonlyMap<string, CatchupInfo>): string {
    let s = '';
    m.forEach((i, id) => {
      s += `${id}\t${i.mode}\t${i.days}\t${i.source.replace(/[\t\n]/g, ' ')}\n`;
    });
    return s;
  },

  decode(s: string): Map<string, CatchupInfo> {
    const out = new Map<string, CatchupInfo>();
    for (const line of s.split(/\r\n|\r|\n/)) {
      const p = line.split('\t');
      if (p.length < 3 || p[0] === '') continue;
      const mode = toIntOrNull(p[1]!);
      const days = toIntOrNull(p[2]!);
      if (mode === null || days === null) continue;
      if (mode < CatchupLogic.XC || mode > CatchupLogic.FLUSSONIC || days <= 0) continue;
      out.set(p[0]!, { mode, days: Math.min(days, CatchupLogic.MAX_DAYS), source: p[3] ?? '' });
    }
    return out;
  },
};
