/**
 * Adult content detection, Android `ParentalLogic.isAdult` (1.4.8 `f4a0360`). The language
 * tags need it now; the PIN part comes with parental control (T-056).
 */

const GROUP_RE =
  /(^|[^a-z0-9])(xxx|porn\w*|adult\w*|erotic\w*|erotik\w*|sex|nsfw|hentai|erwachsene\w*|fsk ?18|ab 18|for adults|18\s?\+|\+\s?18)($|[^a-z0-9])/i;
const TITLE_RE = /(^|[^a-z0-9])(xxx|porn\w*|hentai|nsfw|18\s?\+|\[adult\]|\(adult\))($|[^a-z0-9])/i;

export const ParentalLogic = {
  isAdult(group: string, title: string): boolean {
    return GROUP_RE.test(group) || TITLE_RE.test(title);
  },
};
