/**
 * mpegts.js engine (raw MPEG-TS, the usual Xtream live format, through MSE).
 * mpegts.js has no loader retries: a network error is fatal at once and the
 * player's retry rule (`player.ts`) reconnects. No track API: tracks come from
 * the element.
 */
import mpegts from 'mpegts.js';
import { PlaybackErrorCodes } from '../logic/player-logic';
import type { EngineError, EngineFactory } from './engine';
import { disposeVideo, elementControls, elementTracks, newVideo, watchVideo } from './video';

const D = mpegts.ErrorDetails;

function toError(
  type: string,
  detail: string,
  info: { code?: number; msg?: string } | undefined,
): EngineError {
  const C = PlaybackErrorCodes;
  const code =
    detail === D.NETWORK_TIMEOUT
      ? C.IO_NETWORK_CONNECTION_TIMEOUT
      : type === mpegts.ErrorTypes.NETWORK_ERROR
        ? C.IO_NETWORK_CONNECTION_FAILED
        : detail === D.MEDIA_FORMAT_ERROR
          ? C.PARSING_CONTAINER_MALFORMED
          : detail === D.MEDIA_FORMAT_UNSUPPORTED
            ? C.PARSING_CONTAINER_UNSUPPORTED
            : detail === D.MEDIA_CODEC_UNSUPPORTED
              ? C.DECODING_FORMAT_UNSUPPORTED
              : 0;
  const status = detail === D.NETWORK_STATUS_CODE_INVALID && info?.code ? info.code : 0;
  return { code, status, message: `mpegts.js: ${detail} ${info?.msg ?? ''}`.trim() };
}

export const mpegtsEngine: EngineFactory = (stage, req, emit) => {
  const v = newVideo(stage);
  const unwatch = watchVideo(v, req, emit);
  const p = mpegts.createPlayer({ type: 'mpegts', isLive: req.live, url: req.url });
  p.on(
    mpegts.Events.ERROR,
    (type: string, detail: string, info?: { code?: number; msg?: string }) =>
      emit({ type: 'error', error: toError(type, detail, info) }),
  );
  p.attachMediaElement(v);
  p.load();
  return {
    kind: 'mpegts',
    ...elementControls(v),
    ...elementTracks(v),
    release() {
      unwatch();
      p.destroy();
      disposeVideo(v);
    },
  };
};
