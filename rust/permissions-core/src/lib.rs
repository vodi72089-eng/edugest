//! Moteur de permissions EduGest / Kelasi 360.
//!
//! Portage exact de `src/lib/auth.ts` (serveur) : matrice `ROLE_PERMISSIONS`,
//! restrictions par forfait (`ESSENTIEL_DENIED`, `FREEMIUM_DENIED`), bonus des
//! rôles DIRECTION_* en FREEMIUM, et permission dérivée `school-fees:manage`.
//!
//! Ce crate est volontairement pur : aucune dépendance, aucune I/O. Il est
//! compilé tel quel dans l'addon natif (napi-rs) pour Node et en WebAssembly
//! pour le navigateur, afin que serveur et client partagent UNE seule source
//! de vérité.

/// Rôle plateforme : toutes les permissions.
pub const SUPER_ADMIN_GLOBAL: &str = "SUPER_ADMIN_GLOBAL";

/// Rôles autorisés à configurer la grille tarifaire (frais scolaires) :
/// la permission `school-fees:manage` leur est attribuée de façon dérivée
/// dans `effective_permissions` (elle n'apparaît pas dans la matrice).
pub const SCHOOL_FEES_ROLES: &[&str] = &[
    "SCHOOL_ADMIN",
    "ADMIN_FREEMIUM",
    "DIRECTION",
    "DIRECTION_MATERNELLE",
    "DIRECTION_PRIMAIRE",
    "DIRECTION_SECONDAIRE",
    "SECRETARY",
];

/// Rôles DIRECTION_* qui reçoivent le bonus SECRETARY en FREEMIUM.
pub const FREEMIUM_ADMIN_ROLES: &[&str] =
    &["DIRECTION_MATERNELLE", "DIRECTION_PRIMAIRE", "DIRECTION_SECONDAIRE"];

/// Permissions retirées au forfait ESSENTIEL (par rapport à STANDARD+).
pub const ESSENTIEL_DENIED: &[&str] = &[
    "communications:read",
    "communications:create",
    "convocations:read",
    "convocations:create",
    "convocations:update",
    "payments:verify",
    "school:update",
    "users:delete",
    "payment-gateways:manage",
    "currency:manage",
    "transactions:read",
];

/// Permissions retirées au forfait FREEMIUM (le plus limité).
pub const FREEMIUM_DENIED: &[&str] = &[
    // = ESSENTIEL_DENIED …
    "communications:read",
    "communications:create",
    "convocations:read",
    "convocations:create",
    "convocations:update",
    "payments:verify",
    "school:update",
    "users:delete",
    "payment-gateways:manage",
    "currency:manage",
    "transactions:read",
    // … plus les restrictions propres au FREEMIUM
    "payments:create",
    "payments:update",
    "homework:create",
    "homework:read",
    "discipline:create",
    "discipline:update",
    "subjects:create",
    "users:create",
];

const SECRETARY_PERMISSIONS: &[&str] = &[
    "school:read",
    "users:read",
    "users:create",
    "users:update",
    "students:read",
    "students:create",
    "students:update",
    "students:delete",
    "classes:read",
    "classes:create",
    "classes:update",
    "subjects:read",
    "subjects:create",
    "grades:read",
    "payments:read",
    "payments:verify",
    "payments:create",
    "payments:update",
    "discipline:read",
    "communications:read",
    "communications:create",
    "homework:read",
    "convocations:read",
    "convocations:create",
    "stats:read",
    "profile:read",
    "profile:update",
    "audit:read",
    "payment-gateways:manage",
    "currency:manage",
    "transactions:read",
    "notifications:read",
];

/// Tous les rôles connus de la matrice (ordre de déclaration de auth.ts).
pub const KNOWN_ROLES: &[&str] = &[
    "SUPER_ADMIN_GLOBAL",
    "DIRECTION",
    "SECRETARY",
    "ADMIN_FREEMIUM",
    "CASHIER",
    "DIRECTION_MATERNELLE",
    "DIRECTION_PRIMAIRE",
    "DIRECTION_SECONDAIRE",
    "DISCIPLINE_MATERNELLE",
    "DISCIPLINE_PRIMAIRE",
    "DISCIPLINE_SECONDAIRE",
    "HEAD_TEACHER",
    "TEACHER",
    "PARENT",
    "DISCIPLINE",
    "EPS",
    "MEDICAL",
    "SCHOOL_ADMIN",
    "CORPORATE_ADMIN",
    "SUPPORT_AGENT",
];

/// Matrice des permissions de base par rôle (miroir exact de ROLE_PERMISSIONS).
pub fn role_permissions(role: &str) -> &'static [&'static str] {
    match role {
        "SUPER_ADMIN_GLOBAL" => &["*"],
        "DIRECTION" => &[
            "users:read", "users:create", "users:update",
            "students:read", "students:create", "students:update",
            "payments:read", "payments:create",
            "grades:read", "grades:create", "grades:update",
            "classes:read", "classes:create", "classes:update",
            "subjects:read", "subjects:create",
            "discipline:read", "discipline:create", "discipline:update",
            "convocations:read", "convocations:create", "convocations:update",
            "communications:read", "communications:create",
            "homework:read", "homework:create",
            "stats:read", "profile:read", "profile:update",
            "schools:read", "audit:read",
            "payment-gateways:manage", "currency:manage", "transactions:read",
            "notifications:read",
        ],
        "SECRETARY" => SECRETARY_PERMISSIONS,
        "ADMIN_FREEMIUM" => &[
            "school:read",
            "users:read", "users:create", "users:update",
            "students:read", "students:create", "students:update",
            "classes:read", "classes:create",
            "subjects:read", "subjects:create",
            "grades:read",
            "profile:read", "profile:update",
            "notifications:read",
        ],
        "CASHIER" => &[
            "school:read",
            "students:read",
            "payments:read", "payments:create", "payments:update", "payments:verify",
            "communications:read",
            "stats:read", "profile:read", "profile:update",
            "payment-gateways:manage", "currency:manage", "transactions:read",
            "notifications:read",
        ],
        "DIRECTION_MATERNELLE" => &[
            "school:read", "users:read", "students:read", "students:update", "students:create",
            "classes:read", "classes:create", "classes:update", "classes:delete",
            "subjects:read", "subjects:create", "grades:read", "grades:create", "grades:update",
            "discipline:read", "discipline:create", "discipline:update",
            "communications:read", "communications:create",
            "homework:read", "homework:create",
            "convocations:read", "convocations:create", "convocations:update",
            "stats:read", "profile:read", "profile:update", "audit:read",
            "notifications:read",
        ],
        "DIRECTION_PRIMAIRE" => &[
            "school:read", "users:read", "students:read", "students:update", "students:create",
            "classes:read", "classes:create", "classes:update", "classes:delete",
            "subjects:read", "subjects:create", "grades:read", "grades:create", "grades:update",
            "discipline:read", "discipline:create", "discipline:update",
            "communications:read", "communications:create",
            "homework:read", "homework:create",
            "convocations:read", "convocations:create", "convocations:update",
            "stats:read", "profile:read", "profile:update", "audit:read",
            "payment-gateways:manage", "currency:manage", "transactions:read",
            "notifications:read",
        ],
        "DIRECTION_SECONDAIRE" => &[
            "school:read", "users:read", "students:read", "students:update", "students:create",
            "classes:read", "classes:create", "classes:update", "classes:delete",
            "subjects:read", "subjects:create", "grades:read", "grades:create", "grades:update",
            "discipline:read", "discipline:create", "discipline:update",
            "communications:read", "communications:create",
            "homework:read", "homework:create",
            "convocations:read", "convocations:create", "convocations:update",
            "stats:read", "profile:read", "profile:update", "audit:read",
            "payment-gateways:manage", "currency:manage", "transactions:read",
            "notifications:read",
        ],
        "DISCIPLINE_MATERNELLE" => &[
            "school:read", "students:read", "classes:read",
            "discipline:read", "discipline:create", "discipline:update",
            "attendance:read", "attendance:create",
            "convocations:read", "convocations:create", "convocations:update",
            "communications:read",
            "profile:read", "profile:update", "notifications:read",
        ],
        "DISCIPLINE_PRIMAIRE" => &[
            "school:read", "students:read", "classes:read",
            "discipline:read", "discipline:create", "discipline:update",
            "attendance:read", "attendance:create",
            "convocations:read", "convocations:create", "convocations:update",
            "communications:read",
            "profile:read", "profile:update", "notifications:read",
        ],
        "DISCIPLINE_SECONDAIRE" => &[
            "school:read", "students:read", "classes:read",
            "discipline:read", "discipline:create", "discipline:update",
            "attendance:read", "attendance:create",
            "convocations:read", "convocations:create", "convocations:update",
            "communications:read",
            "profile:read", "profile:update", "notifications:read",
        ],
        "HEAD_TEACHER" => &[
            "students:read", "students:create", "students:update",
            "grades:read", "grades:create", "grades:update",
            "classes:read", "classes:update",
            "subjects:read",
            "discipline:read", "discipline:create",
            "homework:read", "homework:create",
            "communications:read",
            "stats:read",
            "notifications:read",
        ],
        "TEACHER" => &[
            "students:read",
            "grades:read", "grades:create", "grades:update",
            "classes:read", "subjects:read",
            "homework:read", "homework:create",
            "discipline:read",
            "discipline:create",
            "communications:read",
            "notifications:read",
        ],
        "PARENT" => &[
            "students:read", "payments:read", "grades:read", "convocations:read", "convocations:update",
            "profile:read", "profile:update",
            "communications:read", "homework:read", "discipline:read", "stats:read",
            "classes:read", "subjects:read", "school:read",
            "notifications:read",
        ],
        "DISCIPLINE" => &[
            "students:read", "classes:read",
            "discipline:read", "discipline:create", "discipline:update",
            "convocations:read", "convocations:create",
            "communications:read",
            "stats:read", "notifications:read",
        ],
        "EPS" => &[
            "school:read", "students:read", "classes:read", "grades:read", "subjects:read",
            "dispenses:read", "communications:read", "homework:read",
            "profile:read", "profile:update", "notifications:read",
        ],
        "MEDICAL" => &[
            "school:read", "students:read", "students:update", "classes:read",
            "dispenses:read", "dispenses:create", "dispenses:update",
            "communications:read", "communications:create",
            "profile:read", "profile:update", "notifications:read",
        ],
        "SCHOOL_ADMIN" => &[
            "school:read",
            "comments:approve", "comments:delete",
            "users:read", "users:create", "users:update", "users:delete",
            "students:read", "students:create", "students:update", "students:delete",
            "payments:read", "payments:create", "payments:update", "payments:verify",
            "grades:read", "grades:create", "grades:update",
            "classes:read", "classes:create", "classes:update", "classes:delete",
            "subjects:read", "subjects:create",
            "discipline:read", "discipline:create", "discipline:update",
            "attendance:read", "attendance:create",
            "convocations:read", "convocations:create", "convocations:update",
            "communications:read", "communications:create",
            "homework:read", "homework:create",
            "stats:read", "profile:read", "profile:update", "audit:read",
            "schools:read",
            "payment-gateways:manage", "currency:manage", "transactions:read",
            "notifications:read",
            "support:read", "support:create",
        ],
        "CORPORATE_ADMIN" => &[
            "corporate:read", "corporate-schools:read",
            "support:read", "support:create",
            "stats:read", "profile:read", "profile:update", "notifications:read",
        ],
        "SUPPORT_AGENT" => &[
            "support:read", "support:create", "support:handle",
            "corporate:read", "corporate-schools:read",
            "logs:read",
            "profile:read", "profile:update",
        ],
        _ => &[],
    }
}

/// Liste des permissions retirées pour un forfait donné (vide si aucune).
pub fn denied_permissions(tier: &str) -> &'static [&'static str] {
    match tier {
        "FREEMIUM" => FREEMIUM_DENIED,
        "ESSENTIEL" => ESSENTIEL_DENIED,
        _ => &[],
    }
}

/// Permissions effectives d'un rôle pour un forfait d'école donné.
///
/// `tier = None` correspond à un compte sans école (ou sans forfait connu) :
/// seules les permissions de base s'appliquent. Équivalent exact de
/// `getEffectivePermissions(role, schoolId)` dans auth.ts, la lecture du
/// forfait en base restant côté TypeScript.
pub fn effective_permissions(role: &str, tier: Option<&str>) -> Vec<&'static str> {
    let mut base: Vec<&'static str> = role_permissions(role).to_vec();

    // Permission dérivée : grille tarifaire de l'école (frais scolaires).
    if SCHOOL_FEES_ROLES.contains(&role) && !base.contains(&"school-fees:manage") {
        base.push("school-fees:manage");
    }

    let tier = match tier {
        None => return base,
        Some(t) => t,
    };

    // Rôles DIRECTION_* d'une école FREEMIUM : bonus SECRETARY (gérance de
    // leur école) + school:update, sans filtrage des permissions retirées.
    if FREEMIUM_ADMIN_ROLES.contains(&role) && tier == "FREEMIUM" {
        let mut merged: Vec<&'static str> = Vec::with_capacity(base.len() + SECRETARY_PERMISSIONS.len());
        for p in base.iter().chain(SECRETARY_PERMISSIONS.iter()) {
            if !merged.contains(p) {
                merged.push(p);
            }
        }
        merged.push("school:update");
        return merged;
    }

    // Restrictions de forfait pour tous les rôles rattachés à une école.
    let denied: &[&str] = match tier {
        "FREEMIUM" => FREEMIUM_DENIED,
        "ESSENTIEL" => ESSENTIEL_DENIED,
        _ => &[],
    };
    if denied.is_empty() {
        return base;
    }
    base.retain(|p| !denied.contains(p));
    base
}

/// Vrai si le rôle possède la permission pour ce forfait.
/// Équivalent du test `perms.includes('*') || perms.includes(permission)`.
pub fn has_permission(role: &str, tier: Option<&str>, permission: &str) -> bool {
    let perms = effective_permissions(role, tier);
    perms.contains(&"*") || perms.contains(&permission)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn super_admin_has_everything() {
        assert!(has_permission("SUPER_ADMIN_GLOBAL", None, "n-importe-quoi"));
        assert!(has_permission("SUPER_ADMIN_GLOBAL", Some("FREEMIUM"), "users:delete"));
    }

    #[test]
    fn unknown_role_has_nothing() {
        assert!(effective_permissions("ROLE_INCONNU", Some("STANDARD")).is_empty());
        assert!(!has_permission("ROLE_INCONNU", None, "students:read"));
    }

    #[test]
    fn school_fees_derived_permission() {
        assert!(has_permission("SCHOOL_ADMIN", Some("STANDARD"), "school-fees:manage"));
        assert!(has_permission("SECRETARY", None, "school-fees:manage"));
        // Rôle hors liste : pas de permission dérivée.
        assert!(!has_permission("TEACHER", Some("STANDARD"), "school-fees:manage"));
    }

    #[test]
    fn freemium_denials_apply() {
        assert!(!has_permission("SCHOOL_ADMIN", Some("FREEMIUM"), "payments:create"));
        assert!(!has_permission("SCHOOL_ADMIN", Some("FREEMIUM"), "homework:read"));
        assert!(has_permission("SCHOOL_ADMIN", Some("STANDARD"), "payments:create"));
    }

    #[test]
    fn essentiel_denials_apply() {
        assert!(!has_permission("SECRETARY", Some("ESSENTIEL"), "convocations:read"));
        assert!(has_permission("SECRETARY", Some("STANDARD"), "convocations:read"));
        // payments:verify est retiré en ESSENTIEL mais pas payments:create.
        assert!(!has_permission("SECRETARY", Some("ESSENTIEL"), "payments:verify"));
        assert!(has_permission("SECRETARY", Some("ESSENTIEL"), "payments:create"));
    }

    #[test]
    fn direction_freemium_gets_secretary_bonus() {
        let perms = effective_permissions("DIRECTION_PRIMAIRE", Some("FREEMIUM"));
        // Bonus : permissions du secrétaire + school:update.
        assert!(perms.contains(&"school:update"));
        assert!(perms.contains(&"students:delete"));
        assert!(perms.contains(&"convocations:read")); // via SECRETARY, pas filtré
        // En STANDARD, pas de bonus.
        let std = effective_permissions("DIRECTION_PRIMAIRE", Some("STANDARD"));
        assert!(!std.contains(&"students:delete"));
    }

    #[test]
    fn tier_unknown_means_no_restriction() {
        assert!(has_permission("TEACHER", Some("ENTERPRISE"), "grades:create"));
    }

    #[test]
    fn known_roles_all_resolve() {
        for role in KNOWN_ROLES {
            assert!(!role_permissions(role).is_empty(), "rôle vide : {role}");
        }
    }

    #[test]
    fn no_duplicate_permission_in_matrix() {
        for role in KNOWN_ROLES {
            let perms = role_permissions(role);
            for (i, p) in perms.iter().enumerate() {
                assert!(!perms[..i].contains(p), "doublon {p} dans {role}");
            }
        }
    }
}
