import { describe, expect, it } from 'vitest';
import { CatchupLogic } from '../logic/catchup-logic';
import { LangTagLogic } from '../logic/lang-tag-logic';
import { LinePump } from '../logic/line-pump';
import { type Item, ParseStop, pickVariant } from '../logic/models';
import { type ChunkSource, readCache, readHeader, writeCache } from '../logic/playlist-cache-io';
import { createM3uParser, createM3uScanner, parseM3u } from './m3u-parser';

// Ported from Android (1.4.8 `f4a0360`): the parser cases of `CoreLogicTest`, `PlaylistCacheTest`
// (`einlesen_*` and the round trips), `LoadLogicTest`, `PlaylistCompletenessTest`, `TitleTextTest`,
// `CatchupLogicTest.playlistLiefertArchiv` and `EpisodeLogicTest.folgenUeber999…`.
// Not ported: `einlesen_gleicheKategorieNurEinmalImSpeicher` (string identity cannot be observed in
// JS) and `item_cacheSchluesselBleibtBeiCopy` (`Item.mk`, T-029).

const parse = (text: string) => parseM3u(text).items;
const byTitle = (items: Item[], t: string) => items.find((i) => i.title === t)!;

/** The streaming path the store uses: bytes through [LinePump] in small chunks. */
function viaPump(text: string, hidden = new Set<string>(), chunk = 7) {
  const p = createM3uParser(hidden, () => {});
  const pump = new LinePump((l) => p.line(l));
  const bytes = new TextEncoder().encode(text);
  for (let i = 0; i < bytes.length; i += chunk) pump.push(bytes.subarray(i, i + chunk));
  pump.end();
  return p.end();
}

const core = `#EXTM3U url-tvg="http://a.b/x.xml,http://c.d/y.xml"
#EXTINF:-1 tvg-id="ard" tvg-logo="http://l/a.png" group-title="DE | News",DE | Das Erste HD
http://h/live/u/p/1.ts
#EXTINF:-1 group-title="Filme",Matrix (1999) 4K
http://h/movie/u/p/2.mp4
#EXTINF:-1 group-title="Serien",Show S01E02 FHD
http://h/series/u/p/3.mkv
#EXTINF:-1 group-title="Serien",Show S01E01
http://h/series/u/p/4.mkv
#EXTINF:-1 group-title="x",*** Trenner ***
http://h/x
`;

describe('M3U parser: CoreLogicTest', () => {
  it('stream and text give the same', () => {
    expect(viaPump(core)).toEqual(parseM3u(core));
    expect(viaPump(core.replace(/\n/g, '\r\n'), new Set(), 5)).toEqual(parseM3u(core));
  });

  it('reads the TV guide addresses from the head', () => {
    expect(parseM3u(core).epgUrls).toEqual(['http://a.b/x.xml', 'http://c.d/y.xml']);
  });

  it('sorts kinds and drops separators', () => {
    const items = parse(core);
    expect(items.filter((i) => i.kind === 'LIVE')).toHaveLength(1);
    expect(items.filter((i) => i.kind === 'MOVIE')).toHaveLength(1);
    expect(items.filter((i) => i.kind === 'SERIES')).toHaveLength(1);
    expect(items).toHaveLength(3); // the separator "*** Trenner ***" is dropped
  });

  it('sorts episodes', () => {
    expect(
      parse(core)
        .find((i) => i.kind === 'SERIES')!
        .episodes.map((e) => e.num),
    ).toEqual([1, 2]);
  });

  it('survives an empty or broken list', () => {
    expect(parse('')).toHaveLength(0);
    expect(parse('kein m3u\nhttp://x\n')).toHaveLength(0);
    expect(parse('#EXTINF:-1,Name ohne URL\n')).toHaveLength(0);
  });

  it('builds the fields of each kind', () => {
    const [live, movie, series] = parse(core);
    // ids as on Android: Java `String.hashCode()` of the address (golden values in java-hash.test.ts)
    expect(live).toEqual({
      id: '-92974465',
      kind: 'LIVE',
      title: 'DE | Das Erste HD',
      year: null,
      url: 'http://h/live/u/p/1.ts',
      logo: 'http://l/a.png',
      group: 'DE | News',
      episodes: [],
      quality: 'HD',
      tvgId: 'ard',
      lang: 'de',
      src: 0,
      added: 0,
    });
    expect(movie).toMatchObject({
      kind: 'MOVIE',
      title: 'Matrix',
      year: 1999,
      quality: '4K',
      group: 'Filme',
      logo: null,
    });
    expect(movie!.id).toBe('672530852');
    expect(series).toMatchObject({ id: 's_show', kind: 'SERIES', title: 'Show', url: '' });
  });
});

describe('M3U parser: PlaylistCompletenessTest', () => {
  it('a live address stays live in a movie category', () => {
    const items = parse(`#EXTM3U
#EXTINF:-1 group-title="EU | DE | Movies and Series",DE: Film 24/7
http://h/live/u/p/1.ts
#EXTINF:-1 group-title="DE | Kino",DE: Kino Kanal
http://h/live/u/p/2.m3u8
#EXTINF:-1 group-title="DE | Movies",DE - Matrix (1999)
http://h/movie/u/p/3.mkv
#EXTINF:-1 group-title="Movies",Old Film
http://web/live/old.mp4
#EXTINF:-1 group-title="DE | Live",DE: Show S01E05
http://h/live/u/p/4.ts
`);
    const kind = (t: string) => byTitle(items, t).kind;
    expect(kind('DE: Film 24/7')).toBe('LIVE');
    expect(kind('DE: Kino Kanal')).toBe('LIVE');
    expect(items.find((i) => i.url.endsWith('3.mkv'))!.kind).toBe('MOVIE');
    // a video file in a folder named "live" is still a movie
    expect(items.find((i) => i.url.endsWith('old.mp4'))!.kind).toBe('MOVIE');
    // a live address never becomes a series, even with an episode pattern in the name
    expect(kind('DE: Show S01E05')).toBe('LIVE');
    expect(byTitle(items, 'DE: Film 24/7').lang).toBe('de');
  });
});

describe('M3U parser: TitleTextTest', () => {
  it('a series keeps its id and gets a clean title', () => {
    const items = parse(`#EXTM3U
#EXTINF:-1 group-title="|EN| NEW SERIES 2026",|EN| When The War Is Over S01 E01
http://h/series/u/p/1.mkv
#EXTINF:-1 group-title="|EN| NEW SERIES 2026",|EN| When The War Is Over S01 E02
http://h/series/u/p/2.mkv
#EXTINF:-1 group-title="|EN| MOVIES",|EN| Asterix &amp; Obelix (2025)
http://h/movie/u/p/9.mkv
`);
    const s = items.filter((i) => i.kind === 'SERIES');
    expect(s).toHaveLength(1);
    expect(s[0]!.title).toBe('When The War Is Over');
    expect(s[0]!.episodes).toHaveLength(2);
    expect(s[0]!.id.startsWith('s_')).toBe(true);
    expect(items.find((i) => i.kind === 'MOVIE')!.title).toBe('Asterix & Obelix');
  });
});

describe('M3U parser: EpisodeLogicTest', () => {
  it('episodes above 999 are not cut', () => {
    const items = parse(`#EXTM3U
#EXTINF:-1 group-title="DE | Anime",DE - One Piece S01 E105
http://h/series/u/p/105.mkv
#EXTINF:-1 group-title="DE | Anime",DE - One Piece S01 E1050
http://h/series/u/p/1050.mkv
#EXTINF:-1 group-title="DE | Anime",DE - One Piece S01E1051
http://h/series/u/p/1051.mkv
`);
    expect(items).toHaveLength(1);
    expect(items[0]!.episodes.map((e) => e.num)).toEqual([105, 1050, 1051]);
    expect(items[0]!.episodes.every((e) => e.variants.length === 0)).toBe(true);
  });
});

// Android runs java.util.regex on ICU: `\s` is Unicode white space, `\w`/`\b` know every script
// (developer.android.com Pattern: "Unicode character classes are always used"). The JVM tests above
// run on the JDK's ASCII classes, so these cases are not from Android's tests.
describe('M3U parser: Android (ICU) regex classes', () => {
  it('a no-break space counts as white space in the series key', () => {
    const items = parse(`#EXTM3U
#EXTINF:-1 group-title="Serien",Dark\u00a0 Side S01E01
http://h/series/u/p/1.mkv
`);
    expect(items[0]!.id).toBe('s_dark side');
  });

  it('a tag glued to a non-Latin word is no tag', () => {
    const items = parse(`#EXTM3U
#EXTINF:-1 group-title="Filme",РоссияHD
http://h/movie/u/p/1.mkv
#EXTINF:-1 group-title="Filme",Россия HD
http://h/movie/u/p/2.mkv
`);
    expect(items.map((i) => [i.title, i.quality])).toEqual([
      ['РоссияHD', null],
      ['Россия', 'HD'],
    ]);
  });
});

describe('M3U parser: CatchupLogicTest', () => {
  it('the playlist gives the archive', () => {
    const p = parseM3u(`#EXTM3U
#EXTINF:-1 tvg-id="ard" catchup="xc" catchup-days="7" group-title="DE",Das Erste
http://h.tv/live/u/p/1.ts
#EXTINF:-1 tvg-id="zdf" group-title="DE",ZDF
http://h.tv/live/u/p/2.ts
#EXTINF:-1 group-title="Filme",Matrix (1999)
http://h.tv/movie/u/p/3.mkv
`);
    const ard = byTitle(p.items, 'Das Erste');
    expect(p.catchup).toEqual(new Map([[ard.id, { mode: CatchupLogic.XC, days: 7, source: '' }]]));
  });

  it('the head line applies to every channel', () => {
    const p = parseM3u(`#EXTM3U catchup="shift" catchup-days="2"
#EXTINF:-1 group-title="DE",A
http://x.tv/a.m3u8
`);
    expect([...p.catchup.values()]).toEqual([{ mode: CatchupLogic.SHIFT, days: 2, source: '' }]);
  });
});

const cache = `#EXTM3U
#EXTINF:-1 tvg-id="ard" group-title="DE | News",DE: Das Erste HD
http://h/live/u/p/1.ts
#EXTINF:-1 group-title="TR | Ulusal",TRT 1
http://h/live/u/p/2.ts
#EXTINF:-1 group-title="Sport",beIN Sports 1
http://h/live/u/p/3.ts
#EXTINF:-1 group-title="VOD | DE | Action",Matrix (1999)
http://h/movie/u/p/4.mp4
#EXTINF:-1 group-title="Netflix",EN - Glass Onion (2022)
http://h/movie/u/p/5.mp4
#EXTINF:-1 group-title="DE | Serien",Show S01E01
http://h/series/u/p/6.mkv
#EXTINF:-1 group-title="DE | Serien",Show S01E02
http://h/series/u/p/7.mkv
#EXTINF:-1 group-title="DE | Serien",Show S01E02 FHD
http://h/series/u/p/8.mkv
`;

const source = (chunks: Uint8Array[]): ChunkSource => ({
  length: chunks.length,
  get: (i) => Promise.resolve(chunks[i]!),
});

describe('M3U parser: PlaylistCacheTest', () => {
  const items = parse(cache);

  it('reads the language of each entry', () => {
    const lang = (t: string) => byTitle(items, t).lang;
    expect(lang('DE: Das Erste HD')).toBe('de');
    expect(lang('TRT 1')).toBe('tr');
    expect(lang('beIN Sports 1')).toBe(LangTagLogic.UNKNOWN);
    expect(lang('Matrix')).toBe('de');
    expect(lang('Glass Onion')).toBe('en');
    expect(lang('Show')).toBe('de');
  });

  it('one source has no list, several have one', () => {
    const show = items.find((i) => i.kind === 'SERIES')!;
    const e1 = show.episodes.find((e) => e.num === 1)!;
    const e2 = show.episodes.find((e) => e.num === 2)!;
    expect(e1.variants).toHaveLength(0);
    expect(pickVariant(e1, null, null, null).url).toBe('http://h/series/u/p/6.mkv');
    expect(e2.variants).toHaveLength(2);
    expect(e2.quality).toBe('FHD'); // best source first
    expect(e2.url).toBe('http://h/series/u/p/8.mkv');
    expect(e2.variants[1]!.label).toBe('DE | Serien');
  });

  async function roundTrip(hidden: Set<string>) {
    const chunks = [
      ...writeCache('http://x/get.php', items, ['http://epg'], new Map([['DE | News', 0]])),
    ];
    return (await readCache(source(chunks), 'http://x/get.php', hidden))!;
  }

  it('round trip without a filter', async () => {
    const c = await roundTrip(new Set());
    expect(c.items).toEqual(items);
    expect(c.epg).toEqual(['http://epg']);
    expect(c.order).toEqual(new Map([['DE | News', 0]]));
    expect([...c.counts.values()].reduce((a, b) => a + b, 0)).toBe(items.length);
  });

  it('hidden languages are skipped but counted', async () => {
    const c = await roundTrip(new Set(['tr', 'en', LangTagLogic.UNKNOWN]));
    expect(c.items.every((i) => i.lang === 'de')).toBe(true);
    expect(c.items).toHaveLength(items.filter((i) => i.lang === 'de').length);
    expect(c.counts.get('tr')).toBe(1);
    expect(c.counts.get('en')).toBe(1);
    expect([...c.counts.values()].reduce((a, b) => a + b, 0)).toBe(items.length);
    // after skipping, the following entries are still right (a series with variants comes last)
    expect(c.items.find((i) => i.kind === 'SERIES')!.episodes).toHaveLength(2);
  });
});

const load = `#EXTM3U url-tvg="http://epg/x.xml"
#EXTINF:-1 tvg-id="ard" tvg-logo="http://l/ard.png" group-title="DE | News",DE: Das Erste HD
http://h/live/u/p/1.ts
#EXTINF:-1 group-title="TR | Ulusal",TRT 1
http://h/live/u/p/2.ts
#EXTINF:-1 tvg-logo="http://l/m.jpg" group-title="DE | Action",DE - Matrix (1999)
http://h/movie/u/p/3.mkv
#EXTINF:-1 group-title="EN | Action",EN - Matrix (1999)
http://h/movie/u/p/4.mkv
#EXTINF:-1 tvg-logo="http://l/bb.jpg" group-title="DE | Serien",DE - Breaking Bad S01 E01
http://h/series/u/p/5.mkv
#EXTINF:-1 group-title="DE | Serien",DE - Breaking Bad S01 E02
http://h/series/u/p/6.mkv
#EXTINF:-1 group-title="EN | Series",EN - Breaking Bad S01 E01
http://h/series/u/p/7.mkv
#EXTINF:-1 group-title="EN | Series",EN - Lost S01 E01
http://h/series/u/p/8.mkv
#EXTINF:-1 group-title="x",*** Trenner ***
http://h/x
`;

describe('M3U parser: LoadLogicTest', () => {
  it('without a filter, exactly as before', () => {
    const p = viaPump(load);
    expect(p).toEqual(parseM3u(load));
    // language per series from the category; episodes sorted
    expect(byTitle(p.items, 'Breaking Bad').lang).toBe('en');
    const de = p.items.find((i) => i.kind === 'SERIES' && i.lang === 'de')!;
    expect(de.episodes.map((e) => e.num)).toEqual([1, 2]);
    expect(p.epgUrls).toEqual(['http://epg/x.xml']);
  });

  it('hidden languages are not built but counted', () => {
    const p = parseM3u(load, new Set(['en', 'tr']));
    expect(p.items.every((i) => i.lang === 'de')).toBe(true);
    expect(p.items).toHaveLength(3); // Das Erste, Matrix (DE), Breaking Bad
    const bb = p.items.find((i) => i.kind === 'SERIES')!;
    expect(bb.episodes.every((e) => e.variants.length === 0)).toBe(true); // the English source never built
    // titles per language: series count once, not per episode
    expect(p.counts).toEqual(
      new Map([
        ['de', 3],
        ['tr', 1],
        ['en', 3],
      ]),
    );
    expect(p.bytes.get('de')! > 0 && p.bytes.get('en')! > 0).toBe(true);
  });

  it('the scan pass counts the same', () => {
    const s = createM3uScanner(() => {});
    const pump = new LinePump((l) => s.line(l));
    pump.push(new TextEncoder().encode(load));
    pump.end();
    const scan = s.end();
    const p = parseM3u(load);
    expect(scan.counts).toEqual(p.counts);
    expect(scan.bytes).toEqual(p.bytes);
    expect(scan.entries).toBe(9); // incl. the separator
  });

  it('the guard can stop parsing', () => {
    let big = '#EXTM3U\n';
    for (let i = 0; i < 5000; i++)
      big += `#EXTINF:-1 group-title="DE | TV",Sender ${i}\nhttp://h/live/${i}\n`;
    let calls = 0;
    expect(() =>
      parseM3u(big, new Set(), () => {
        if (++calls === 2) throw new ParseStop('Speicher');
      }),
    ).toThrow(ParseStop);
    expect(calls).toBe(2);
  });

  it('the guard gets the bytes of the shown languages every 2,000 entries', () => {
    let text = '#EXTM3U\n';
    for (let i = 0; i < 2000; i++) {
      const lang = i % 2 === 0 ? 'DE' : 'TR';
      text += `#EXTINF:-1 group-title="${lang} | TV",S\nhttp://h/live/${i}\n`;
    }
    const seen: number[] = [];
    const p = parseM3u(text, new Set(['tr']), (b) => seen.push(b));
    expect(seen).toEqual([p.bytes.get('de')]);
    expect(p.bytes.get('tr')! > 0).toBe(true);
  });

  it('cache v5: only the shown entries with the counts of the whole list', async () => {
    const hidden = new Set(['en', 'tr']);
    const p = parseM3u(load, hidden);
    const order = new Map([['DE | News', 0]]);
    const chunks = [
      ...writeCache('http://a', p.items, p.epgUrls, order, p.counts, p.bytes, hidden),
    ];
    const c = (await readCache(source(chunks), 'http://a', hidden))!;
    expect(c.items).toEqual(p.items);
    expect(c.counts).toEqual(p.counts);
    expect(c.bytes).toEqual(p.bytes);
    expect(c.hidden).toEqual(hidden);
    const h = (await readHeader(source(chunks), 'http://a'))!;
    expect(h.items).toHaveLength(0);
    expect(h.hidden).toEqual(hidden);
    expect(h.order).toEqual(order);
    expect(await readHeader(source(chunks), 'http://b')).toBeNull();
  });
});
