import { describe, expect, it } from 'vitest';
import { ResumeLogic, type EpPos } from './resume-logic';

// Ported from Android `EpisodeLogicTest.kt` (1.4.8 `f4a0360`): `gesehenUndFortschritt`,
// `merktAndereFolgeAuchBeiKurzemReinschauen`, `kurzesReinschauenInDieselbeFolgeAendertNichts`.

describe('ResumeLogic: watched and progress', () => {
  it('counts as watched from 92 % or in the last 90 s after half', () => {
    expect(ResumeLogic.finished(10_000, 0)).toBe(false);
    expect(ResumeLogic.finished(1_380_000, 1_440_000)).toBe(true); // 24-min episode, last minute (credits)
    expect(ResumeLogic.finished(930_000, 1_000_000)).toBe(true);
    expect(ResumeLogic.finished(400_000, 1_440_000)).toBe(false);
    expect(ResumeLogic.finished(30_000, 100_000)).toBe(false); // short: not "seen" after 30 s
  });

  it('encodes and decodes the progress per episode', () => {
    const m = new Map<number, EpPos>([
      [ResumeLogic.key(1, 1050), { pos: 1400, dur: 1440 }],
      [ResumeLogic.key(2, 3), { pos: 60, dur: 2700 }],
    ]);
    expect(ResumeLogic.encode(m)).toBe('1:1050:1400:1440;2:3:60:2700');
    const back = ResumeLogic.decode(ResumeLogic.encode(m));
    expect(back).toEqual(m);
    expect(ResumeLogic.done(back.get(ResumeLogic.key(1, 1050))!)).toBe(true);
    expect(ResumeLogic.done(back.get(ResumeLogic.key(2, 3))!)).toBe(false);
    expect(ResumeLogic.decode('kaputt;1:2').size).toBe(0);
  });

  it('reads season and episode from an old title', () => {
    expect(ResumeLogic.seasonEp('One Piece S1E1050')).toEqual([1, 1050]);
    expect(ResumeLogic.seasonEp('Matrix')).toBeNull();
  });

  it('remembers another episode even after a short look', () => {
    // was saved at episode 40, now 10 seconds into episode 42: must be remembered
    expect(ResumeLogic.shouldSave(true, 1, 40, 1, 42, 10_000, false)).toBe(true);
  });

  it('a short look into the same episode changes nothing', () => {
    expect(ResumeLogic.shouldSave(true, 1, 40, 1, 40, 10_000, false)).toBe(false);
    expect(ResumeLogic.shouldSave(false, 0, 0, 1, 3, 10_000, false)).toBe(false);
    expect(ResumeLogic.shouldSave(false, 0, 0, 1, 3, 45_000, false)).toBe(true);
    expect(ResumeLogic.shouldSave(true, 1, 3, 1, 3, 10_000, true)).toBe(true);
    // Movies (no episode): short = change nothing
    expect(ResumeLogic.shouldSave(true, 0, 0, 0, 0, 10_000, false)).toBe(false);
  });
});

describe('ResumeLogic: format edge cases (Kotlin parsing)', () => {
  it('keeps a bad position as 0 and skips a bad episode, like toIntOrNull', () => {
    const m = ResumeLogic.decode('1:2:x:+90;1:z:5:5;-1:7:3:4');
    expect([...m.entries()]).toEqual([
      [ResumeLogic.key(1, 2), { pos: 0, dur: 90 }],
      [ResumeLogic.key(-1, 7), { pos: 3, dur: 4 }],
    ]);
    expect(ResumeLogic.encode(m)).toBe('1:2:0:90;-1:7:3:4');
  });

  it('rejects numbers outside Int, like toIntOrNull', () => {
    expect(ResumeLogic.decode('1:2:2147483648:5').get(ResumeLogic.key(1, 2))).toEqual({
      pos: 0,
      dur: 5,
    });
    expect(ResumeLogic.decode('2147483648:2:1:5').size).toBe(0);
  });

  it('fraction of an episode is clamped', () => {
    expect(ResumeLogic.fraction({ pos: 30, dur: 60 })).toBe(0.5);
    expect(ResumeLogic.fraction({ pos: 90, dur: 60 })).toBe(1);
    expect(ResumeLogic.fraction({ pos: 5, dur: 0 })).toBe(0);
  });
});
