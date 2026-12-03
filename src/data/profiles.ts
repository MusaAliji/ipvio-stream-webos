/**
 * Profile name scoping, ported from `Profiles.kt`. A profile keeps everything
 * personal (history, resume, favourites, view, player, parental control) in its
 * own set of preference files. Profile 0 uses the plain file names so data from
 * before profiles existed is preserved; profile N > 0 adds the suffix `_p<N>`.
 *
 * This module is the pure part (name rules and constants). The stateful parts of
 * `Profiles.kt` — the active profile, its persistence and the "Who's watching?"
 * picker — are UI concerns for a later task.
 */

/** Most profiles a user may have (`Profiles.MAX`). */
export const PROFILE_MAX = 5;

/** The shared meta file: ids, names, active profile, ask-at-start (`Profiles.META`). */
export const PROFILES_META = 'ipvio_profiles';

/**
 * Preference files that are separate per profile (`Profiles.SCOPED`). This is the
 * list `Profiles.remove` clears when a profile is deleted; it is intentionally
 * mirrored verbatim and is not the same as the backup file list (`Backup.NAMES`).
 */
export const SCOPED_FILES = [
  'ipvio_settings',
  'ipvio_lib',
  'ipvio_quality',
  'ipvio_hist',
  'ipvio_watch',
  'ipvio_catfavs',
  'ipvio_variants',
  'ipvio_guide',
  'ipvio_browse',
  'ipvio_cat',
  'ipvio_general',
  'ipvio_lang',
  'ipvio_chlists',
  'ipvio_tracks',
  'ipvio_eprog',
] as const;

/**
 * File name of a preference file for a given profile. Profile 0 keeps the plain
 * name; any other profile adds `_p<id>`. Android: `Profiles.scopedName`.
 */
export function scopedName(name: string, id: number): string {
  return id === 0 ? name : `${name}_p${id}`;
}

/**
 * Default (untranslated) profile name. The German text is the dictionary key, as
 * on Android (CLAUDE.md section 4); the UI translates it later. Android:
 * `Profiles.defaultName`.
 */
export function defaultName(id: number): string {
  return id === 0 ? 'Hauptprofil' : `Profil ${id + 1}`;
}
