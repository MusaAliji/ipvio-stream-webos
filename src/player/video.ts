/**
 * `<video>` helpers every engine shares: a fresh element per stream, the
 * element's state events, start position, tracks and stats from the element.
 */
import type { EngineEvent, LoadRequest, PlayerEngine, Stats, Tracks } from './engine';

/**
 * A fresh `<video>` per stream: an engine leaves state on its element (dash.js
 * keeps its text tracks and the next stream stayed paused, T-012).
 */
export function newVideo(stage: HTMLElement): HTMLVideoElement {
  const v = document.createElement('video');
  v.className = 'player-video';
  v.autoplay = true;
  stage.appendChild(v);
  return v;
}

/** Frees the decoder: drop the source, reload the empty element, remove it. */
export function disposeVideo(v: HTMLVideoElement): void {
  v.pause();
  v.removeAttribute('src');
  v.load();
  v.parentNode?.removeChild(v);
}

/**
 * Reports buffering / ready / ended from the element and seeks to the start
 * position once metadata is known. Returns the unsubscribe.
 */
export function watchVideo(
  v: HTMLVideoElement,
  req: LoadRequest,
  emit: (e: EngineEvent) => void,
): () => void {
  const buffering = () => emit({ type: 'buffering' });
  const ready = () => emit({ type: 'ready' });
  const ended = () => emit({ type: 'ended' });
  const meta = () => {
    if (req.startSec > 0) v.currentTime = req.startSec;
  };
  const on: [string, () => void][] = [
    ['loadstart', buffering],
    ['waiting', buffering],
    ['canplay', ready],
    ['playing', ready],
    ['ended', ended],
    ['loadedmetadata', meta],
  ];
  on.forEach(([n, f]) => v.addEventListener(n, f));
  return () => on.forEach(([n, f]) => v.removeEventListener(n, f));
}

interface AudioTrackLike {
  label: string;
  language: string;
  enabled: boolean;
}
// Not in TypeScript's DOM types; which webOS versions list tracks here is a T-012 question.
const audioTracksOf = (v: HTMLVideoElement): AudioTrackLike[] =>
  Array.prototype.slice.call(
    (v as unknown as { audioTracks?: ArrayLike<AudioTrackLike> }).audioTracks ?? [],
  );
const textTracksOf = (v: HTMLVideoElement): TextTrack[] => Array.prototype.slice.call(v.textTracks);

/** Tracks as the element lists them (native, mpegts.js). */
export function elementTracks(
  v: HTMLVideoElement,
): Pick<PlayerEngine, 'tracks' | 'setAudio' | 'setText'> {
  return {
    tracks(): Tracks {
      const a = audioTracksOf(v);
      const t = textTracksOf(v);
      return {
        audio: a.map((x) => ({ label: x.label, language: x.language })),
        audioOn: a.findIndex((x) => x.enabled),
        text: t.map((x) => ({ label: x.label, language: x.language })),
        textOn: t.findIndex((x) => x.mode === 'showing'),
      };
    },
    setAudio: (i) => audioTracksOf(v).forEach((x, j) => (x.enabled = j === i)),
    setText: (i) => textTracksOf(v).forEach((x, j) => (x.mode = j === i ? 'showing' : 'disabled')),
  };
}

/** Position, transport and stats straight from the element. */
export function elementControls(
  v: HTMLVideoElement,
): Pick<PlayerEngine, 'play' | 'pause' | 'position' | 'duration' | 'paused' | 'seek' | 'stats'> {
  return {
    play: () => void v.play()?.catch(() => {}),
    pause: () => v.pause(),
    position: () => v.currentTime,
    duration: () => v.duration || 0,
    paused: () => v.paused,
    seek: (sec) => (v.currentTime = sec),
    stats(): Stats {
      // Chromium 53 has only the prefixed counters.
      const old = v as unknown as {
        webkitDecodedFrameCount?: number;
        webkitDroppedFrameCount?: number;
      };
      const q =
        'getVideoPlaybackQuality' in v
          ? v.getVideoPlaybackQuality()
          : {
              totalVideoFrames: old.webkitDecodedFrameCount ?? 0,
              droppedVideoFrames: old.webkitDroppedFrameCount ?? 0,
            };
      const b = v.buffered;
      return {
        width: v.videoWidth,
        height: v.videoHeight,
        bufferAhead: b.length ? Math.max(b.end(b.length - 1) - v.currentTime, 0) : 0,
        droppedFrames: q.droppedVideoFrames,
        totalFrames: q.totalVideoFrames,
      };
    },
  };
}
