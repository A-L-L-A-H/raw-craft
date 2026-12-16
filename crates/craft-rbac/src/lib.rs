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
    /// The policy that was applied.
    ///
    /// The data plane sends the whole policy in the body of a refusal, so a
    /// client can show why the world is closed. The core server sends the
    /// same policy, so the answer reads the same whichever plane answered.
    pub policy: Option<WorldAccessPolicy>,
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
            policy: None,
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
            policy: None,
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
            policy: Some(policy.clone()),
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
        // The reason reads the way the TypeScript engine reads it, so the
        // two planes explain a refusal in the same words.
        Some(format!(
            "Role \"{role}\" is not authorized to {} \"{}\" ({} tier — requires {}).",
            action_label(mode),
            policy.world_slug,
            policy.sensitivity.to_uppercase(),
            allowed_list.join(" or ")
        ))
    };
    AccessDecision {
        allowed,
        role: role.to_string(),
        world_slug: policy.world_slug.clone(),
        sensitivity: policy.sensitivity.clone(),
        reason,
        policy: Some(policy.clone()),
    }
}

/// The phrase used in the reason text, matching the TypeScript engine so
/// both sides produce the same message.
fn action_label(mode: AccessMode) -> &'static str {
    match mode {
        AccessMode::Read => "view records in",
        AccessMode::Write => "modify or execute actions in",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use craft_contracts::load_engine_parity_vectors;

    /// Every world, every role and both ways are answered the way the
    /// contract says.
    ///
    /// The shared vectors held a handful of cases — so a policy that the
    /// contract declared closed could be answered open by the engine, and
    /// the vectors would not have said so. So every combination of the
    /// contract is checked here, and the TypeScript engine is checked
    /// against the same contract by the gate of the suite.
    #[test]
    fn every_policy_of_the_contract_is_answered_the_way_the_contract_says() {
        let contract = craft_contracts::load_rbac_contract().expect("the contract must load");
        assert!(
            contract.policies.len() > 50,
            "the contract holds the policy of every world"
        );

        let mut checked = 0usize;
        for policy in &contract.policies {
            for role in &contract.roles {
                for mode in [AccessMode::Read, AccessMode::Write] {
                    let allowed_list = match mode {
                        AccessMode::Read => &policy.allowed_read_roles,
                        AccessMode::Write => &policy.allowed_write_roles,
                    };
                    let expected = if policy.sensitivity.eq_ignore_ascii_case("standard") {
                        true
                    } else {
                        allowed_list
                            .iter()
                            .any(|listed| listed.eq_ignore_ascii_case(role))
                    };

                    let decision = evaluate_access(role, &policy.world_slug, mode);
                    assert_eq!(
                        decision.allowed, expected,
                        "the role {role} in {:?} of {} is answered {}",
                        mode, policy.world_slug, decision.allowed
                    );
                    checked += 1;
                }
            }
        }
        assert!(
            checked > 500,
            "every combination of the contract was checked"
        );
    }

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

    /// The security operations team may watch the security of the workspace.
    ///
    /// The role was in the contract of the access rules, but it was in no
    /// list of any world — so the team could read no world at all, not even
    /// the watchtower it is there to watch.
    #[test]
    fn the_security_team_may_watch_the_security_of_the_workspace() {
        for world in [
            "secops-watch",
            "guardian-citadel",
            "guardrail-gate",
            "risk-bastion",
        ] {
            assert!(
                evaluate_access("SecOps", world, AccessMode::Read).allowed,
                "the security team may read '{world}'"
            );
            assert!(
                evaluate_access("SecOps", world, AccessMode::Write).allowed,
                "the security team may change '{world}'"
            );
        }
    }

    /// The security team has no business in the worlds that hold the money
    /// or the contracts of the company.
    #[test]
    fn the_security_team_may_not_touch_the_money_or_the_contracts() {
        for world in ["treasury", "payroll-mint", "boardroom", "legal-hall"] {
            assert!(
                !evaluate_access("SecOps", world, AccessMode::Read).allowed,
                "the security team may not read '{world}'"
            );
            assert!(
                !evaluate_access("SecOps", world, AccessMode::Write).allowed,
                "the security team may not change '{world}'"
            );
        }
    }

    #[test]
    fn an_unlisted_world_is_an_open_standard_workspace() {
        assert!(evaluate_access("Admin", "not-a-world", AccessMode::Read).allowed);
        assert!(evaluate_access("Engineer", "not-a-world", AccessMode::Read).allowed);
    }
}
