//! Deterministic Role-Based Access Control evaluator backed by `contracts/rbac-policies.json`.

use craft_contracts::{load_rbac_contract, WorldAccessPolicy};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum AccessMode {
    Read,
    Write,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccessDecision {
    pub allowed: bool,
    pub role: String,
    pub world_slug: String,
    pub sensitivity: String,
    pub reason: Option<String>,
}

#[must_use]
pub fn evaluate_access(role: &str, world_slug: &str, mode: AccessMode) -> AccessDecision {
    let Ok(contract) = load_rbac_contract() else {
        return AccessDecision {
            allowed: false,
            role: role.to_string(),
            world_slug: world_slug.to_string(),
            sensitivity: "unknown".to_string(),
            reason: Some("RBAC contract failed to load".to_string()),
        };
    };

    let policy = contract
        .policies
        .into_iter()
        .find(|p| p.world_slug == world_slug);

    match policy {
        Some(p) => check_policy(role, &p, mode),
        None => AccessDecision {
            allowed: matches!(role, "Admin" | "Director"),
            role: role.to_string(),
            world_slug: world_slug.to_string(),
            sensitivity: "standard".to_string(),
            reason: Some("Fallback policy applied for unlisted world".to_string()),
        },
    }
}

fn check_policy(role: &str, policy: &WorldAccessPolicy, mode: AccessMode) -> AccessDecision {
    let allowed_list = match mode {
        AccessMode::Read => &policy.allowed_read_roles,
        AccessMode::Write => &policy.allowed_write_roles,
    };
    let allowed = allowed_list.iter().any(|r| r.eq_ignore_ascii_case(role));
    let reason = if allowed {
        None
    } else {
        Some(format!(
            "Role \"{role}\" lacks {:?} permission on \"{}\" ({} tier).",
            mode, policy.world_slug, policy.sensitivity
        ))
    };
    AccessDecision {
        allowed,
        role: role.to_string(),
        world_slug: policy.world_slug.clone(),
        sensitivity: policy.sensitivity.clone(),
        reason,
    }
}
