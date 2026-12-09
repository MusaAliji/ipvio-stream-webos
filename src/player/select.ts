import type { EngineKind } from './engine';

/**
 * Engine per format. Provisional table approved by the maintainer
 * (2026-12-09) while the T-012 matrix on the 55UR80 is open: native first
 * (ADR 0008), dash.js for DASH, mpegts.js for raw MPEG-TS. Change it here when
 * `docs/spikes/playback.md` is filled in.
 */
export function engineFor(url: string): EngineKind {
  const path = url.split(/[?#]/)[0]!.toLowerCase();
  if (path.endsWith('.mpd')) return 'dash';
  if (path.endsWith('.ts')) return 'mpegts';
  return 'native';
}
