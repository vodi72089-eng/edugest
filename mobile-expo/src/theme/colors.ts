/**
 * Palette ÉduGest — valeurs sRGB.
 *
 * ⚠️ Ces hex sont la **conversion exacte** des tokens OKLCH du web
 * (`src/lib/constants.ts`) : React Native ne rend pas `oklch()`. Toute évolution
 * de la charte doit être faite côté web PUIS reconvertie ici (script fourni dans
 * `scripts/oklch-to-hex.mjs` du dépôt principal) — jamais retouchée à la main.
 */
export const palette = {
  // Marque
  accent: '#008c6c',
  accentDeep: '#006871',
  accentSoft: '#d4f8ed',
  gold: '#e48e26',
  goldDeep: '#be7100',
  goldSoft: '#ffe8cc',

  // Sémantique
  success: '#3a9742',
  successSoft: '#dff6de',
  warning: '#e48e26',
  danger: '#d73337',
  info: '#3a84ca',

  // Texte
  ink: '#050c13',
  inkSoft: '#4d5660',
  muted: '#636a71',

  // Surfaces
  ivory: '#f2f6f5',
  ivoryWarm: '#edf4f1',
  surface: '#f7fbfa',
  card: '#ffffff',
  border: '#e2e5e8',
  borderLight: '#d8e0dd',

  // Sombre
  night: '#050c13',
  nightAlt: '#051a15',

  white: '#ffffff',
  black: '#000000',
  transparent: 'transparent',
} as const;

/** Couleur de statut normalisée (paiements, présences, discipline, abonnements). */
export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const statusTone: Record<StatusTone, { bg: string; fg: string; dot: string }> = {
  success: { bg: palette.successSoft, fg: palette.success, dot: palette.success },
  warning: { bg: palette.goldSoft, fg: palette.goldDeep, dot: palette.warning },
  danger: { bg: '#fde3e3', fg: palette.danger, dot: palette.danger },
  info: { bg: '#e4f0fb', fg: palette.info, dot: palette.info },
  neutral: { bg: palette.ivory, fg: palette.muted, dot: palette.muted },
};

/**
 * Statut métier → tonalité. Reprend la logique du web (`getStatusPill`) pour que
 * « PAYÉ » soit vert des deux côtés.
 */
export function toneForStatus(status: string | null | undefined): StatusTone {
  const s = (status || '').toUpperCase();
  if (['PAID', 'ACTIVE', 'PRESENT', 'APPROVED', 'CONFIRMED', 'SENT', 'VERIFIED', 'LATE'].includes(s)) {
    return s === 'LATE' ? 'warning' : 'success';
  }
  if (['PARTIAL', 'PENDING', 'PENDING_APPROVAL', 'RENEW', 'ABSENT_JUSTIFIED', 'IN_PROGRESS'].includes(s)) return 'warning';
  if (['OVERDUE', 'FAILED', 'ABSENT', 'REJECTED', 'SUSPENDED', 'EXPIRED', 'REVOKED'].includes(s)) return 'danger';
  return 'neutral';
}

/** Dégradé de marque (vert → or), utilisé pour les monogrammes et les tuiles héros. */
export const brandGradient = [palette.accent, palette.gold] as const;
