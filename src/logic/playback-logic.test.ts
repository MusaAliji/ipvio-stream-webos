import { describe, expect, it } from 'vitest';
import { type Episode, pickVariant } from './models';
import { DeadLinkLogic, QualityLogic, SegLogic, StallLogic, TrackLogic } from './playback-logic';

// Port of Android `PlaybackLogicTest.kt` and `SegLogicTest` (1.4.8 `f4a0360`).

describe('QualityLogic', () => {
  it('device limit (geraeteGrenze)', () => {
    expect(QualityLogic.deviceMax(2160, true, 0)).toBe(4);
    expect(QualityLogic.deviceMax(2160, false, 0)).toBe(3); // 4K screen, but no 4K decoder
    expect(QualityLogic.deviceMax(1080, true, 0)).toBe(3); // Full HD TV
    expect(QualityLogic.deviceMax(2160, true, 3)).toBe(3); // learned: 4K stuttered
    expect(QualityLogic.deviceMax(720, true, 0)).toBe(2);
    expect(QualityLogic.deviceMax(0, false, 0)).toBe(3); // unknown
    expect(QualityLogic.cap(QualityLogic.HIGHEST, 2)).toBe(4);
    expect(QualityLogic.cap(QualityLogic.MAX_HD, 4)).toBe(2);
    expect(QualityLogic.cap(QualityLogic.AUTO, 3)).toBe(3);
  });

  it('order of the sources (reihenfolgeDerQuellen)', () => {
    const qs = ['4K', 'FHD', 'HD', null];
    expect(QualityLogic.order(qs, 4)).toEqual([0, 1, 2, 3]);
    expect(QualityLogic.order(qs, 3)).toEqual([1, 2, 3, 0]); // FHD device: 4K last
    expect(QualityLogic.order(qs, 2)).toEqual([2, 3, 1, 0]);
    expect(QualityLogic.order(['4K'], 2)).toEqual([0]); // only 4K: play anyway
  });

  it('pickVariant respects the device (pickVariantBeachtetGeraet)', () => {
    const ep: Episode = {
      season: 1,
      num: 1,
      title: 'Episode 1',
      url: 'u4',
      variants: [
        { url: 'u4', label: '4K', quality: '4K', lang: 'DE' },
        { url: 'uf', label: 'FHD', quality: 'FHD', lang: 'DE' },
      ],
      quality: '4K',
    };
    expect(pickVariant(ep, null, null, null).url).toBe('u4'); // without a limit as before: best
    expect(pickVariant(ep, null, null, null, 3).url).toBe('uf'); // Full HD device
    expect(pickVariant(ep, '4K', null, null, 3).url).toBe('u4'); // a fixed choice takes precedence
    // one source: the episode's own address and quality
    expect(pickVariant({ ...ep, variants: [] }, null, null, null)).toEqual({
      url: 'u4',
      label: '',
      quality: '4K',
      lang: null,
    });
  });

  it('fallback (ausweichen)', () => {
    const qs = ['4K', 'FHD', 'FHD', 'HD'];
    expect(QualityLogic.fallback(qs, 0, new Set([0]))).toBe(1);
    expect(QualityLogic.fallback(qs, 1, new Set([0, 1]))).toBe(3); // stutter: next smaller before equally good
    expect(QualityLogic.fallback(qs, 1, new Set([0, 1]), true)).toBe(2); // dead link: equal quality first
    expect(QualityLogic.fallback(qs, 3, new Set([0, 1, 3]))).toBeNull(); // never larger than before
    expect(QualityLogic.fallback(['FHD'], 0, new Set([0]))).toBeNull();
  });
});

it('StallLogic (ruckeln)', () => {
  let s: number[] = [];
  s = StallLogic.add(s, 1_000);
  s = StallLogic.add(s, 30_000);
  expect(StallLogic.tooMany(s, 30_000)).toBe(false);
  s = StallLogic.add(s, 60_000);
  expect(StallLogic.tooMany(s, 60_000)).toBe(true);
  s = StallLogic.add([1_000, 2_000], 200_000); // old pauses no longer count
  expect(s).toEqual([200_000]);
});

describe('TrackLogic', () => {
  it('automatic subtitles (untertitelAutomatik)', () => {
    expect(TrackLogic.norm('ger')).toBe('de');
    expect(TrackLogic.norm('de-DE')).toBe('de');
    expect(TrackLogic.norm('jpn')).toBe('ja');
    expect(TrackLogic.norm('und')).toBeNull();
    expect(TrackLogic.norm(null)).toBeNull();
    // Japanese audio, German set → subtitles on; German audio → off; unknown → off
    expect(TrackLogic.subsWanted(TrackLogic.SUB_FOREIGN, 'jpn', 'de', 'de')).toBe(true);
    expect(TrackLogic.subsWanted(TrackLogic.SUB_FOREIGN, 'ger', 'de', '')).toBe(false);
    expect(TrackLogic.subsWanted(TrackLogic.SUB_FOREIGN, null, 'de', 'de')).toBe(false);
    expect(TrackLogic.subsWanted(TrackLogic.SUB_FOREIGN, 'en', 'de', 'en')).toBe(false); // English chosen as audio language
    expect(TrackLogic.subsWanted(TrackLogic.SUB_ALWAYS, 'de', 'de', 'de')).toBe(true);
    expect(TrackLogic.subsWanted(TrackLogic.SUB_OFF, 'ja', 'de', 'de')).toBe(false);
    expect(TrackLogic.audioPrefs('de', 'en', 'jpn')).toEqual(['ja', 'de', 'en']);
    expect(TrackLogic.audioPrefs('de', 'de', null)).toEqual(['de']);
    expect(TrackLogic.decode(TrackLogic.encode('ja', 'de'))).toEqual(['ja', 'de']);
    expect(TrackLogic.decode(TrackLogic.encode('ja', null))).toEqual(['ja', null]);
    expect(TrackLogic.decode('kaputt')).toBeNull();
  });

  it('language from the label when the code is missing (spracheAusBezeichnungWennKuerzelFehlt)', () => {
    expect(TrackLogic.guess('und', 'Deutsch 5.1')).toBe('de');
    expect(TrackLogic.guess(null, 'German AC3')).toBe('de');
    expect(TrackLogic.guess('', 'Japanese')).toBe('ja');
    expect(TrackLogic.guess('ger', 'irgendwas')).toBe('de');
    expect(TrackLogic.guess('und', 'Track 2')).toBeNull();
    // Kotlin splits on [^a-zäöüß]: umlaut words stay whole
    expect(TrackLogic.guess(null, 'Türkisch Stereo')).toBe('tr');
  });
});

it('DeadLinkLogic (defekteLinks)', () => {
  expect(DeadLinkLogic.dead(1, true)).toBe(true);
  expect(DeadLinkLogic.dead(1, false)).toBe(false);
  expect(DeadLinkLogic.dead(2, false)).toBe(true);
  expect(DeadLinkLogic.counts(404, false, true)).toBe(true);
  expect(DeadLinkLogic.counts(0, false, true)).toBe(true); // e.g. broken format
  expect(DeadLinkLogic.counts(403, false, true)).toBe(false); // access – affects all titles
  expect(DeadLinkLogic.counts(503, false, true)).toBe(false);
  expect(DeadLinkLogic.counts(0, true, true)).toBe(false); // decoder: the device, not the link
  expect(DeadLinkLogic.counts(404, false, false)).toBe(false); // never without internet
  expect(DeadLinkLogic.permanent(410)).toBe(true);
  expect(DeadLinkLogic.decode(DeadLinkLogic.encode(2, 99, true))).toEqual([2, 99, true]);
  expect(DeadLinkLogic.decode('x')).toBeNull();
});

describe('SegLogic', () => {
  const dur = 3_300_000; // 55-minute episode

  it('intro and recap (introUndRueckblick)', () => {
    expect(SegLogic.clean(SegLogic.INTRO, 60_000, 150_000, dur)).toEqual([60_000, 150_000]);
    expect(SegLogic.clean(SegLogic.RECAP, null, 90_000, dur)).toEqual([0, 90_000]);
    // no end: no button (otherwise until the end of the episode)
    expect(SegLogic.clean(SegLogic.RECAP, 0, null, dur)).toBeNull();
    expect(SegLogic.clean(SegLogic.INTRO, 10_000, null, dur)).toBeNull();
    // too long, too short, in the middle of the episode
    expect(SegLogic.clean(SegLogic.INTRO, 0, 600_000, dur)).toBeNull();
    expect(SegLogic.clean(SegLogic.INTRO, 0, 2_000, dur)).toBeNull();
    expect(SegLogic.clean(SegLogic.INTRO, 2_000_000, 2_060_000, dur)).toBeNull();
    expect(SegLogic.clean(SegLogic.RECAP, 1_500_000, 1_560_000, dur)).toBeNull();
    // beyond the end of the episode (data for a different cut)
    expect(SegLogic.clean(SegLogic.INTRO, 3_350_000, 3_400_000, dur)).toBeNull();
  });

  it('credits (abspann)', () => {
    expect(SegLogic.clean(SegLogic.CREDITS, 3_100_000, null, dur)).toEqual([3_100_000, dur]);
    expect(SegLogic.clean(SegLogic.CREDITS, null, dur, dur)).toBeNull();
    expect(SegLogic.clean(SegLogic.CREDITS, 600_000, 700_000, dur)).toBeNull();
  });
});
