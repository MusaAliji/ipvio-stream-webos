import { TAB_SETTINGS } from './nav-logic';

/** Rules around the add-playlist screen and the empty list state. Android `AddFlowLogic.kt` (1.4.8 `f4a0360`). */
export const AddFlowLogic = {
  /**
   * Closing the add screen reloads the saved playlist only if nothing was ever shown (a resumed
   * add was cancelled). A list empty only because of the content mode must not trigger a reload.
   */
  shouldReloadAfterAddClosed(
    wasAdding: boolean,
    adding: boolean,
    channelsEmpty: boolean,
    loading: boolean,
    hasShownList: boolean,
  ): boolean {
    return wasAdding && !adding && channelsEmpty && !loading && !hasShownList;
  },

  /** The settings tab keeps showing the settings (not the empty-list screen) while playlists exist. */
  keepsSettingsPage(tab: number, hasPlaylists: boolean): boolean {
    return tab === TAB_SETTINGS && hasPlaylists;
  },
};
