//! Binding natif Node (napi-rs) du moteur de permissions.

use napi_derive::napi;

#[napi]
pub fn role_permissions(role: String) -> Vec<String> {
    permissions_core::role_permissions(&role)
        .iter()
        .map(|s| s.to_string())
        .collect()
}

#[napi]
pub fn effective_permissions(role: String, tier: Option<String>) -> Vec<String> {
    permissions_core::effective_permissions(&role, tier.as_deref())
        .into_iter()
        .map(str::to_string)
        .collect()
}

#[napi]
pub fn has_permission(role: String, tier: Option<String>, permission: String) -> bool {
    permissions_core::has_permission(&role, tier.as_deref(), &permission)
}

#[napi]
pub fn denied_permissions(tier: String) -> Vec<String> {
    permissions_core::denied_permissions(&tier)
        .iter()
        .map(|s| s.to_string())
        .collect()
}

#[napi]
pub fn known_roles() -> Vec<String> {
    permissions_core::KNOWN_ROLES.iter().map(|s| s.to_string()).collect()
}

#[napi]
pub fn engine_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}
