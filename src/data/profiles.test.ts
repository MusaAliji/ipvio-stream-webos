import { describe, expect, it } from 'vitest';
import { PROFILE_MAX, PROFILES_META, SCOPED_FILES, defaultName, scopedName } from './profiles';

describe('profile scoping', () => {
  it('leaves profile 0 file names plain (data from before profiles is kept)', () => {
    expect(scopedName('ipvio_settings', 0)).toBe('ipvio_settings');
    expect(scopedName('ipvio_lib', 0)).toBe('ipvio_lib');
  });

  it('adds the _p<id> suffix for profiles above 0', () => {
    expect(scopedName('ipvio_settings', 1)).toBe('ipvio_settings_p1');
    expect(scopedName('ipvio_hist', 4)).toBe('ipvio_hist_p4');
  });

  it('matches Profiles.kt constants', () => {
    expect(PROFILE_MAX).toBe(5);
    expect(PROFILES_META).toBe('ipvio_profiles');
  });

  it('keeps the SCOPED file list verbatim from Profiles.kt', () => {
    expect(SCOPED_FILES).toEqual([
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
    ]);
  });

  it('names profiles as Android does (German keys, translated later)', () => {
    expect(defaultName(0)).toBe('Hauptprofil');
    expect(defaultName(1)).toBe('Profil 2');
    expect(defaultName(4)).toBe('Profil 5');
  });
});
