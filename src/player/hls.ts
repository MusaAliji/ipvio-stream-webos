/**
 * hls.js engine (HLS through MSE). Loader retries follow Android's
 * `IptvLoadErrorPolicy`: 6 attempts with a growing pause of at most 5 s, none
 * for a final 4xx answer.
 */
import Hls, { type ErrorData, type LoadPolicy, type RetryConfig } from 'hls.js';
// hls.js's ESM build has no inline worker: without workerPath it transmuxes on the main thread (T-012).
import workerPath from 'hls.js/dist/hls.worker.js?url';
import { IptvRetryRules, PlaybackErrorCodes } from '../logic/player-logic';
import { RetryLogic } from '../logic/retry-logic';
import type { EngineError, EngineFactory } from './engine';
import { disposeVideo, elementControls, newVideo, watchVideo } from './video';

// shortcut: hls.js has no Media3-style delay (0, 1 … 5 s); exponential from 1 s
// capped at 5 s gives 1, 2, 4, 5, 5, 5 s. Fine unless the 55UR80 shows long stalls.
const retry: RetryConfig = {
  maxNumRetry: IptvRetryRules.RETRIES,
  retryDelayMs: 1000,
  maxRetryDelayMs: RetryLogic.LOADER_MAX_DELAY_MS,
  // Unlike hls.js's default, retries 408, 429 and status 0 (connection failed), like Android.
  shouldRetry: (cfg, n, _timeout, res) =>
    !!cfg && n < cfg.maxNumRetry && !IptvRetryRules.isFinalStatus(res?.code ?? 0),
};

const policy = (base: LoadPolicy): LoadPolicy => ({
  default: {
    ...base.default,
    maxTimeToFirstByteMs: RetryLogic.CONNECT_TIMEOUT_MS,
    timeoutRetry: retry,
    errorRetry: retry,
  },
});

const D = Hls.ErrorDetails;
const PARSING: Partial<Record<string, number>> = {
  [D.MANIFEST_PARSING_ERROR]: PlaybackErrorCodes.PARSING_MANIFEST_MALFORMED,
  [D.LEVEL_PARSING_ERROR]: PlaybackErrorCodes.PARSING_MANIFEST_MALFORMED,
  [D.FRAG_PARSING_ERROR]: PlaybackErrorCodes.PARSING_CONTAINER_MALFORMED,
  [D.MANIFEST_INCOMPATIBLE_CODECS_ERROR]: PlaybackErrorCodes.DECODING_FORMAT_UNSUPPORTED,
  [D.BUFFER_INCOMPATIBLE_CODECS_ERROR]: PlaybackErrorCodes.DECODING_FORMAT_UNSUPPORTED,
  [D.BUFFER_ADD_CODEC_ERROR]: PlaybackErrorCodes.DECODING_FORMAT_UNSUPPORTED,
};

function toError(d: ErrorData): EngineError {
  const status = d.response?.code ?? 0;
  const code =
    PARSING[d.details] ??
    (d.type === Hls.ErrorTypes.NETWORK_ERROR
      ? /timeout/i.test(d.details)
        ? PlaybackErrorCodes.IO_NETWORK_CONNECTION_TIMEOUT
        : PlaybackErrorCodes.IO_NETWORK_CONNECTION_FAILED
      : 0);
  return { code, status: status > 0 ? status : 0, message: `hls.js: ${d.details}` };
}

export const hlsEngine: EngineFactory = (stage, req, emit) => {
  const v = newVideo(stage);
  // hls.js seeks to startPosition itself; a second seek on loadedmetadata would refetch.
  const unwatch = watchVideo(v, { ...req, startSec: 0 }, emit);
  const h = new Hls({
    workerPath,
    startPosition: req.startSec > 0 ? req.startSec : -1,
    manifestLoadPolicy: policy(Hls.DefaultConfig.manifestLoadPolicy),
    playlistLoadPolicy: policy(Hls.DefaultConfig.playlistLoadPolicy),
    fragLoadPolicy: policy(Hls.DefaultConfig.fragLoadPolicy),
  });
  h.on(Hls.Events.ERROR, (_e, d) => {
    if (d.fatal) emit({ type: 'error', error: toError(d) });
  });
  h.loadSource(req.url);
  h.attachMedia(v);
  const track = (t: { name: string; lang?: string }) => ({ label: t.name, language: t.lang ?? '' });
  return {
    kind: 'hls',
    ...elementControls(v),
    tracks: () => ({
      audio: h.audioTracks.map(track),
      audioOn: h.audioTrack,
      text: h.subtitleTracks.map(track),
      textOn: h.subtitleTrack,
    }),
    setAudio: (i) => (h.audioTrack = i),
    setText: (i) => (h.subtitleTrack = i),
    release() {
      unwatch();
      h.destroy();
      disposeVideo(v);
    },
  };
};
