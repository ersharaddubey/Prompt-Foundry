// Applies the selected theme's shapes and materials to a screen's styles.
import { THEME } from '../constants/appThemes';

const { colors, surface, radius } = THEME;

// Dark neutrals that some screens wrote directly instead of using COLORS
const HEX = {
  '#0e1114': colors.bg, '#0f1317': colors.cardStrong, '#14181c': colors.bg2, '#14191e': colors.card,
  '#171c21': colors.card, '#1a1f24': colors.card, '#232930': colors.cardStrong,
  '#252c34': colors.border, '#2a3139': colors.border, '#2f363e': colors.border,
};

export function themed(styles) {
  if (THEME.style === 'classic') return styles;
  const out = {};
  for (const [name, style] of Object.entries(styles)) {
    const next = { ...style };
    for (const key of ['backgroundColor', 'borderColor']) {
      const swap = typeof next[key] === 'string' && HEX[next[key].toLowerCase()];
      if (swap) next[key] = swap;
    }
    const r = next.borderRadius;
    // Leave circles and tiny bars alone
    const circle = next.width && next.height && r >= Math.min(next.width, next.height) / 2;
    if (typeof r === 'number' && r >= 8 && r <= 30 && !circle) next.borderRadius = Math.round(r * radius);
    // Screen roots go clear so the animated backdrop shows through
    if (next.flex === 1 && next.backgroundColor === colors.bg) next.backgroundColor = 'transparent';
    else if (next.backgroundColor === colors.card && !circle) Object.assign(next, surface);
    out[name] = next;
  }
  return out;
}
