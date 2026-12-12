import { describe, expect, it } from 'vitest';
import { AddFlowLogic } from './add-flow-logic';
import { TAB_HOME, TAB_SETTINGS } from './nav-logic';

// Port of Android `AddFlowLogicTest.kt` (1.4.8 `f4a0360`).
describe('AddFlowLogic', () => {
  it('reloads after a cancelled resume when nothing was shown', () => {
    expect(AddFlowLogic.shouldReloadAfterAddClosed(true, false, true, false, false)).toBe(true);
  });

  it('does not reload when a list was shown but is empty by mode', () => {
    expect(AddFlowLogic.shouldReloadAfterAddClosed(true, false, true, false, true)).toBe(false);
  });

  it('does not reload while loading, still adding or with a list present', () => {
    expect(AddFlowLogic.shouldReloadAfterAddClosed(true, false, true, true, false)).toBe(false);
    expect(AddFlowLogic.shouldReloadAfterAddClosed(true, true, true, false, false)).toBe(false);
    expect(AddFlowLogic.shouldReloadAfterAddClosed(true, false, false, false, false)).toBe(false);
    expect(AddFlowLogic.shouldReloadAfterAddClosed(false, false, true, false, false)).toBe(false);
  });

  it('keeps the settings page only on the settings tab with playlists', () => {
    expect(AddFlowLogic.keepsSettingsPage(TAB_SETTINGS, true)).toBe(true);
    expect(AddFlowLogic.keepsSettingsPage(TAB_SETTINGS, false)).toBe(false);
    expect(AddFlowLogic.keepsSettingsPage(TAB_HOME, true)).toBe(false);
  });
});
