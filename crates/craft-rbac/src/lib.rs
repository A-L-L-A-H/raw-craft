//! Deterministic Role-Based Access Control evaluator backed by `contracts/rbac-policies.json`.

#![cfg_attr(test, allow(clippy::unwrap_used, clippy::expect_used, clippy::panic))]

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
        // An unlisted world is treated as a standard-tier open workspace, the
        // same way the TypeScript engine resolves it.
        None => AccessDecision {
            allowed: true,
            role: role.to_string(),
            world_slug: world_slug.to_string(),
            sensitivity: "standard".to_string(),
            reason: None,
        },
    }
}

fn check_policy(role: &str, policy: &WorldAccessPolicy, mode: AccessMode) -> AccessDecision {
    // A standard-tier world is an open operational workspace: every role may
    // read and write it. The TypeScript engine applies the same rule, and the
    // shared golden vectors in contracts/engine-parity-vectors.json assert it.
    if policy.sensitivity.eq_ignore_ascii_case("standard") {
        return AccessDecision {
            allowed: true,
            role: role.to_string(),
            world_slug: policy.world_slug.clone(),
            sensitivity: policy.sensitivity.clone(),
            reason: None,
        };
    }

    let allowed_list = match mode {
        AccessMode::Read => &policy.allowed_read_roles,
        AccessMode::Write => &policy.allowed_write_roles,
    };
    let allowed = allowed_list.iter().any(|r| r.eq_ignore_ascii_case(role));
    let reason = if allowed {
        None
    } else {
        Some(format!(
            "Role \"{role}\" lacks {} permission on \"{}\" ({} tier).",
            mode_label(mode),
            policy.world_slug,
            policy.sensitivity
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

/// The lower-case permission word used in the reason text, matching the
/// TypeScript engine so both sides produce the same message.
fn mode_label(mode: AccessMode) -> &'static str {
    match mode {
        AccessMode::Read => "read",
        AccessMode::Write => "write",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use craft_contracts::load_engine_parity_vectors;

    /// The Rust engine and the TypeScript engine must reach the same decision
    /// for the same input. The vectors in contracts/engine-parity-vectors.json
    /// are shared by both sides.
    #[test]
    fn matches_the_shared_parity_vectors() {
        let vectors = load_engine_parity_vectors().expect("parity vectors must parse");
        assert!(
            !vectors.rbac.cases.is_empty(),
            "the parity vectors must not be empty"
        );

        for vector in &vectors.rbac.cases {
            let mode = if vector.mode.eq_ignore_ascii_case("write") {
                AccessMode::Write
            } else {
                AccessMode::Read
            };
            let decision = evaluate_access(&vector.role, &vector.world_slug, mode);
            assert_eq!(
                decision.allowed, vector.allowed,
                "rbac vector '{}' disagreed on the allowed decision",
                vector.name
            );
            assert_eq!(
                decision.sensitivity, vector.sensitivity,
                "rbac vector '{}' disagreed on the sensitivity tier",
                vector.name
            );
        }
    }

    #[test]
    fn a_standard_tier_world_is_open_to_every_role() {
        let decision = evaluate_access("Guest", "headquarters", AccessMode::Write);
        assert!(decision.allowed);
        assert_eq!(decision.sensitivity, "standard");
    }

    #[test]
    fn an_unlisted_world_is_an_open_standard_workspace() {
        assert!(evaluate_access("Admin", "not-a-world", AccessMode::Read).allowed);
        assert!(evaluate_access("Engineer", "not-a-world", AccessMode::Read).allowed);
    }
}
