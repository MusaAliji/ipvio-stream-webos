import type { EngineFactory, EngineKind } from './engine';

/** Loads an engine's code on first use (each engine is its own chunk). */
export function loadEngine(kind: EngineKind): Promise<EngineFactory> {
  switch (kind) {
    case 'native':
      return import('./native').then((m) => m.nativeEngine);
    case 'hls':
      return import('./hls').then((m) => m.hlsEngine);
    case 'mpegts':
      return import('./mpegts').then((m) => m.mpegtsEngine);
    case 'dash':
      return import('./dash').then((m) => m.dashEngine());
  }
}
