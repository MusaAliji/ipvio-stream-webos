import mark from './brand-mark.png';

/**
 * The IPVIO mark (play symbol with a gradient), ported from the Android
 * `Brand.kt` and its `ic_brand_mark.png`. The "IPVIO" lettering is set next to
 * it as white text. Size it with `class`; the image keeps its aspect ratio.
 */
export function BrandMark({ class: cls }: { class?: string }) {
  return <img class={cls} src={mark} alt="" style={{ objectFit: 'contain' }} />;
}
