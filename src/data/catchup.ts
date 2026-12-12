import { type CatchupInfo, CatchupLogic } from '../logic/catchup-logic';
import type { LargeStore } from '../platform/large-store';
import { toIntOrNull } from '../logic/resume-logic';
import { javaHashCode } from './java-hash';

/**
 * The stored archive (catch-up) details of a playlist, the file part of Android `Catchup.kt`
 * (1.4.8 `f4a0360`): `pl_<hash>.cu`, so a start from the cache knows the archive without network.
 * Text as on Android: `#cu1`, `#tz` (server time zone), `#xt` (last Xtream query), `[m]` (details
 * from the M3U, [CatchupLogic.encode]), `[x]` (Xtream channel number → days). Kept in the
 * [LargeStore] as one string. The Xtream query and the time zone come with T-039.
 */

interface Saved {
  m3u: Map<string, CatchupInfo>;
  xt: Map<string, number>;
  tz: string | null;
  xtAt: number;
}

/** Android `Catchup.file`: hash of the trimmed address. */
export const catchupFile = (url: string): string => `pl_${javaHashCode(url.trim())}.cu`;

async function read(large: LargeStore, url: string): Promise<Saved> {
  const none: Saved = { m3u: new Map(), xt: new Map(), tz: null, xtAt: 0 };
  try {
    const text = await large.get<string>(catchupFile(url));
    if (typeof text !== 'string') return none;
    let tz: string | null = null;
    let at = 0;
    let m = '';
    const xt = new Map<string, number>();
    let sec = '';
    for (const line of text.split(/\r\n|\r|\n/)) {
      if (line.startsWith('#tz\t')) tz = line.slice(4).trim() === '' ? null : line.slice(4);
      else if (line.startsWith('#xt\t'))
        at = /^[+-]?\d{1,18}$/.test(line.slice(4)) ? Number(line.slice(4)) : 0;
      else if (line === '[m]' || line === '[x]') sec = line;
      else if (sec === '[m]') m += `${line}\n`;
      else if (sec === '[x]') {
        const p = line.split('\t');
        const days = p.length === 2 ? toIntOrNull(p[1]!) : null;
        if (days !== null) xt.set(p[0]!, days);
      }
    }
    return { m3u: CatchupLogic.decode(m), xt, tz, xtAt: at };
  } catch {
    return none;
  }
}

/** After parsing the playlist: remember the details from the M3U; the Xtream part stays. */
export async function saveParsed(
  large: LargeStore,
  url: string,
  m3u: ReadonlyMap<string, CatchupInfo>,
): Promise<void> {
  const old = await read(large, url);
  let s = '#cu1\n';
  if (old.tz !== null) s += `#tz\t${old.tz}\n`;
  s += `#xt\t${old.xtAt}\n[m]\n${CatchupLogic.encode(m3u)}[x]\n`;
  old.xt.forEach((v, k) => (s += `${k}\t${v}\n`));
  // Like Android: a failed write leaves no archive details, nothing else breaks.
  await large.set(catchupFile(url), s).catch(() => {});
}
