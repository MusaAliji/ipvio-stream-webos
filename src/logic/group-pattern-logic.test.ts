import { describe, expect, it } from 'vitest';
import { GroupPatternLogic } from './group-pattern-logic';

// Ported from Android `GroupPatternLogicTest.kt` (1.4.8 `f4a0360`).

describe('GroupPatternLogic', () => {
  it('reads prefix and rest for all separators', () => {
    expect(GroupPatternLogic.split('FR - SPORTS')).toEqual({ prefix: 'FR', rest: 'SPORTS' });
    expect(GroupPatternLogic.split('de | Kids')).toEqual({ prefix: 'DE', rest: 'Kids' });
    expect(GroupPatternLogic.split('UK: News')).toEqual({ prefix: 'UK', rest: 'News' });
  });

  it('ignores names without the pattern', () => {
    expect(GroupPatternLogic.split('THOR')).toBeNull();
    expect(GroupPatternLogic.split('24/7 - Sports')).toBeNull(); // prefix must be letters
    expect(GroupPatternLogic.split('FR -')).toBeNull(); // nothing after the separator
  });

  it('groups shared prefixes and keeps the rest', () => {
    const groups = ['FR - SPORTS', 'FR - AMAZON', 'THOR', 'DE | Kids', 'UK: News', 'fr - ACTION'];
    const { folders, rest } = GroupPatternLogic.analyze(groups);
    expect(folders).toHaveLength(1);
    expect(folders[0]!.prefix).toBe('FR');
    expect(folders[0]!.subs.map((s) => s[0])).toEqual(['SPORTS', 'AMAZON', 'ACTION']);
    // Single occurrences (DE, UK) are not folders; they keep their original names
    expect(rest).toEqual(['THOR', 'DE | Kids', 'UK: News']);
  });

  it('keeps the original names for the subs', () => {
    const { folders } = GroupPatternLogic.analyze(['FR - SPORTS', 'FR - AMAZON']);
    expect(folders[0]!.subs[0]![1]).toBe('FR - SPORTS');
  });

  it('lets the minimum size be raised', () => {
    const { folders, rest } = GroupPatternLogic.analyze(['FR - SPORTS', 'FR - AMAZON'], 3);
    expect(folders).toHaveLength(0);
    expect(rest).toEqual(['FR - SPORTS', 'FR - AMAZON']);
  });
});
