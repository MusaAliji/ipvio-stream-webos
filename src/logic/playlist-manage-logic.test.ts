import { describe, expect, it } from 'vitest';
import { PlaylistManageLogic, type Draft } from './playlist-manage-logic';

// Port of Android `PlaylistManageLogicTest.kt` (1.4.8 `f4a0360`); the refresh-plan case joins with T-025.
describe('PlaylistManageLogic.changes', () => {
  const base: Draft = { name: 'Home', mode: 0, shown: true, backups: ['http://a.tv:80'] };
  const changes = (d: Partial<Draft>) => PlaylistManageLogic.changes(base, { ...base, ...d });

  it('finds no change in an unchanged draft', () => {
    expect(changes({}).any).toBe(false);
  });

  it('detects a rename, ignoring spaces', () => {
    expect(changes({ name: ' Home ' }).rename).toBe(false);
    expect(changes({ name: 'Away' }).rename).toBe(true);
  });

  it('does not count a blank name as a change', () => {
    expect(changes({ name: '  ' }).rename).toBe(false);
  });

  it('detects mode and shown', () => {
    const c = changes({ mode: 1, shown: false });
    expect(c.mode).toBe(true);
    expect(c.shown).toBe(true);
    expect(c.rename).toBe(false);
    expect(c.backups).toBe(false);
  });

  it('ignores empty backup entries', () => {
    expect(changes({ backups: ['http://a.tv:80', '', '  '] }).backups).toBe(false);
    expect(changes({ backups: ['http://a.tv:80', 'http://b.tv:80'] }).backups).toBe(true);
    expect(changes({ backups: [] }).any).toBe(true);
  });
});
