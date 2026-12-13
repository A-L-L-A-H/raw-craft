//! The commands the mobile application exposes to its window.
//!
//! They live in their own module so the names the command macro generates
//! do not share a scope with the functions they call.

use crate::MobileRuntimeStatus;

/// Reports what the mobile runtime is and which routes it speaks to.
#[tauri::command]
#[must_use]
pub fn mobile_runtime_status() -> MobileRuntimeStatus {
    crate::mobile_runtime_status()
}

/// Checks a hybrid logical clock before a mutation is queued.
#[tauri::command]
#[must_use]
pub fn mobile_validate_hlc(raw: &str) -> bool {
    crate::is_valid_mobile_hlc(raw)
}
