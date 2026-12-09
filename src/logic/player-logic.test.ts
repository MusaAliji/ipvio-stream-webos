import { describe, expect, it } from 'vitest';
import {
  PlaybackErrorCodes,
  channelLabel,
  cleanEpg,
  codecName,
  endClockSec,
  fmtDelta,
  fmtShort,
  fmtTime,
  isPermanentHttp,
  playbackErrorText,
  qualityName,
  turboLevel,
  turboStepMs,
  xmltvTime,
  type EpgEntry,
} from './player-logic';

// Port of Android `PlayerLogicTest.kt` (1.4.8 `f4a0360`), plus checks for the
// helpers the other Android tests do not reach.

const now = Math.floor(Date.now() / 1000);
const e = (start: number, end: number, title = 'x'): EpgEntry => ({ title, desc: '', start, end });

describe('time formatting', () => {
  it('fmtTime', () => {
    expect(fmtTime(125_000)).toBe('02:05');
    expect(fmtTime(3_725_000)).toBe('1:02:05');
    expect(fmtTime(-5_000)).toBe('00:00');
  });
  it('fmtShort and fmtDelta', () => {
    expect(fmtShort(160_000)).toBe('2:40');
    expect(fmtDelta(30_000)).toBe('+0:30');
    expect(fmtDelta(-30_000)).toBe('−0:30');
  });
  it('double speed halves the remaining time', () => {
    expect(endClockSec(0, 3_600_000, 2)).toBe(1800);
  });
});

describe('quality', () => {
  it('steps', () => {
    expect(qualityName(2160)).toBe('4K');
    expect(qualityName(1440)).toBe('2K');
    expect(qualityName(1080)).toBe('FHD');
    expect(qualityName(720)).toBe('HD');
    expect(qualityName(719)).toBe('SD');
  });
  it('wide 4K counts as 4K', () => {
    // 3840x1600: height alone would be "2K", from the width (16:9) it is 2160 -> 4K
    expect(qualityName(Math.max(1600, Math.floor((3840 * 9) / 16)))).toBe('4K');
  });
});

describe('cleanEpg', () => {
  it('shortens an overlap', () => {
    const out = cleanEpg([e(now - 3600, now - 1200, 'A'), e(now - 1800, now, 'B')]);
    expect(out.length).toBe(2);
    expect(out[0]!.end).toBe(now - 1800);
    expect(out[1]!.title).toBe('B');
  });
  it('drops a contained show', () => {
    const out = cleanEpg([e(now - 3600, now, 'A'), e(now - 3000, now - 2400, 'B')]);
    expect(out.map((x) => x.title)).toEqual(['A']);
  });
  it('an almost equal start replaces', () => {
    const out = cleanEpg([e(now - 3600, now - 1800, 'A'), e(now - 3570, now, 'B')]);
    expect(out.map((x) => x.title)).toEqual(['B']);
  });
  it('drops broken times', () => {
    const out = cleanEpg([
      e(now, now - 10, 'reversed'),
      e(now - 100_000, now, 'tooLong'),
      e(now - 600, now, 'ok'),
    ]);
    expect(out.map((x) => x.title)).toEqual(['ok']);
  });
});

describe('turbo seek', () => {
  it('levels', () => {
    expect(turboLevel(0)).toBe(0);
    expect(turboLevel(499)).toBe(0);
    expect(turboLevel(500)).toBe(1);
    expect(turboLevel(1200)).toBe(2);
    expect(turboLevel(2200)).toBe(3);
    expect(turboLevel(5000)).toBe(4);
  });
  it('step size', () => {
    expect(turboStepMs(0, 10_000, 7_200_000)).toBe(10_000);
    expect(turboStepMs(1, 10_000, 7_200_000)).toBe(120_000); // 1/60 of 2 h
    expect(turboStepMs(3, 10_000, 7_200_000)).toBe(480_000); // 1/15 of 2 h
    expect(turboStepMs(4, 10_000, 7_200_000)).toBe(900_000); // 1/8 of 2 h
    expect(turboStepMs(1, 10_000, 60_000)).toBeGreaterThanOrEqual(20_000); // never below a multiple of the base
    expect(turboStepMs(2, 10_000, 0)).toBeGreaterThan(0); // unknown length
  });
});

describe('xmltvTime', () => {
  it('with zone', () => {
    // Oracle: the platform's ISO parser, like SimpleDateFormat on Android.
    const cases: [string, string][] = [
      ['20261019132500 +0200', '2026-10-19T13:25:00+02:00'],
      ['20260101000000 +0000', '2026-01-01T00:00:00+00:00'],
      ['20240229235959 -0500', '2024-02-29T23:59:59-05:00'],
      ['20251231120000 +0530', '2025-12-31T12:00:00+05:30'],
      ['19991231235959 +0100', '1999-12-31T23:59:59+01:00'],
    ];
    for (const [t, iso] of cases) expect(xmltvTime(t)).toBe(Date.parse(iso) / 1000);
  });
  it('without zone is UTC', () => {
    expect(xmltvTime('20261019132500')).toBe(Date.parse('2026-10-19T13:25:00Z') / 1000);
    expect(xmltvTime('19700101000000')).toBe(0);
  });
  it('broken gives null', () => {
    expect(xmltvTime(null)).toBeNull();
    expect(xmltvTime('abc')).toBeNull();
    expect(xmltvTime('20261399000000')).toBeNull();
  });
});

describe('labels', () => {
  it('codecName', () => {
    expect(codecName('video/avc')).toBe('H.264');
    expect(codecName('video/hevc')).toBe('HEVC');
    expect(codecName('audio/eac3')).toBe('E-AC-3');
    expect(codecName('audio/ac-3')).toBe('AC-3');
    expect(codecName('audio/mp4a-latm')).toBe('AAC');
    expect(codecName('audio/opus')).toBe('opus');
    expect(codecName(null)).toBe('');
  });
  it('channelLabel', () => {
    expect(channelLabel(2)).toBe('Stereo');
    expect(channelLabel(6)).toBe('5.1');
    expect(channelLabel(3)).toBe('3 Kanäle');
    expect(channelLabel(0)).toBe('');
  });
});

describe('playback errors', () => {
  it('permanent HTTP answers', () => {
    expect([401, 403, 404, 410, 451].every(isPermanentHttp)).toBe(true);
    expect([0, 408, 429, 500].some(isPermanentHttp)).toBe(false);
  });
  it('text by status, then by error code', () => {
    expect(playbackErrorText(0, 403, true)).toBe(
      'Zugang abgelehnt (403). Benutzername, Passwort oder Abo beim Anbieter prüfen.',
    );
    expect(playbackErrorText(0, 404, true)).toBe(
      'Dieser Sender ist beim Anbieter nicht mehr vorhanden.',
    );
    expect(playbackErrorText(0, 410, false)).toBe(
      'Dieser Titel ist beim Anbieter nicht mehr vorhanden.',
    );
    expect(playbackErrorText(0, 503, false)).toBe(
      'Der Anbieter hat gerade ein Problem (503). Später erneut versuchen.',
    );
    expect(playbackErrorText(PlaybackErrorCodes.IO_NETWORK_CONNECTION_TIMEOUT, 0, false)).toBe(
      'Keine Verbindung zum Anbieter. Internet und Netzwerk prüfen.',
    );
    expect(playbackErrorText(PlaybackErrorCodes.DECODING_FAILED, 0, false)).toBe(
      'Dieses Videoformat kann das Gerät nicht abspielen.',
    );
    expect(playbackErrorText(0, 0, false, true)).toMatch(/^Das Zertifikat/);
    expect(playbackErrorText(0, 0, false)).toBe('Wiedergabe nicht möglich.');
  });
});
