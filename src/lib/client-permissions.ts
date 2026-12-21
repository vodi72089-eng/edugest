// ─── Permissions côté client (source unique pour l'UX) ──────────────────────
//
// La matrice et les restrictions viennent du MÊME moteur Rust que le serveur
// (rust/permissions-core, via src/lib/permissions/engine.ts) : plus aucune
// duplication manuelle à maintenir. La liste de fonctionnalités par forfait
// (SUBSCRIPTION_FEATURES) reste mirée de src/lib/subscription.ts.
// RÈGLE D'OR : ce fichier ne sert qu'à l'UX (masquer menus/boutons).
// LA SÉCURITÉ RÉELLE EST TOUJOURS CÔTÉ SERVEUR — une action cachée ici reste
// vérifiée par requirePermission/requireFeature dans les routes API.

import { permissionsEngine } from './permissions/engine';

// Matrice et restrictions servies par le moteur Rust partagé
// (rust/permissions-core) : mêmes valeurs que le serveur (src/lib/auth.ts).
export const ROLE_PERMISSIONS: Record<string, string[]> = Object.fromEntries(
  permissionsEngine.knownRoles().map((role) => [role, permissionsEngine.rolePermissions(role)])
);

export const ESSENTIEL_DENIED: string[] = permissionsEngine.deniedPermissions('ESSENTIEL');
export const FREEMIUM_DENIED: string[] = permissionsEngine.deniedPermissions('FREEMIUM');

// Fonctionnalité par forfait (miroir de SUBSCRIPTION_FEATURES)
export const SUBSCRIPTION_FEATURES: Record<string, string[]> = {
  FREEMIUM: ['students', 'classes', 'grades', 'payments'],
  // PARENT_GRADES (notes/bulletins visibles PARENTS) démarre à STANDARD :
  // getTierLimits().reportCardsToParents vaut false en ESSENTIEL — les deux
  // tables se contredisaient, `getMinTierForFeature('PARENT_GRADES')` conseillait
  // donc un forfait qui ne débloque pas la fonctionnalité.
  ESSENTIEL: ['students', 'classes', 'grades', 'payments', 'parents', 'homework', 'discipline'],
  STANDARD: ['students', 'classes', 'grades', 'payments', 'parents', 'homework', 'discipline', 'PARENT_GRADES', 'report_cards', 'communications', 'convocations'],
  PREMIUM: ['students', 'classes', 'grades', 'payments', 'parents', 'homework', 'discipline', 'PARENT_GRADES', 'report_cards', 'communications', 'convocations', 'analytics', 'multi_years', 'medical', 'priority_support', 'custom_branding'],
  ENTERPRISE: ['*'],
  CORPORATE: ['*'],
};

export interface Principal {
  role: string;
  schoolId?: string | null;
  schoolSubscriptionTier?: string | null;
}

/**
 * can(user, 'users:create') → true si le rôle possède la permission
 * ET que le forfait de l'école ne la retire pas.
 * (Contrôle UX uniquement — l'API revalide toujours côté serveur.)
 */
export function can(
  user: Principal | null | undefined,
  permission: string
): boolean {
  if (!user?.role) return false;
  return permissionsEngine.hasPermission(user.role, user.schoolSubscriptionTier ?? undefined, permission);
}

/**
 * hasFeature(user, 'medical') → true si le forfait de l'école inclut la
 * fonctionnalité (le SUPER_ADMIN_GLOBAL passe toujours).
 */
export function hasFeature(
  user: Principal | null | undefined,
  feature: string
): boolean {
  if (!user?.role) return false;
  if (user.role === 'SUPER_ADMIN_GLOBAL') return true;
  const tier = user.schoolSubscriptionTier || 'FREEMIUM';
  const features = SUBSCRIPTION_FEATURES[tier] || SUBSCRIPTION_FEATURES.FREEMIUM;
  return features.includes('*') || features.includes(feature);
}
