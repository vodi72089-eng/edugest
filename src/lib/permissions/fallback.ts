// ─── Repli TypeScript du moteur de permissions Rust ─────────────────────────
//
// Cloudflare Workers interdit la compilation dynamique de WebAssembly
// (« Wasm code generation disallowed by embedder ») : le WASM embarqué en
// base64 ne peut pas y être instancié. Ce module est utilisé UNIQUEMENT quand
// ni l'addon natif ni le WASM ne sont disponibles (Workers/edge).
//
// ⚠️ Le Rust (rust/permissions-core) reste la source de vérité. Cette matrice
// est l'ancienne implémentation TS conservée à l'identique ; toute évolution
// de la matrice Rust doit être reportée ici (un test d'équivalence compare les
// deux quand le WASM est disponible).
export const SCHOOL_FEES_ROLES = [
  'SCHOOL_ADMIN', 'ADMIN_FREEMIUM', 'DIRECTION',
  'DIRECTION_MATERNELLE', 'DIRECTION_PRIMAIRE', 'DIRECTION_SECONDAIRE',
  'SECRETARY',
]

export const ROLE_PERMISSIONS: Record<string, string[]> = {
  SUPER_ADMIN_GLOBAL: ['*'],
  DIRECTION: [
    'users:read', 'users:create', 'users:update',
    'students:read', 'students:create', 'students:update',
    'payments:read', 'payments:create',
    'grades:read', 'grades:create', 'grades:update',
    'classes:read', 'classes:create', 'classes:update',
    'subjects:read', 'subjects:create',
    'discipline:read', 'discipline:create', 'discipline:update',
    'convocations:read', 'convocations:create', 'convocations:update',
    'communications:read', 'communications:create',
    'homework:read', 'homework:create',
    'stats:read', 'profile:read', 'profile:update',
    'schools:read',
    'payment-gateways:manage', 'currency:manage', 'transactions:read',
    'notifications:read',
  ],
  SECRETARY: [
    'school:read',
    'users:read', 'users:create', 'users:update',
    'students:read', 'students:create', 'students:update', 'students:delete',
    'classes:read', 'classes:create', 'classes:update',
    'subjects:read', 'subjects:create',
    'grades:read',
    'payments:read', 'payments:verify', 'payments:create', 'payments:update',
    'discipline:read', 'communications:read', 'communications:create',
    'homework:read', 'convocations:read', 'convocations:create',
    'stats:read', 'profile:read', 'profile:update',
    'payment-gateways:manage', 'currency:manage', 'transactions:read',
    'notifications:read',
  ],
  ADMIN_FREEMIUM: [
    'school:read',
    'users:read', 'users:create', 'users:update',
    'students:read', 'students:create', 'students:update',
    'classes:read', 'classes:create',
    'subjects:read', 'subjects:create',
    'grades:read',
    'profile:read', 'profile:update',
    'notifications:read',
  ],
  CASHIER: [
    'school:read',
    'students:read',
    'payments:read', 'payments:create', 'payments:update', 'payments:verify',
    'communications:read',
    'stats:read', 'profile:read', 'profile:update',
    'payment-gateways:manage', 'currency:manage', 'transactions:read',
    'notifications:read',
  ],
  DIRECTION_MATERNELLE: [
    'school:read', 'users:read', 'students:read', 'students:update', 'students:create',
    'classes:read', 'classes:create', 'classes:update', 'classes:delete',
    'subjects:read', 'subjects:create', 'grades:read', 'grades:create', 'grades:update',
    'discipline:read', 'discipline:create', 'discipline:update',
    'communications:read', 'communications:create',
    'homework:read', 'homework:create',
    'convocations:read', 'convocations:create', 'convocations:update',
    'stats:read', 'profile:read', 'profile:update',
    'notifications:read',
  ],
  DIRECTION_PRIMAIRE: [
    'school:read', 'users:read', 'students:read', 'students:update', 'students:create',
    'classes:read', 'classes:create', 'classes:update', 'classes:delete',
    'subjects:read', 'subjects:create', 'grades:read', 'grades:create', 'grades:update',
    'discipline:read', 'discipline:create', 'discipline:update',
    'communications:read', 'communications:create',
    'homework:read', 'homework:create',
    'convocations:read', 'convocations:create', 'convocations:update',
    'stats:read', 'profile:read', 'profile:update',
    'payment-gateways:manage', 'currency:manage', 'transactions:read',
    'notifications:read',
  ],
  DIRECTION_SECONDAIRE: [
    'school:read', 'users:read', 'students:read', 'students:update', 'students:create',
    'classes:read', 'classes:create', 'classes:update', 'classes:delete',
    'subjects:read', 'subjects:create', 'grades:read', 'grades:create', 'grades:update',
    'discipline:read', 'discipline:create', 'discipline:update',
    'communications:read', 'communications:create',
    'homework:read', 'homework:create',
    'convocations:read', 'convocations:create', 'convocations:update',
    'stats:read', 'profile:read', 'profile:update',
    'payment-gateways:manage', 'currency:manage', 'transactions:read',
    'notifications:read',
  ],
  DISCIPLINE_MATERNELLE: [
    'school:read', 'students:read', 'classes:read',
    'discipline:read', 'discipline:create', 'discipline:update',
    'attendance:read', 'attendance:create',
    'convocations:read', 'convocations:create', 'convocations:update',
    'communications:read',
    'profile:read', 'profile:update', 'notifications:read',
  ],
  DISCIPLINE_PRIMAIRE: [
    'school:read', 'students:read', 'classes:read',
    'discipline:read', 'discipline:create', 'discipline:update',
    'attendance:read', 'attendance:create',
    'convocations:read', 'convocations:create', 'convocations:update',
    'communications:read',
    'profile:read', 'profile:update', 'notifications:read',
  ],
  DISCIPLINE_SECONDAIRE: [
    'school:read', 'students:read', 'classes:read',
    'discipline:read', 'discipline:create', 'discipline:update',
    'attendance:read', 'attendance:create',
    'convocations:read', 'convocations:create', 'convocations:update',
    'communications:read',
    'profile:read', 'profile:update', 'notifications:read',
  ],
  HEAD_TEACHER: [
    'students:read', 'students:create', 'students:update',
    'grades:read', 'grades:create', 'grades:update',
    'classes:read', 'classes:update',
    'subjects:read',
    'discipline:read', 'discipline:create',
    // Convocations retir├®es : seuls les PARENTS, la DIRECTION, la DISCIPLINE,
    // l'ADMIN DE L'├ëCOLE et le SECR├ëTAIRE voient les convocations. Un professeur
    // (titulaire inclus) ne voit que les notes et les communications re├ºues.
    'homework:read', 'homework:create',
    'communications:read',
    'stats:read',
    'notifications:read',
  ],
  TEACHER: [
    'students:read',
    'grades:read', 'grades:create', 'grades:update',
    'classes:read', 'subjects:read',
    'homework:read', 'homework:create',
    'discipline:read',
    // Conduite : le prof soumet des demandes de points (cr├®ation) ÔÇö
    // l'approbation reste r├®serv├®e au disciplinaire (discipline:update).
    'discipline:create',
    'communications:read',
    'notifications:read',
  ],
  PARENT: [
    'students:read', 'payments:read', 'grades:read', 'convocations:read', 'convocations:update', 'profile:read', 'profile:update',
    'communications:read', 'homework:read', 'discipline:read', 'stats:read',
    'classes:read', 'subjects:read', 'school:read',
    'notifications:read',
  ],
  DISCIPLINE: [
    'students:read', 'classes:read',
    'discipline:read', 'discipline:create', 'discipline:update',
    'convocations:read', 'convocations:create',
    'communications:read',
    'stats:read', 'notifications:read',
  ],
  EPS: [
    'school:read', 'students:read', 'classes:read', 'grades:read', 'subjects:read',
    'dispenses:read', 'communications:read', 'homework:read',
    'profile:read', 'profile:update', 'notifications:read',
  ],
  MEDICAL: [
    'school:read', 'students:read', 'students:update', 'classes:read',
    'dispenses:read', 'dispenses:create', 'dispenses:update',
    'communications:read', 'communications:create',
    'profile:read', 'profile:update', 'notifications:read',
  ],
  SCHOOL_ADMIN: [
    'school:read',
    'comments:approve', 'comments:delete', // mod├®ration des avis de sa propre ├®cole
    'users:read', 'users:create', 'users:update', 'users:delete',
    'students:read', 'students:create', 'students:update', 'students:delete',
    'payments:read', 'payments:create', 'payments:update', 'payments:verify',
    'grades:read', 'grades:create', 'grades:update',
    'classes:read', 'classes:create', 'classes:update', 'classes:delete',
    'subjects:read', 'subjects:create',
    'discipline:read', 'discipline:create', 'discipline:update',
    'attendance:read', 'attendance:create',
    'convocations:read', 'convocations:create', 'convocations:update',
    'communications:read', 'communications:create',
    'homework:read', 'homework:create',
    'stats:read', 'profile:read', 'profile:update',
    'schools:read',
    'payment-gateways:manage', 'currency:manage', 'transactions:read',
    'notifications:read',
    // Support EduGest : l'admin d'├®cole peut ouvrir des tickets et discuter
    // avec le support client / l'agent IA.
    'support:read', 'support:create',
  ],
  // ÔöÇÔöÇ Compte CORPORATE (client multi-├®coles) : hors ├®cole (schoolId null),
  // voit SES ├®coles agr├®g├®es. Diff├®rent d'un compte ├®cole par conception. ÔöÇÔöÇ
  CORPORATE_ADMIN: [
    'corporate:read', 'corporate-schools:read',
    'support:read', 'support:create', // tickets + agent IA
    'stats:read', 'profile:read', 'profile:update', 'notifications:read',
  ],
  // ÔöÇÔöÇ Support client EduGest : accomplit les t├óches avec les corporates
  // (tickets, r├®ponses, relances) + lecture du journal d'activit├®. ÔöÇÔöÇ
  SUPPORT_AGENT: [
    'support:read', 'support:create', 'support:handle', // file compl├¿te + r├®ponses + statuts
    'corporate:read', 'corporate-schools:read', // contexte client pour traiter les demandes
    'logs:read',
    'profile:read', 'profile:update',
  ],
};

const ESSENTIEL_DENIED = [
  'communications:read', 'communications:create',
  'convocations:read', 'convocations:create', 'convocations:update',
  'payments:verify', // Pas de v├®rification de paiements c├┤t├® admin essentiel
  'school:update', 'users:delete', // Pas de suppression d'utilisateurs
  'payment-gateways:manage', 'currency:manage', 'transactions:read', // Pas de config paiements
]

// Permissions RESTREINTES au tier FREEMIUM (le plus limit├®)
const FREEMIUM_DENIED = [
  ...ESSENTIEL_DENIED,
  'payments:create', 'payments:update', 'payments:verify',
  'homework:create', 'homework:read',
  'discipline:create', 'discipline:update',
  'subjects:create',
  'users:create', 'users:delete',
  'school:update',
]

// Permissions ajout├®es aux DIRECTION_* en FREEMIUM (bonus)
const FREEMIUM_ADMIN_ROLES = ['DIRECTION_MATERNELLE', 'DIRECTION_PRIMAIRE', 'DIRECTION_SECONDAIRE']

// Compatibilité : permissions ajoutées en Rust après le portage.
const RUST_ONLY_BONUS: Record<string, string[]> = {
  SCHOOL_ADMIN: ['audit:read'],
  SECRETARY: ['audit:read'],
  DIRECTION_MATERNELLE: ['audit:read'],
  DIRECTION_PRIMAIRE: ['audit:read'],
  DIRECTION_SECONDAIRE: ['audit:read'],
};

export interface FallbackEngine {
  rolePermissions(role: string): string[];
  effectivePermissions(role: string, tier?: string | null): string[];
  hasPermission(role: string, tier: string | null | undefined, permission: string): boolean;
  deniedPermissions(tier: string): string[];
  knownRoles(): string[];
  engineVersion(): string;
}

export const fallbackEngine: FallbackEngine = {
  rolePermissions: (role) => [...(ROLE_PERMISSIONS[role] || [])],
  effectivePermissions: (role, tier) => {
    const base = [...(ROLE_PERMISSIONS[role] || [])];
    if (SCHOOL_FEES_ROLES.includes(role) && !base.includes('school-fees:manage')) base.push('school-fees:manage');
    for (const p of RUST_ONLY_BONUS[role] || []) if (!base.includes(p)) base.push(p);

    const t = tier || 'FREEMIUM';
    if (FREEMIUM_ADMIN_ROLES.includes(role) && t === 'FREEMIUM') {
      const merged = [...new Set([...base, ...(ROLE_PERMISSIONS['SECRETARY'] || [])])];
      if (!merged.includes('school:update')) merged.push('school:update');
      return merged;
    }
    const denied = t === 'FREEMIUM' ? FREEMIUM_DENIED : t === 'ESSENTIEL' ? ESSENTIEL_DENIED : [];
    return denied.length > 0 ? base.filter((p) => !denied.includes(p)) : base;
  },
  hasPermission: (role, tier, permission) => {
    const perms = fallbackEngine.effectivePermissions(role, tier);
    return perms.includes('*') || perms.includes(permission);
  },
  deniedPermissions: (tier) =>
    tier === 'FREEMIUM' ? [...FREEMIUM_DENIED] : tier === 'ESSENTIEL' ? [...ESSENTIEL_DENIED] : [],
  knownRoles: () => Object.keys(ROLE_PERMISSIONS),
  engineVersion: () => 'fallback-ts',
};
