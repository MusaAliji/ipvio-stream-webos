import { describe, expect, it } from 'vitest';
import { LangTagLogic } from './lang-tag-logic';
import { LoadFun, LoadLogic } from './load-logic';

// Ported from Android `LoadLogicTest.kt` and the `LoadLogic` cases of `PlaylistCompletenessTest.kt`
// (1.4.8 `f4a0360`). The parser cases (parseStream, scanStream, the v5 cache with parsed items,
// live addresses in movie categories) move to T-020; the resume cases are not ported (webOS does
// not resume a download, PARITY); `retriesSequentially` comes with T-021.

const map = (o: Record<string, number>) => new Map(Object.entries(o));

describe('LoadLogic', () => {
  it('memory estimate and preselection', () => {
    const bytes = map({ de: 40, en: 100, tr: 30, '?': 5 });
    const counts = map({ de: 4, en: 10, tr: 3, '?': 1 });
    expect(LoadLogic.estimate(bytes, new Set())).toBe(175);
    expect(LoadLogic.estimate(bytes, new Set(['en', 'tr']))).toBe(45);
    expect(LoadLogic.fits(new Map(), new Set(), 1)).toBe(true); // unknown = fits
    expect(LoadLogic.fits(bytes, new Set(), 100)).toBe(false);
    expect(LoadLogic.preselect(counts, bytes, 'de', 100)).toEqual(new Set(['de', '?']));
    expect(LoadLogic.preselect(counts, bytes, 'de', 42)).toEqual(new Set(['de'])); // too big with "no tag"
    expect(LoadLogic.preselect(counts, bytes, 'fr', 35)).toEqual(new Set(['tr'])); // app language missing: largest that fits
    // 40 % of memory, converted to bytes of the list (webOS: 2.3 bytes of JS heap per list byte, Android 0.65)
    expect(LoadLogic.budget(400 * 1024 * 1024)).toBe(Math.trunc((400 * 1024 * 1024 * 0.4) / 2.3));
  });

  it('remembered load job', () => {
    const url = 'http://s.tld:8080/get.php?username=a%26b&password=p%3D1&type=m3u_plus&output=ts';
    const first = LoadLogic.started(null, url, false);
    expect(first.attempts).toBe(1);
    expect(LoadLogic.autoResume(first)).toBe(true);
    const again = LoadLogic.started(first, url, true);
    const third = LoadLogic.started(again, url, true);
    expect(third.attempts).toBe(3);
    expect(LoadLogic.autoResume(third)).toBe(false); // after 3 interruptions no longer automatic
    expect(LoadLogic.started(third, url, false).attempts).toBe(1); // by hand: count anew
    const failed = { ...first, state: LoadLogic.FAILED, msg: 'Zeitüberschreitung' };
    expect(LoadLogic.decodePending(LoadLogic.encodePending(failed))).toEqual(failed);
    expect(LoadLogic.autoResume(failed)).toBe(false);
    expect(LoadLogic.xtreamParts(url)).toEqual(['http://s.tld:8080', 'a&b', 'p=1']);
    expect(LoadLogic.xtreamParts('http://s.tld/list.m3u')).toBeNull();
  });

  it('stored load job uses the Java form encoding', () => {
    const p = { url: "http://h/a b!'()~*", state: 'run', attempts: 2, msg: null };
    expect(LoadLogic.encodePending(p)).toBe('url=http%3A%2F%2Fh%2Fa+b%21%27%28%29%7E*\ns=run\na=2');
    expect(LoadLogic.decodePending(LoadLogic.encodePending(p))).toEqual(p);
    expect(LoadLogic.decodePending('url=%zz')).toBeNull();
    expect(LoadLogic.decodePending(null)).toBeNull();
  });

  it('preselection by device language', () => {
    const counts = map({ de: 50, en: 80, tr: 20, yu: 5, '?': 3 });
    expect(LoadLogic.systemPreselect(counts, 'de')).toEqual(new Set(['de', LangTagLogic.UNKNOWN]));
    expect(LoadLogic.systemPreselect(counts, 'sr')).toEqual(new Set(['yu', LangTagLogic.UNKNOWN])); // Serbian → Ex-YU
    expect(LoadLogic.systemPreselect(counts, 'fr')).toEqual(new Set(['en', LangTagLogic.UNKNOWN])); // missing → English
    expect(LoadLogic.systemPreselect(map({ tr: 1 }), 'fr')).toEqual(new Set());
    expect(LoadLogic.langCodeOf('iw')).toBe('he');
    expect(LoadLogic.langCodeOf('no')).toBe('nb');
  });

  it('complete tail is accepted', () => {
    expect(LoadLogic.tailLooksCut('#EXTINF:-1 group-title="A",X\nhttp://h/live/u/p/1.ts\n')).toBe(
      false,
    );
    expect(
      LoadLogic.tailLooksCut('#EXTINF:-1 group-title="A",X\r\nhttp://h/live/u/p/1.ts\r\n'),
    ).toBe(false);
    // no line break at the very end, but the last line is an address
    expect(LoadLogic.tailLooksCut('#EXTINF:-1,X\nhttp://h/live/u/p/1.ts')).toBe(false);
    expect(LoadLogic.tailLooksCut('')).toBe(false);
  });

  it('cut tail is detected', () => {
    // entry without its address
    expect(
      LoadLogic.tailLooksCut('http://h/live/u/p/1.ts\n#EXTINF:-1 group-title="AS | News",Y\n'),
    ).toBe(true);
    // cut inside the #EXTINF line
    expect(LoadLogic.tailLooksCut('http://h/live/u/p/1.ts\n#EXTINF:-1 tvg-id="ab')).toBe(true);
    // cut at the start of an address line
    expect(LoadLogic.tailLooksCut('#EXTINF:-1,X\nht')).toBe(true);
  });

  it('group title is read', () => {
    expect(
      LoadLogic.groupTitle('#EXTINF:-1 tvg-id="x" group-title="EU | DE | Movies and Series",Name'),
    ).toBe('EU | DE | Movies and Series');
    expect(LoadLogic.groupTitle('#EXTINF:-1,Name')).toBeNull();
    expect(LoadLogic.normGroup('  EU | DE ')).toBe('eu | de');
  });

  it('missing categories needs most of them gone', () => {
    const api = [
      'AM | CA',
      'AR | News',
      'AS | Sports',
      'EU | DE | Movies and Series',
      'EU | DE | News',
      'EU | FR',
      'EU | UK',
      'US | News',
    ];
    const all = new Set(api.map((a) => LoadLogic.normGroup(a)));
    expect(LoadLogic.missingCategories(api, all)).toBe(false);
    // some empty categories at the provider are fine
    const some = new Set([...all].filter((n) => n !== 'us | news' && n !== 'eu | fr'));
    expect(LoadLogic.missingCategories(api, some)).toBe(false);
    // list cut after "AS": most categories missing
    expect(LoadLogic.missingCategories(api, new Set(['am | ca', 'ar | news', 'as | sports']))).toBe(
      true,
    );
    // too few categories to decide
    expect(LoadLogic.missingCategories(['A', 'B', 'C'], new Set())).toBe(false);
  });
});

describe('LoadFun', () => {
  it('loading time hints', () => {
    expect(LoadFun.line(4 * 60_000)).toBeNull();
    expect(LoadFun.stage(299_999)).toBe(0);
    expect(LoadFun.stage(5 * 60_000)).toBe(1);
    expect(LoadFun.line(5 * 60_000)![0]).toBe("Rome wasn't built in a day.");
    expect(LoadFun.line(5 * 60_000 + LoadFun.ROTATE)).toEqual(LoadFun.QUOTES[1]);
    expect(LoadFun.stage(10 * 60_000)).toBe(2);
    expect(LoadFun.line(10 * 60_000)![1]).toBeNull();
    expect(LoadFun.stage(15 * 60_000)).toBe(3);
    expect(LoadFun.line(3 * 3_600_000)).not.toBeNull(); // no crash even after hours (rotation)
  });
});
