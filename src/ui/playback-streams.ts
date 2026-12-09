/**
 * Test streams for the playback probe (T-012, `index.html#playback`). Public
 * test streams only; private provider streams (Xtream `.ts` live, catch-up)
 * are saved on the TV from the `ares-inspect` console under [STREAM_STORE]
 * and never committed. Each entry says what it covers; see `docs/spikes/playback.md`.
 */

export interface TestStream {
  name: string;
  url: string;
  /** Live stream: mpegts.js runs in live mode. */
  live: boolean;
}

/** localStorage entry with the maintainer's own streams, a JSON array of `{ name, url, live? }`. */
export const STREAM_STORE = 'dev_playback_streams';

export const PUBLIC_STREAMS: readonly TestStream[] = [
  // HLS VOD, MPEG-TS segments, H.264, alternate audio AAC / AC-3 / E-AC-3, WebVTT subtitles, CEA-608.
  {
    name: 'HLS TS bipbop (AAC/AC-3/E-AC-3, subs)',
    url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_ts/master.m3u8',
    live: false,
  },
  // HLS VOD, fMP4, HEVC, alternate audio, subtitles.
  {
    name: 'HLS fMP4 HEVC bipbop',
    url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/bipbop_adv_example_hevc/master.m3u8',
    live: false,
  },
  // HLS VOD, HEVC HDR10 (PQ) and Dolby Vision variants, AC-3 / E-AC-3 audio.
  {
    name: 'HLS HDR / Dolby Vision + Atmos',
    url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/adv_dv_atmos/main.m3u8',
    live: false,
  },
  // HLS VOD, MPEG-TS segments, H.264 + AAC, plain manifest (no alternate tracks).
  {
    name: 'HLS TS Big Buck Bunny',
    url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    live: false,
  },
  // Same over plain HTTP: most IPTV providers serve http.
  {
    name: 'HLS TS Big Buck Bunny (http)',
    url: 'http://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    live: false,
  },
  // HLS live, fMP4 (Unified Streaming live demo).
  {
    name: 'HLS live (Unified)',
    url: 'https://demo.unified-streaming.com/k8s/live/stable/live.isml/.m3u8',
    live: true,
  },
  // One raw MPEG-TS file (a segment of the stream above): the closest public stand-in for Xtream `.ts`.
  {
    name: 'Raw MPEG-TS file (10 s)',
    url: 'https://test-streams.mux.dev/x36xhzz/url_0/url_462/193039199_mp4_h264_aac_hd_7.ts',
    live: false,
  },
  // DASH VOD, H.264 + AAC.
  {
    name: 'DASH VOD Big Buck Bunny',
    url: 'https://dash.akamaized.net/akamai/bbb_30fps/bbb_30fps.mpd',
    live: false,
  },
  // DASH VOD, two audio languages (en, it).
  {
    name: 'DASH 2 audio (en/it)',
    url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel-multi-lang.ism/.mpd',
    live: false,
  },
  // DASH VOD, four subtitle languages (TTML in MP4).
  {
    name: 'DASH 4 subtitles',
    url: 'https://livesim2.dashif.org/vod/testpic_2s/multi_subs.mpd',
    live: false,
  },
  // DASH live (DASH-IF live simulator).
  {
    name: 'DASH live (livesim2)',
    url: 'https://livesim2.dashif.org/livesim2/testpic_2s/Manifest.mpd',
    live: true,
  },
  // Progressive MP4, H.264 + AAC.
  {
    name: 'MP4 H.264',
    url: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/1080/Big_Buck_Bunny_1080_10s_1MB.mp4',
    live: false,
  },
  // Progressive MP4, HEVC.
  {
    name: 'MP4 HEVC',
    url: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h265/1080/Big_Buck_Bunny_1080_10s_1MB.mp4',
    live: false,
  },
  // Progressive MKV.
  {
    name: 'MKV',
    url: 'https://test-videos.co.uk/vids/bigbuckbunny/mkv/1080/Big_Buck_Bunny_1080_10s_1MB.mkv',
    live: false,
  },
  // HTTP 301 to HTTPS: a cross-protocol redirect, as some providers send.
  {
    name: 'Redirect http to https (MP4)',
    url: 'http://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/1080/Big_Buck_Bunny_1080_10s_1MB.mp4',
    live: false,
  },
];

/** The streams saved under [STREAM_STORE]; malformed entries are skipped. */
export function parseStreams(raw: string | null): TestStream[] {
  let list: unknown;
  try {
    list = JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const out: TestStream[] = [];
  for (const e of list as Array<Record<string, unknown> | null>) {
    if (typeof e?.name !== 'string' || typeof e.url !== 'string') continue;
    if (!/^https?:\/\//i.test(e.url)) continue;
    out.push({ name: e.name, url: e.url, live: e.live === true });
  }
  return out;
}
