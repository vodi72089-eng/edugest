/**
 * Permissions — port **fidèle** de `canAccessView` / `VIEWS_BY_ROLE` du web
 * (`src/app/page.tsx`). Toute divergence entre les deux implémentations est un
 * bug de sécurité : le serveur reste l'autorité (chaque requête est revérifiée
 * par `requirePermission`/`requireFeature`), mais l'UI ne doit jamais montrer
 * une entrée qui n'existe pas pour le rôle.
 *
 * ⚠️ Ne jamais « améliorer » ces listes sans modifier aussi le web.
 */

export type ViewType =
  | 'dashboard' | 'students' | 'classes' | 'grades' | 'payments' | 'finance'
  | 'payment-verification' | 'online-payment' | 'debts' | 'payment-config'
  | 'discipline' | 'conduct' | 'attendance' | 'events' | 'reports'
  | 'communications' | 'homework' | 'profile' | 'class-passing'
  | 'platform-control' | 'corporate' | 'corporates' | 'support' | 'docs'
  | 'platform-emails' | 'activity-logs' | 'bulletin' | 'convocation' | 'schools'
  | 'personnel' | 'pricing' | 'whatsapp-config' | 'settings' | 'school-reviews'
  | 'my-subscription' | 'medical' | 'medical-records' | 'parent-qr' | 'parents'
  | 'personalization';

export const VIEWS_BY_ROLE: Record<string, ViewType[]> = {
  PARENT: ['dashboard', 'grades', 'bulletin', 'online-payment', 'payment-verification', 'discipline', 'homework', 'communications', 'school-reviews', 'profile', 'convocation'],
  TEACHER: ['dashboard', 'classes', 'grades', 'conduct', 'homework', 'communications', 'reports', 'profile'],
  HEAD_TEACHER: ['dashboard', 'classes', 'grades', 'conduct', 'homework', 'bulletin', 'communications', 'reports', 'profile'],
  SECRETARY: ['dashboard', 'students', 'classes', 'convocation', 'discipline', 'payments', 'communications', 'payment-verification', 'class-passing', 'parent-qr', 'events', 'reports', 'my-subscription', 'settings', 'profile'],
  CASHIER: ['dashboard', 'payments', 'finance', 'payment-verification', 'debts', 'communications', 'reports', 'profile'],
  DIRECTION_MATERNELLE: ['dashboard', 'students', 'classes', 'discipline', 'payment-verification', 'convocation', 'communications', 'events', 'reports', 'settings', 'profile'],
  DIRECTION_PRIMAIRE: ['dashboard', 'students', 'classes', 'discipline', 'payment-verification', 'convocation', 'communications', 'events', 'reports', 'settings', 'profile'],
  DIRECTION_SECONDAIRE: ['dashboard', 'students', 'classes', 'discipline', 'payment-verification', 'convocation', 'communications', 'events', 'reports', 'settings', 'profile'],
  DISCIPLINE_MATERNELLE: ['dashboard', 'discipline', 'attendance', 'communications', 'reports', 'profile'],
  DISCIPLINE_PRIMAIRE: ['dashboard', 'discipline', 'attendance', 'communications', 'reports', 'profile'],
  DISCIPLINE_SECONDAIRE: ['dashboard', 'discipline', 'attendance', 'communications', 'reports', 'profile'],
  SCHOOL_ADMIN: ['dashboard', 'students', 'classes', 'personnel', 'grades', 'payments', 'finance', 'payment-verification', 'payment-config', 'discipline', 'attendance', 'convocation', 'communications', 'homework', 'class-passing', 'bulletin', 'medical', 'medical-records', 'events', 'reports', 'my-subscription', 'parent-qr', 'parents', 'personalization', 'whatsapp-config', 'settings', 'profile'],
  MEDICAL: ['dashboard', 'medical', 'medical-records', 'students', 'communications', 'reports', 'profile'],
  SUPER_ADMIN_GLOBAL: ['dashboard', 'schools', 'personnel', 'students', 'classes', 'grades', 'payments', 'finance', 'payment-verification', 'payment-config', 'pricing', 'platform-control', 'attendance', 'communications', 'homework', 'class-passing', 'bulletin', 'convocation', 'whatsapp-config', 'medical', 'medical-records', 'events', 'reports', 'parent-qr', 'parents', 'personalization', 'settings', 'profile'],
  CORPORATE_ADMIN: ['corporate', 'reports', 'support', 'profile'],
  SUPPORT_AGENT: ['support', 'profile'],
};

// Vue commune à TOUS les rôles.
for (const roleKey of Object.keys(VIEWS_BY_ROLE)) {
  const list = VIEWS_BY_ROLE[roleKey]!;
  if (!list.includes('support')) list.push('support');
}
// Administration plateforme : entreprises clientes, emails officiels, journal.
VIEWS_BY_ROLE.SUPER_ADMIN_GLOBAL!.push('corporates', 'platform-emails', 'activity-logs');

export const FREEMIUM_VIEWS: ViewType[] = [
  'dashboard', 'students', 'classes', 'payments', 'payment-verification',
  'payment-config', 'my-subscription', 'settings', 'profile',
];

/** Limites de forfait — miroir de `getTierLimits` (src/lib/subscription.ts). */
export interface TierLimits {
  maxStudents: number;
  maxTeachers: number;
  whatsappMonthly: number;
  reportCardsToParents: boolean;
  medicalAccess: boolean;
  canUseCustomWhatsappApi: boolean;
}

const TIER_LIMITS: Record<string, TierLimits> = {
  FREEMIUM: { maxStudents: 100, maxTeachers: 0, whatsappMonthly: 0, reportCardsToParents: false, medicalAccess: false, canUseCustomWhatsappApi: false },
  ESSENTIEL: { maxStudents: 250, maxTeachers: 5, whatsappMonthly: 500, reportCardsToParents: false, medicalAccess: false, canUseCustomWhatsappApi: false },
  STANDARD: { maxStudents: 1000, maxTeachers: 50, whatsappMonthly: 1500, reportCardsToParents: true, medicalAccess: false, canUseCustomWhatsappApi: false },
  PREMIUM: { maxStudents: 2500, maxTeachers: 9999, whatsappMonthly: 5000, reportCardsToParents: true, medicalAccess: true, canUseCustomWhatsappApi: true },
  ENTERPRISE: { maxStudents: 99999, maxTeachers: 9999, whatsappMonthly: 9999999, reportCardsToParents: true, medicalAccess: true, canUseCustomWhatsappApi: true },
  CORPORATE: { maxStudents: 999999, maxTeachers: 9999, whatsappMonthly: 9999999, reportCardsToParents: true, medicalAccess: true, canUseCustomWhatsappApi: true },
};

export function getTierLimits(tier: string | null | undefined): TierLimits {
  return TIER_LIMITS[tier ?? 'FREEMIUM'] ?? TIER_LIMITS.FREEMIUM!;
}

/** Port de `canAccessView` (web). Décision pure, testable. */
export function canAccessView(
  role: string | null | undefined,
  view: ViewType,
  subscriptionTier?: string | null,
): boolean {
  if (!role) return false;
  if (view === 'docs') return true;
  if (role === 'CORPORATE_ADMIN' || role === 'SUPPORT_AGENT') {
    return (VIEWS_BY_ROLE[role] ?? []).includes(view);
  }
  if (role === 'SUPER_ADMIN_GLOBAL') return (VIEWS_BY_ROLE[role] ?? []).includes(view);
  if (role === 'SECRETARY' && view === 'my-subscription') return false;

  const tier = subscriptionTier ?? 'FREEMIUM';
  if (tier === 'FREEMIUM' && (role.startsWith('DIRECTION') || role === 'SECRETARY' || role === 'SCHOOL_ADMIN')) {
    if (view === 'my-subscription' && role !== 'SCHOOL_ADMIN') return false;
    return FREEMIUM_VIEWS.includes(view);
  }
  if (view === 'parents' && role === 'SCHOOL_ADMIN') {
    return ['ESSENTIEL', 'STANDARD', 'PREMIUM', 'ENTERPRISE', 'CORPORATE'].includes(tier);
  }
  if (view === 'personalization' && role === 'SCHOOL_ADMIN') {
    return ['PREMIUM', 'ENTERPRISE', 'CORPORATE'].includes(tier);
  }
  if (view === 'medical-records' && role !== 'SUPER_ADMIN_GLOBAL') {
    if (role !== 'SCHOOL_ADMIN' && role !== 'MEDICAL') return false;
    return getTierLimits(tier).medicalAccess;
  }
  if (role === 'PARENT' && (view === 'grades' || view === 'bulletin')) {
    return getTierLimits(tier).reportCardsToParents;
  }
  const allowed = VIEWS_BY_ROLE[role];
  if (!allowed) return false;
  return allowed.includes(view);
}

/** Liste ordonnée des vues accessibles, pour le menu « Plus ». */
export function accessibleViews(role: string | null | undefined, tier?: string | null): ViewType[] {
  if (!role) return [];
  const declared = VIEWS_BY_ROLE[role] ?? [];
  return declared.filter((v) => canAccessView(role, v, tier));
}

/** Bypass d'abonnement : les comptes plateforme n'ont pas de forfait d'école. */
export function hasFeatureAccess(tier: string | null | undefined, feature: string): boolean {
  const features: Record<string, string[]> = {
    FREEMIUM: ['students', 'classes', 'grades', 'payments'],
    ESSENTIEL: ['students', 'classes', 'grades', 'parents', 'payments', 'homework', 'discipline'],
    STANDARD: ['students', 'classes', 'grades', 'parents', 'payments', 'homework', 'discipline', 'report_cards', 'communications', 'convocations', 'PARENT_GRADES'],
    PREMIUM: ['students', 'classes', 'grades', 'parents', 'payments', 'homework', 'discipline', 'report_cards', 'communications', 'convocations', 'analytics', 'multi_years', 'medical', 'priority_support', 'custom_branding', 'PARENT_GRADES'],
    ENTERPRISE: ['*'],
    CORPORATE: ['*'],
  };
  const list = features[tier ?? 'FREEMIUM'] ?? features.FREEMIUM!;
  return list.includes('*') || list.includes(feature);
}
