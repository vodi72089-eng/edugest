//! Shim WebAssembly du moteur de permissions, ABI C minimale (aucune
//! dépendance wasm-bindgen) : allocation explicite, un seul point d'entrée
//! `perm_call`, résultats préfixés par leur longueur (u32 LE).
//!
//! Protocole d'entrée (UTF-8) : `op\nrole\ntier\npermission`
//!   - op      : `role` | `effective` | `has` | `denied` | `roles` | `version`
//!   - tier    : vide = aucun forfait (None)
//!   - permission : utilisé par `has` uniquement
//!
//! Résultat : `[len u32 LE][octets UTF-8]`
//!   - `role` / `effective` / `roles` : valeurs séparées par `\n`
//!   - `has` : `1` ou `0`
//!   - `version` : version du moteur

use std::alloc::{alloc, dealloc, Layout};

#[no_mangle]
pub extern "C" fn perm_alloc(len: usize) -> *mut u8 {
    if len == 0 {
        return std::ptr::null_mut();
    }
    unsafe { alloc(Layout::from_size_align_unchecked(len, 1)) }
}

#[no_mangle]
pub extern "C" fn perm_dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    unsafe { dealloc(ptr, Layout::from_size_align_unchecked(len, 1)) }
}

fn write_result(text: &str) -> *mut u8 {
    let bytes = text.as_bytes();
    let total = 4 + bytes.len();
    let ptr = perm_alloc(total);
    if ptr.is_null() {
        return ptr;
    }
    unsafe {
        std::ptr::copy_nonoverlapping((bytes.len() as u32).to_le_bytes().as_ptr(), ptr, 4);
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), ptr.add(4), bytes.len());
    }
    ptr
}

#[no_mangle]
pub extern "C" fn perm_call(ptr: *const u8, len: usize) -> *mut u8 {
    if ptr.is_null() || len == 0 {
        return std::ptr::null_mut();
    }
    let input = unsafe { std::slice::from_raw_parts(ptr, len) };
    let input = match std::str::from_utf8(input) {
        Ok(s) => s,
        Err(_) => return write_result(""),
    };
    let mut parts = input.splitn(4, '\n');
    let op = parts.next().unwrap_or("");
    let role = parts.next().unwrap_or("");
    let tier = parts.next().unwrap_or("");
    let permission = parts.next().unwrap_or("");
    let tier = if tier.is_empty() { None } else { Some(tier) };

    let out = match op {
        "role" => permissions_core::role_permissions(role).join("\n"),
        "effective" => permissions_core::effective_permissions(role, tier).join("\n"),
        "has" => {
            if permissions_core::has_permission(role, tier, permission) {
                "1".to_string()
            } else {
                "0".to_string()
            }
        }
        "roles" => permissions_core::KNOWN_ROLES.join("\n"),
        "denied" => permissions_core::denied_permissions(role).join("\n"),
        "version" => env!("CARGO_PKG_VERSION").to_string(),
        _ => String::new(),
    };
    write_result(&out)
}
