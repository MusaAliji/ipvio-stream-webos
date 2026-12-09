/**
 * Pure helpers of the player, port of Android `PlayerLogic.kt` (1.4.8
 * `f4a0360`). Strings are the German dictionary keys, as on Android; the caller
 * translates them. `langLabel` is left to T-043 (it needs `Intl.DisplayNames`,
 * which Chromium 53 lacks).
 */

const two = (n: number): string => (n < 10 ? '0' : '') + n;

function hms(ms: number, padMinutes: boolean): string {
  const s = Math.max(Math.trunc(ms / 1000), 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = two(s % 60);
  if (h > 0) return `${h}:${two(m)}:${sec}`;
  return `${padMinutes ? two(m) : m}:${sec}`;
}

/** 3725000 ms -> "1:02:05", 125000 -> "02:05" */
export const fmtTime = (ms: number): string => hms(ms, true);

/** Short form for jumps: 30000 -> "0:30", 160000 -> "2:40" */
export const fmtShort = (ms: number): string => hms(ms, false);

/** "+2:40" or "−0:30" */
export const fmtDelta = (ms: number): string => (ms >= 0 ? '+' : '−') + fmtShort(Math.abs(ms));

/** Fast seeking: level 0..4 depending on how long a direction key is held. */
export function turboLevel(holdMs: number): number {
  if (holdMs < 500) return 0;
  if (holdMs < 1200) return 1;
  if (holdMs < 2200) return 2;
  return holdMs < 3500 ? 3 : 4;
}

/** Jump per step: level 0 = configured size, higher levels a fraction of the length. */
export function turboStepMs(level: number, stepMs: number, durMs: number): number {
  if (level <= 0) return stepMs;
  const d = durMs > 0 ? durMs : 3_600_000;
  const frac = Math.floor(d / (level === 1 ? 60 : level === 2 ? 30 : level === 3 ? 15 : 8));
  return Math.max(stepMs * (level + 1), frac);
}

/** Clock time (seconds since 1970) at which the title ends at the current speed. */
export function endClockSec(nowMs: number, remainMs: number, speed: number): number {
  const sp = speed > 0 ? speed : 1;
  return Math.floor((nowMs + Math.trunc(Math.max(remainMs, 0) / sp)) / 1000);
}

export function qualityName(h: number): string {
  if (h >= 2160) return '4K';
  if (h >= 1440) return '2K';
  if (h >= 1080) return 'FHD';
  return h >= 720 ? 'HD' : 'SD';
}

export function rankQ(q: string): number {
  return ['HD', 'FHD', '2K', '4K'].indexOf(q) + 1;
}

export function codecName(mime: string | null | undefined): string {
  if (mime == null) return '';
  const names: [string, string][] = [
    ['avc', 'H.264'], ['hevc', 'HEVC'], ['av01', 'AV1'], ['vp9', 'VP9'], ['mpeg2', 'MPEG-2'],
    ['mp4a', 'AAC'], ['eac3', 'E-AC-3'], ['ac-3', 'AC-3'],
  ]; // prettier-ignore
  const hit = names.find(([k]) => mime.includes(k));
  if (hit) return hit[1];
  const i = mime.indexOf('/');
  return i < 0 ? mime : mime.slice(i + 1);
}

export function channelLabel(n: number): string {
  if (n === 1) return 'Mono';
  if (n === 2) return 'Stereo';
  if (n === 6) return '5.1';
  if (n === 8) return '7.1';
  return n > 0 ? `${n} Kanäle` : '';
}

/** A show of the TV guide (Android `EpgEntry`, `CatchupLogic.kt`); times in seconds since 1970. */
export interface EpgEntry {
  title: string;
  desc: string;
  start: number;
  end: number;
}

/** XMLTV time ("20261019132500 +0200", no zone = UTC) -> seconds since 1970. */
export function xmltvTime(s: string | null | undefined): number | null {
  if (s == null) return null;
  const t = s.trim();
  if (!/^\d{14}/.test(t)) return null;
  const n = (a: number, b: number): number => Number(t.slice(a, b));
  const [y, mo, d, h, mi, se] = [n(0, 4), n(4, 6), n(6, 8), n(8, 10), n(10, 12), n(12, 14)];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 60) return null;
  let off = 0;
  const rest = t.slice(14).trim();
  if (rest.length >= 5 && (rest[0] === '+' || rest[0] === '-')) {
    if (!/^\d{2}$/.test(rest.slice(1, 3)) || !/^\d{2}$/.test(rest.slice(3, 5))) return null;
    off =
      (rest[0] === '-' ? -1 : 1) *
      (Number(rest.slice(1, 3)) * 3600 + Number(rest.slice(3, 5)) * 60);
  }
  // Days since 1970 (proleptic Gregorian), Android's arithmetic: no Date.UTC year-0..99 quirk.
  const yy = mo <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (mo + (mo > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  const days = era * 146097 + doe - 719468;
  return days * 86400 + h * 3600 + mi * 60 + se - off;
}

/** Plausible show times (protection against broken guide data). */
export function epgSane(start: number, end: number): boolean {
  if (end <= start || end - start > 12 * 3600) return false;
  const now = Math.floor(Date.now() / 1000);
  return start <= now + 7 * 86400 && end <= now + 8 * 86400;
}

/** Sorts shows, drops broken times, and shortens the earlier of two overlapping shows. */
export function cleanEpg(src: EpgEntry[]): EpgEntry[] {
  const sorted = src
    .filter((e) => e.end > e.start && epgSane(e.start, e.end))
    .map((e, i) => ({ e, i }))
    // Index as tie-break: Chromium 53's sort is not stable, Kotlin's sortedBy is.
    .sort((a, b) => a.e.start - b.e.start || a.i - b.i)
    .map((x) => x.e);
  const out: EpgEntry[] = [];
  for (const e of sorted) {
    const last = out[out.length - 1];
    if (last && e.start < last.end) {
      if (e.end <= last.end) continue;
      if (e.start - last.start < 60) {
        out[out.length - 1] = e;
        continue;
      }
      out[out.length - 1] = { ...last, end: e.start };
    }
    out.push(e);
  }
  return out;
}

export function speedLabel(s: number): string {
  const labels: Record<string, string> = {
    '0.5': '0,5×',
    '0.75': '0,75×',
    '1': '1× (Normal)',
    '1.25': '1,25×',
    '1.5': '1,5×',
  };
  return labels[String(s)] ?? '2×';
}

/** Responses where a retry brings nothing (login, subscription or address wrong). */
export const isPermanentHttp = (status: number): boolean =>
  [401, 403, 404, 410, 451].includes(status);

/**
 * Media3 `PlaybackException` error codes used by `playbackErrorText`. The
 * engines map their errors onto these (`src/player/`).
 */
export const PlaybackErrorCodes = {
  IO_NETWORK_CONNECTION_FAILED: 2001,
  IO_NETWORK_CONNECTION_TIMEOUT: 2002,
  PARSING_CONTAINER_MALFORMED: 3001,
  PARSING_MANIFEST_MALFORMED: 3002,
  PARSING_CONTAINER_UNSUPPORTED: 3003,
  DECODER_INIT_FAILED: 4001,
  DECODING_FAILED: 4003,
  DECODING_FORMAT_EXCEEDS_CAPABILITIES: 4004,
  DECODING_FORMAT_UNSUPPORTED: 4005,
} as const;

/** Understandable error message with a hint. Never shows the stream address. */
export function playbackErrorText(
  code: number,
  status: number,
  live: boolean,
  tls = false,
): string {
  const C = PlaybackErrorCodes;
  if (tls)
    return 'Das Zertifikat des Anbieters passt nicht zur Server-Adresse. Beim Anbieter nach einer aktuellen Adresse fragen.';
  if (status === 401 || status === 403)
    return `Zugang abgelehnt (${status}). Benutzername, Passwort oder Abo beim Anbieter prüfen.`;
  if (status === 404 || status === 410)
    return live
      ? 'Dieser Sender ist beim Anbieter nicht mehr vorhanden.'
      : 'Dieser Titel ist beim Anbieter nicht mehr vorhanden.';
  if (status === 429 || status === 458 || status === 509)
    return 'Maximale Verbindungen des Anbieters erreicht. Anderes Gerät oder Profil beenden und erneut versuchen.';
  if (status === 512)
    return 'Der Server des Anbieters lehnt die Verbindung ab (512). Meist ist die Server-Adresse nicht mehr aktuell oder gesperrt.';
  if (status >= 500 && status <= 599)
    return `Der Anbieter hat gerade ein Problem (${status}). Später erneut versuchen.`;
  if (status >= 400) return `Der Anbieter lehnt die Wiedergabe ab (${status}).`;
  if (code === C.IO_NETWORK_CONNECTION_FAILED || code === C.IO_NETWORK_CONNECTION_TIMEOUT)
    return 'Keine Verbindung zum Anbieter. Internet und Netzwerk prüfen.';
  if (
    code === C.DECODER_INIT_FAILED ||
    code === C.DECODING_FAILED ||
    code === C.DECODING_FORMAT_UNSUPPORTED
  )
    return 'Dieses Videoformat kann das Gerät nicht abspielen.';
  if (
    code === C.PARSING_CONTAINER_MALFORMED ||
    code === C.PARSING_MANIFEST_MALFORMED ||
    code === C.PARSING_CONTAINER_UNSUPPORTED
  )
    return 'Der Stream ist fehlerhaft oder wird nicht unterstützt.';
  return 'Wiedergabe nicht möglich.';
}

/** Retry rules for loading streams (Android `IptvRetryRules`). */
export const IptvRetryRules = {
  RETRIES: 6,
  /** Client errors except timeout (408) and too many requests (429): another attempt is pointless. */
  isFinalStatus: (code: number): boolean =>
    code >= 400 && code <= 499 && code !== 408 && code !== 429,
};

/** Hint when a stream has a format the player cannot open (Android `PlayerLogic.MSG_FORMAT`). */
export const MSG_FORMAT = 'Dieses Stream-Format wird nicht unterstützt.';
