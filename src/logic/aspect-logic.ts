/**
 * Picture area for the player's aspect modes, from Android `AspectLogic.kt`
 * and the video layout in `PlayerScreen.kt` (1.4.8 `f4a0360`). `ar` = display
 * aspect ratio of the video (width / height), 0 = not known yet.
 */

/**
 * Mode names, index = saved value (`ipvio_general` `aspect`, Android
 * `General.ASPECT_NAMES`): 0 fit, 1 crop, 2 stretch, 3 and 4 zoom, 5 4:3.
 */
export const ASPECT_NAMES = [
  'Einpassen',
  'Zuschneiden',
  'Strecken',
  'Zoom 115 %',
  'Zoom 133 %',
  '4:3',
] as const;

/** How the video fills its area: CSS `object-fit` for Android's resize modes FIT, ZOOM and FILL. */
export type Fit = 'contain' | 'cover' | 'fill';

export const AspectLogic = {
  /** Size of the video area for modes 0–2 inside a [w] × [h] screen, centred by the caller. */
  box(mode: number, ar: number, w: number, h: number): [number, number] {
    if (ar <= 0 || w <= 0 || h <= 0 || mode === 2) return [w, h];
    const wider = ar > w / h;
    // Crop: the short side fills the screen, the long side runs over.
    if (mode === 1) return wider ? [Math.round(h * ar), h] : [w, Math.round(w / ar)];
    // Fit: the long side fills the screen, bars on the short side.
    return wider ? [w, Math.round(w / ar)] : [Math.round(h * ar), h];
  },

  /** True when the video has (almost) the shape of the screen: then fit, crop and stretch look the same. */
  sameShape: (ar: number, screen: number): boolean => ar > 0 && Math.abs(ar / screen - 1) < 0.02,

  /**
   * Area of the video for any mode, centred on the screen, and how the video
   * fills it (`PlayerScreen.kt` `videoMod` and `resizeMode`): zoom enlarges the
   * screen area, 4:3 is a 4:3 area of full height, 0–2 use [box] once the ratio is known.
   */
  area(mode: number, ar: number, w: number, h: number): { w: number; h: number; fit: Fit } {
    if (mode === 3 || mode === 4) {
      const z = mode === 3 ? 1.15 : 1.33;
      return { w: Math.trunc(w * z), h: Math.trunc(h * z), fit: 'contain' };
    }
    if (mode === 5) return { w: Math.round((h * 4) / 3), h, fit: 'fill' };
    if (ar > 0) {
      const [bw, bh] = AspectLogic.box(mode, ar, w, h);
      return { w: bw, h: bh, fit: 'fill' };
    }
    return { w, h, fit: mode === 1 ? 'cover' : mode === 2 ? 'fill' : 'contain' };
  },
};
