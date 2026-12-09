/**
 * The TV's own media pipeline: plain `<video src>`. First choice for every
 * format (ADR 0008): hardware decoding, AC-3 / E-AC-3 / DTS, HDR.
 */
import { PlaybackErrorCodes } from '../logic/player-logic';
import type { EngineFactory } from './engine';
import { disposeVideo, elementControls, elementTracks, newVideo, watchVideo } from './video';

export const nativeEngine: EngineFactory = (stage, req, emit) => {
  const v = newVideo(stage);
  const unwatch = watchVideo(v, req, emit);
  // `<video>` gives no HTTP status, so every native error is retried as a
  // network error (maintainer decision 2026-12-09, docs/PARITY.md).
  const onError = () => {
    const err = v.error;
    emit({
      type: 'error',
      error: {
        code:
          err?.code === MediaError.MEDIA_ERR_NETWORK
            ? PlaybackErrorCodes.IO_NETWORK_CONNECTION_FAILED
            : 0,
        status: 0,
        message: `native: MediaError ${err?.code ?? '?'} ${err?.message ?? ''}`.trim(),
      },
    });
  };
  v.addEventListener('error', onError);
  v.src = req.url;
  return {
    kind: 'native',
    ...elementControls(v),
    ...elementTracks(v),
    release() {
      unwatch();
      v.removeEventListener('error', onError);
      disposeVideo(v);
    },
  };
};
