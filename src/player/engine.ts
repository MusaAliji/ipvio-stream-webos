/**
 * One interface for every playback engine (ADR 0008): the TV's own `<video>`
 * pipeline and the JavaScript engines hls.js, mpegts.js and dash.js. An engine
 * plays one stream on its own fresh `<video>` and is thrown away after
 * `release()`; `player.ts` keeps at most one alive.
 */

export type EngineKind = 'native' | 'hls' | 'mpegts' | 'dash';

/**
 * A fatal engine error, after the engine's own load retries. `code` is a Media3
 * error code (`PlaybackErrorCodes`, 0 = unknown), `status` the HTTP status
 * (0 = unknown; the native engine never knows it, `docs/PARITY.md`).
 */
export interface EngineError {
  code: number;
  status: number;
  message: string;
}

/** What the engine reports; the player decides what to do with it. */
export type EngineEvent =
  | { type: 'buffering' }
  | { type: 'ready' }
  | { type: 'ended' }
  | { type: 'error'; error: EngineError };

export interface Track {
  label: string;
  language: string;
}

/** Audio and subtitle tracks; `audioOn`/`textOn` are indexes, -1 = none/off. */
export interface Tracks {
  audio: Track[];
  audioOn: number;
  text: Track[];
  textOn: number;
}

/** Numbers for the tech info (T-048); 0 where the engine does not know. */
export interface Stats {
  width: number;
  height: number;
  /** Seconds of media buffered ahead of the position. */
  bufferAhead: number;
  droppedFrames: number;
  totalFrames: number;
}

export interface LoadRequest {
  url: string;
  /** A live channel (not catch-up). */
  live: boolean;
  /** Start position in seconds (resume, or the position before a reconnect); 0 = from the start / live edge. */
  startSec: number;
}

export interface PlayerEngine {
  readonly kind: EngineKind;
  play(): void;
  pause(): void;
  /** Position and length in seconds; length is Infinity for live. */
  position(): number;
  duration(): number;
  paused(): boolean;
  seek(sec: number): void;
  tracks(): Tracks;
  setAudio(i: number): void;
  /** -1 turns subtitles off. */
  setText(i: number): void;
  stats(): Stats;
  /** Stops loading, frees the decoder and removes the `<video>`. */
  release(): void;
}

/**
 * Creates an engine on a fresh `<video>` inside `stage` and starts loading.
 * Synchronous on purpose: the engine's code is loaded before (`loadEngine`), so
 * the player can drop a stale load before any decoder is taken.
 */
export type EngineFactory = (
  stage: HTMLElement,
  req: LoadRequest,
  emit: (e: EngineEvent) => void,
) => PlayerEngine;
