import type { PlayReq } from '../logic/nav-logic';
import { ResumeLogic, type EpPos } from '../logic/resume-logic';
import type { KeyValueStore } from '../platform/storage';
import { openPrefs } from './prefs';

/**
 * "Continue watching" and progress per episode, ported from Android `Store.kt`
 * (`WatchStore`, `EpProgress`, `ResumeLog`) and `PlayerScreen.saveProgress`
 * (1.4.8 `f4a0360`). Files, keys and value formats are Android's, so backups
 * carry them: `ipvio_watch` `e`, `ipvio_eprog` per series, `ipvio_resumelog` `l`,
 * all scoped per profile.
 *
 * Unlike Android these keep no copy in memory: each call reads the file (at
 * most 30 entries, or one series line), so there is nothing to reload after a
 * restore or a sync. A screen that shows the list re-reads it when it opens.
 */

/**
 * Resume point (Android `Entry`). For series: [season]/[ep]; [next] = the
 * previous episode was watched to the end, the next one is offered (position 0).
 */
export interface WatchEntry {
  itemId: string;
  title: string;
  url: string;
  /** Position, length (0 = unknown) and time saved, in ms. */
  pos: number;
  dur: number;
  ts: number;
  season: number;
  ep: number;
  next: boolean;
}

const MAX_ENTRIES = 30;
const MAX_LOG = 25;
const MAX_SERIES = 400;
/** Length (seconds) of the placeholder progress that marks an episode as watched by hand. */
const MARK_SECONDS = 60;

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

/** "dd.MM. HH:mm:ss" in local time, as `ResumeLog.add` formats it. */
function stamp(now: number): string {
  const d = new Date(now);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}. ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/**
 * Small log for troubleshooting "Continue watching" (Settings > Diagnostics):
 * German messages, translated on display (T-058). Only titles and times, no addresses.
 */
export function resumeLog(store: KeyValueStore, profile: number) {
  const prefs = () => openPrefs(store, 'ipvio_resumelog', profile);
  const lines = (): string[] => (prefs().getString('l') ?? '').split('\n').filter((l) => l.trim());
  return {
    lines,
    add(msg: string, now = Date.now()): void {
      const l = [`${stamp(now)}  ${msg}`, ...lines()].slice(0, MAX_LOG);
      prefs().edit().putString('l', l.join('\n')).apply();
    },
  };
}

export function watchStore(store: KeyValueStore, profile: number) {
  const prefs = () => openPrefs(store, 'ipvio_watch', profile);

  /** Stops at the first broken entry and keeps those before it, like Android's `read`. */
  const entries = (): WatchEntry[] => {
    const out: WatchEntry[] = [];
    let a: unknown;
    try {
      a = JSON.parse(prefs().getString('e') ?? '[]');
    } catch {
      return out;
    }
    if (!Array.isArray(a)) return out;
    for (const o of a as Record<string, unknown>[]) {
      if (!o || typeof o.i !== 'string' || typeof o.t !== 'string' || typeof o.u !== 'string')
        break;
      if (!isInt(o.p) || !isInt(o.d) || !isInt(o.ts)) break;
      out.push({
        itemId: o.i,
        title: o.t,
        url: o.u,
        pos: o.p,
        dur: o.d,
        ts: o.ts,
        season: isInt(o.s) ? o.s : 0,
        ep: isInt(o.e) ? o.e : 0,
        next: o.n === true,
      });
    }
    return out;
  };

  const persist = (list: WatchEntry[]): void => {
    const a = list.map((x) => ({
      i: x.itemId,
      t: x.title,
      u: x.url,
      p: x.pos,
      d: x.dur,
      ts: x.ts,
      s: x.season,
      e: x.ep,
      n: x.next,
    }));
    prefs().edit().putString('e', JSON.stringify(a)).apply();
  };

  return {
    entries,

    /**
     * Remembers the state. Watched to the end: for series [next] (the next episode) is offered,
     * otherwise the entry disappears. Under 30 seconds nothing changes – a short look does not
     * delete an old resume point.
     */
    save(e: WatchEntry, next: WatchEntry | null = null, now = Date.now()): void {
      // shortcut: private categories (no resume point, no log line) come with T-034 (`PrivateCats.isPrivateId`).
      const log = resumeLog(store, profile);
      const fin = ResumeLogic.finished(e.pos, e.dur);
      const list = entries();
      const old = list.find((x) => x.itemId === e.itemId);
      const what = `${e.title.slice(0, 40)} #${e.itemId.slice(-4)} ${Math.trunc(e.pos / 1000)}s/${Math.trunc(e.dur / 1000)}s`;
      if (
        !ResumeLogic.shouldSave(!!old, old?.season ?? 0, old?.ep ?? 0, e.season, e.ep, e.pos, fin)
      ) {
        if (e.pos > 5000) log.add(`übergangen: ${what}`, now);
        return;
      }
      if (
        e.pos > 5000 &&
        (fin || !old || old.season !== e.season || old.ep !== e.ep || e.pos - old.pos > 60_000)
      )
        log.add(
          (fin ? 'fertig: ' : 'gemerkt: ') +
            what +
            (fin && next ? `  → als Nächstes S${next.season}E${next.ep}` : ''),
          now,
        );
      const rest = list.filter((x) => x.itemId !== e.itemId);
      const head = !fin ? [e] : next ? [{ ...next, pos: 0, dur: 0, next: true }] : [];
      persist([...head, ...rest].slice(0, MAX_ENTRIES));
    },

    /** Remove from "Continue watching" (menu key on the card). */
    remove(itemId: string): void {
      const list = entries();
      const left = list.filter((x) => x.itemId !== itemId);
      if (left.length !== list.length) persist(left);
    },

    /** Removes several titles at once (a category was made private). */
    removeAll(ids: ReadonlySet<string>): void {
      const list = entries();
      const left = list.filter((x) => !ids.has(x.itemId));
      if (left.length !== list.length) persist(left);
    },
  };
}

/**
 * Progress per episode (bars and "watched" in the episode list), one line per
 * series: `<time>|s:e:pos:dur;…`. A movie uses season 0, episode 0. The 400 most
 * recently watched series are kept.
 */
export function epProgress(store: KeyValueStore, profile: number) {
  const prefs = () => openPrefs(store, 'ipvio_eprog', profile);
  const of = (seriesId: string): Map<number, EpPos> => {
    const v = prefs().getString(seriesId);
    return ResumeLogic.decode(v === null ? null : v.slice(v.indexOf('|') + 1));
  };

  const write = (seriesId: string, m: Map<number, EpPos>, now: number): void => {
    const p = prefs();
    const e = p.edit().putString(seriesId, `${now}|${ResumeLogic.encode(m)}`);
    // Counted before this put, as on Android (`p.all` is read before `apply`).
    const all = p.all();
    const keys = Object.keys(all);
    if (keys.length > MAX_SERIES) {
      // forget the oldest series
      const time = (k: string) => {
        const v = all[k];
        const n = typeof v === 'string' ? Number(v.split('|')[0]) : NaN;
        return Number.isFinite(n) ? n : 0;
      };
      keys
        .filter((k) => k !== seriesId)
        .map((k, i) => ({ k, i, t: time(k) }))
        // Index tie-break: a stable sort like Kotlin's `sortedBy` (Chromium 53's `sort` is not).
        .sort((a, b) => a.t - b.t || a.i - b.i)
        .slice(0, keys.length - MAX_SERIES)
        .forEach((x) => e.remove(x.k));
    }
    e.apply();
  };

  return {
    of,

    put(
      seriesId: string,
      season: number,
      ep: number,
      posMs: number,
      durMs: number,
      now = Date.now(),
    ): void {
      // shortcut: private categories are skipped from T-034 (`PrivateCats.isPrivateId`).
      if (durMs <= 0) return;
      const m = of(seriesId);
      const v = { pos: Math.trunc(posMs / 1000), dur: Math.trunc(durMs / 1000) };
      const k = ResumeLogic.key(season, ep);
      const old = m.get(k);
      // Once seen stays seen (peeking again does not reset the check mark)
      if (old && ResumeLogic.done(old) && !ResumeLogic.done(v)) return;
      if (old && old.pos === v.pos && old.dur === v.dur) return;
      m.set(k, v);
      write(seriesId, m, now);
    },

    /** Marks episodes ([keys] = `ResumeLogic.key`) as watched by hand, or resets them to "not watched". */
    mark(seriesId: string, keys: readonly number[], seen: boolean, now = Date.now()): void {
      const m = of(seriesId);
      for (const k of keys) {
        if (seen) m.set(k, { pos: MARK_SECONDS, dur: MARK_SECONDS });
        else m.delete(k);
      }
      if (m.size === 0) prefs().edit().remove(seriesId).apply();
      else write(seriesId, m, now);
    },

    clear(): void {
      prefs().edit().clear().apply();
    },
  };
}

/** What the player needs from the request to remember its position. */
export type ProgressReq = Pick<PlayReq, 'title' | 'url' | 'itemId' | 'live' | 'season' | 'episode'>;

/**
 * Android `PlayerScreen.saveProgress`: runs every 5 seconds, when the app is
 * hidden and when the player closes. Live and catch-up remember nothing.
 */
export function saveProgress(
  store: KeyValueStore,
  profile: number,
  req: ProgressReq,
  /** The item is in the loaded playlist (Android `seriesItem != null`, set for movies too). */
  listed: boolean,
  posMs: number,
  durMs: number,
  now = Date.now(),
): void {
  if (req.live) return;
  // Duration unknown (some provider streams report none): remember the position anyway,
  // otherwise "Continue watching" would stay on the old episode.
  const d = Math.max(durMs, 0);
  if (posMs <= 0) return;
  const hasEp = req.season > 0 || req.episode > 0;
  // Progress of this episode (bar/check mark in the episode list)
  if (listed && hasEp)
    epProgress(store, profile).put(req.itemId, req.season, req.episode, posMs, d, now);
  // Movie: progress under (0, 0). As on Android only when the item is not in the playlist.
  if (!listed && !hasEp) epProgress(store, profile).put(req.itemId, 0, 0, posMs, d, now);
  // shortcut: no "next episode" entry until the player knows the episode list (T-044).
  watchStore(store, profile).save(
    {
      itemId: req.itemId,
      title: req.title,
      url: req.url,
      pos: Math.trunc(posMs),
      dur: Math.trunc(d),
      ts: now,
      season: req.season,
      ep: req.episode,
      next: false,
    },
    null,
    now,
  );
}
