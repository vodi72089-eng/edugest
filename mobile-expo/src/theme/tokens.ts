/**
 * Échelles non-colorimétriques — utilisées hors Tailwind (graphiques, animations,
 * `contentContainerStyle`, mesures). Les valeurs Tailwind équivalentes vivent dans
 * `tailwind.config.js` : les deux doivent rester alignées.
 */

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

/** Marge horizontale standard des écrans (mobile-first 360 px). */
export const screenPadding = spacing.lg;

export const radius = {
  field: 12,
  card: 16,
  sheet: 24,
  pill: 999,
} as const;

export const fontSize = {
  micro: 10,
  tiny: 12,
  small: 13,
  body: 15,
  title: 18,
  headline: 22,
  display: 30,
} as const;

/** Trois ombres, pas plus : cartes, feuilles, modales. */
export const shadow = {
  sm: {
    shadowColor: '#050c13',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  md: {
    shadowColor: '#050c13',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  lg: {
    shadowColor: '#050c13',
    shadowOpacity: 0.16,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
} as const;

/** Zone tactile minimale (iOS HIG / Material). */
export const minTouchTarget = 44;

export const motion = {
  fast: 150,
  base: 220,
  slow: 320,
} as const;
