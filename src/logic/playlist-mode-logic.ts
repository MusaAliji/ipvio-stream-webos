import { LangTagLogic } from './lang-tag-logic';
import type { Item } from './models';

/**
 * Content mode per playlist: Live TV + VOD, Live TV only, or VOD only. Android `PlaylistMode.kt`
 * (1.4.8 `f4a0360`); the store saves it per playlist address (`ipvio_plmode`) and applies it when
 * it builds the shown list, so a change takes effect without a new download.
 */
export const PlaylistModeLogic = {
  ALL: 0,
  LIVE_ONLY: 1,
  VOD_ONLY: 2,

  /** Labels in the order of the constants above. */
  labels: ['Live TV + Filme & Serien', 'Nur Live TV', 'Nur Filme & Serien'] as const,

  coerce(mode: number): number {
    return Math.min(Math.max(mode, 0), 2);
  },

  /** Hidden languages plus the mode as pseudo codes (used while loading, see `LangTagLogic.hides`). */
  withMode(mode: number, hidden: ReadonlySet<string>): Set<string> {
    const s = new Set(hidden);
    if (mode === PlaylistModeLogic.LIVE_ONLY) s.add(LangTagLogic.NO_VOD);
    else if (mode === PlaylistModeLogic.VOD_ONLY) s.add(LangTagLogic.NO_LIVE);
    return s;
  },

  /** The items the mode allows (the same array when nothing is removed). */
  filter(mode: number, items: Item[]): Item[] {
    if (mode === PlaylistModeLogic.LIVE_ONLY) return items.filter((i) => i.kind === 'LIVE');
    if (mode === PlaylistModeLogic.VOD_ONLY) return items.filter((i) => i.kind !== 'LIVE');
    return items;
  },
};
