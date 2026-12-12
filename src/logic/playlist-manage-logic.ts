/**
 * Draft of one playlist's settings in the edit window; nothing is stored until "Apply". Android
 * `PlaylistManageLogic.kt` (1.4.8 `f4a0360`). [backups] = backup servers as typed (empty entries
 * are ignored); [shown] = shown in addition to the main list. The refresh plan joins with T-025.
 */
export interface Draft {
  name: string;
  mode: number;
  shown: boolean;
  backups: readonly string[];
}

export interface Changes {
  rename: boolean;
  mode: boolean;
  shown: boolean;
  backups: boolean;
  any: boolean;
}

const clean = (b: readonly string[]) => b.map((s) => s.trim()).filter((s) => s !== '');

export const PlaylistManageLogic = {
  /** What differs between the stored state and the draft. */
  changes(orig: Draft, now: Draft): Changes {
    // A blank name is not applied (the store ignores it), so it does not count as a change
    const rename = now.name.trim() !== '' && now.name.trim() !== orig.name.trim();
    const mode = now.mode !== orig.mode;
    const shown = now.shown !== orig.shown;
    const backups = clean(now.backups).join('\n') !== clean(orig.backups).join('\n');
    return { rename, mode, shown, backups, any: rename || mode || shown || backups };
  },
};
