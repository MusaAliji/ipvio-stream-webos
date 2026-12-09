import { tr } from '../i18n';
import { lerp, opaque } from './color';
import { argb, dp, sp } from './components';
import { AppIcon } from './icons';
import { Look, type LookPalette } from './look';
import { DS, Muted } from './tokens';

/**
 * The design preview panel, ported from the Android `DesignPreview.kt`
 * (`DesignPreviewPanel`), 1.4.8 `f4a0360`: a small screen in the current
 * design (sidebar, a highlighted card that "breathes" as much as focus
 * enlarges, buttons, colour dots, sample text).
 *
 * `probe` is the design highlighted on the design page but not yet chosen;
 * the design page (T-051) passes it, with the trial display size, font and
 * motion it adds then.
 */
export function DesignPreviewPanel({
  probe,
}: {
  probe?: { palette: LookPalette; label?: string };
}) {
  const p = probe?.palette ?? Look.palette();
  const c = (rgb: number) => argb(opaque(rgb));
  // Breathes as much as focus enlarges at the motion level (1.032 or 1.08; still when off).
  const breathe =
    Look.motion > 0 ? `preview__hot preview__hot--breathe${Look.motion}` : 'preview__hot';
  return (
    <div class="preview" style={{ borderColor: probe ? c(p.high) : argb(DS.Overlay3) }}>
      <div class="preview__head">
        <AppIcon icon="Eye" color={probe ? c(p.high) : argb(Muted)} size={16} />
        <span>{tr(probe ? 'Vorschau' : 'Aktuelles Design')}</span>
        {probe?.label && <span style={{ color: c(p.high) }}>{tr(probe.label)}</span>}
      </div>
      <div class="preview__screen" style={{ background: c(p.bg) }}>
        <div
          class="preview__side"
          style={{ background: argb(lerp(opaque(p.bg), 0xff000000, 0.25)) }}
        >
          <span class="preview__logo" style={{ background: c(p.surf2) }}>
            <AppIcon icon="Play" color={c(p.high)} size={11} />
          </span>
          <span class="preview__dot" />
          <span class="preview__dot" />
          <span class="preview__dot" />
        </div>
        <div class="preview__main">
          <div class="preview__line">
            <span class="preview__new">{tr('Neu')}</span>
            <span class="preview__chip" style={{ background: c(p.fill), color: c(p.onFill) }}>
              {tr('4K')}
            </span>
          </div>
          <div class="preview__cards">
            <span
              class={breathe}
              style={{
                background: `linear-gradient(${c(p.surf2)}, ${c(p.surf)})`,
                borderColor: c(p.high),
              }}
            >
              <span class="preview__track">
                <span class="preview__played" style={{ background: c(p.high) }} />
              </span>
            </span>
            <span class="preview__card" style={{ background: c(p.surf2) }} />
            <span class="preview__card" style={{ background: c(p.surf2) }} />
          </div>
          <div class="preview__line">
            <span class="preview__btn" style={{ background: c(p.fill), color: c(p.onFill) }}>
              <AppIcon icon="Play" size={11} />
              <span>{tr('Abspielen')}</span>
            </span>
            <span class="preview__btn preview__btn--ghost" style={{ background: c(p.surf) }}>
              {tr('Meine Liste')}
            </span>
          </div>
        </div>
      </div>
      <div class="preview__swatches">
        <span style={{ color: c(p.high), fontWeight: 700, fontSize: sp(15), marginRight: dp(2) }}>
          {tr('Hervorhebung')}
        </span>
        <span class="preview__swatch" style={{ background: c(p.fill) }} />
        <span class="preview__swatch" style={{ background: c(p.high) }} />
        <span class="preview__swatch preview__swatch--ring" style={{ background: c(p.surf2) }} />
      </div>
      <p class="preview__sample">{`Aa  ${tr('Beispieltext')} 123`}</p>
      <p class="preview__note">
        {tr(
          probe
            ? 'Nur Vorschau – OK übernimmt das Design.'
            : 'Markiere eine Einstellung, um sie hier zu sehen.',
        )}
      </p>
    </div>
  );
}
