/**
 * The provider's category pattern "FR - SPORTS", "DE | Kids", "UK: News", Android
 * `GroupPatternLogic.kt` (1.4.8 `f4a0360`): a short prefix, a separator and the rest. A prefix
 * becomes a folder only when at least `minSize` categories share it; everything else stays.
 */

const SPLIT = /^\s*([A-Za-z]{2,3})\s*(?:-|\||:|–)\s*(.+?)\s*$/;

export interface Split {
  prefix: string;
  rest: string;
}

/** Folder for one prefix: [subs] = (rest of the name, original category name), in playlist order. */
export interface Folder {
  prefix: string;
  subs: [string, string][];
}

export const GroupPatternLogic = {
  split(group: string): Split | null {
    const m = SPLIT.exec(group);
    return m ? { prefix: m[1]!.toUpperCase(), rest: m[2]! } : null;
  },

  /** Folders found, and the categories that were not grouped. */
  analyze(groups: readonly string[], minSize = 2): { folders: Folder[]; rest: string[] } {
    const byPrefix = new Map<string, [string, string][]>();
    const rest: string[] = [];
    for (const g of groups) {
      const s = GroupPatternLogic.split(g);
      if (s === null) rest.push(g);
      else {
        let subs = byPrefix.get(s.prefix);
        if (!subs) byPrefix.set(s.prefix, (subs = []));
        subs.push([s.rest, g]);
      }
    }
    const folders: Folder[] = [];
    byPrefix.forEach((subs, prefix) => {
      if (subs.length >= minSize) folders.push({ prefix, subs });
      else for (const s of subs) rest.push(s[1]);
    });
    return { folders, rest };
  },
};
