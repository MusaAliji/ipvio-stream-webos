/**
 * dash.js engine (DASH through MSE). dash.js runs from its prebuilt ES5 build
 * as a plain script: bundling its modern build breaks it (Babel's object-rest
 * helper plus the minifier, `t.indexOf is not a function`, T-012).
 */
// The package's `exports` hide this path, so it is imported by file.
import dashUrl from '../../node_modules/dashjs/dist/legacy/umd/dash.all.min.js?url';
import { IptvRetryRules, PlaybackErrorCodes } from '../logic/player-logic';
import type { EngineError, EngineFactory } from './engine';
import { disposeVideo, elementControls, newVideo, watchVideo } from './video';

type DashJs = typeof import('dashjs');

/** Adds the dash.js script once; resolves with its `dashjs` global. */
export function loadDash(): Promise<DashJs> {
  const w = window as { dashjs?: DashJs };
  if (w.dashjs) return Promise.resolve(w.dashjs);
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = dashUrl;
    s.onload = () => (w.dashjs ? ok(w.dashjs) : fail(new Error('dash.js: no global after load')));
    s.onerror = () => fail(new Error('dash.js: script failed to load'));
    document.head.appendChild(s);
  });
}

const TYPES = [
  'MPD',
  'MediaSegment',
  'InitializationSegment',
  'IndexSegment',
  'BitstreamSwitchingSegment',
  'other',
];
const each = (n: number) => Object.fromEntries(TYPES.map((t) => [t, n]));

// dash.js error codes (`Errors` in its index.d.ts).
const CODES: Partial<Record<number, number>> = {
  10: PlaybackErrorCodes.PARSING_MANIFEST_MALFORMED,
  11: PlaybackErrorCodes.IO_NETWORK_CONNECTION_FAILED,
  23: PlaybackErrorCodes.DECODING_FORMAT_UNSUPPORTED,
  25: PlaybackErrorCodes.IO_NETWORK_CONNECTION_FAILED,
  26: PlaybackErrorCodes.IO_NETWORK_CONNECTION_FAILED,
  27: PlaybackErrorCodes.IO_NETWORK_CONNECTION_FAILED,
  28: PlaybackErrorCodes.IO_NETWORK_CONNECTION_FAILED,
  35: PlaybackErrorCodes.DECODING_FORMAT_UNSUPPORTED,
};

// dash.js's error carries no HTTP status: every error retries like a native one (docs/PARITY.md).
const toError = (
  e: { code?: number | null; message?: string | null } | undefined,
): EngineError => ({
  code: CODES[e?.code ?? -1] ?? 0,
  status: 0,
  message: `dash.js: ${e?.code ?? '?'} ${e?.message ?? ''}`.trim(),
});

export async function dashEngine(): Promise<EngineFactory> {
  const { MediaPlayer } = await loadDash();
  return (stage, req, emit) => {
    const v = newVideo(stage);
    // dash.js seeks to its startTime itself.
    const unwatch = watchVideo(v, { ...req, startSec: 0 }, emit);
    const p = MediaPlayer().create();
    // shortcut: dash.js waits a fixed interval, not Android's growing 0 … 5 s; 1 s each. Revisit if the 55UR80 shows long stalls.
    p.updateSettings({
      streaming: { retryAttempts: each(IptvRetryRules.RETRIES), retryIntervals: each(1000) },
    });
    p.on('error', (e) =>
      emit({
        type: 'error',
        error: toError((e as { error?: { code?: number; message?: string } }).error),
      }),
    );
    if (req.startSec > 0) p.initialize(v, req.url, true, req.startSec);
    else p.initialize(v, req.url, true);
    const track = (t: { lang?: string | null; labels?: { text: string }[] }) => ({
      label: t.labels?.[0]?.text ?? '',
      language: t.lang ?? '',
    });
    return {
      kind: 'dash',
      ...elementControls(v),
      tracks: () => {
        const a = p.getTracksFor('audio');
        const on = p.getCurrentTrackFor('audio');
        return {
          audio: a.map(track),
          audioOn: a.findIndex((x) => x.id === on?.id),
          text: p.getTracksFor('text').map(track),
          textOn: p.getCurrentTextTrackIndex(),
        };
      },
      setAudio: (i) => {
        const t = p.getTracksFor('audio')[i];
        if (t) p.setCurrentTrack(t);
      },
      setText: (i) => p.setTextTrack(i),
      release() {
        unwatch();
        p.destroy();
        disposeVideo(v);
      },
    };
  };
}
