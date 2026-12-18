//! Local-First Hybrid Logical Clock (HLC) & Conflict Resolution shared by Desktop, Mobile, and Server.

#![cfg_attr(test, allow(clippy::unwrap_used, clippy::expect_used, clippy::panic))]

use craft_contracts::world_sensitivity;
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;

const PROTECTED_FINANCIAL_SLUGS: &[&str] = &[
    "treasury",
    "general-ledger",
    "billing-mint",
    "fpa-vault",
    "tax-bureau",
    "payroll-mint",
    "identity-keep",
    // The world that is watched is "secops-watch". It was written as
    // "threat-watch" — a world that does not exist — so the protection
    // was on nothing, and the world that is really watched was merged
    // without a word.
    "secops-watch",
];

/// The tiers the protocol names for the authoritative policy.
///
/// The protocol says which worlds the authoritative policy applies to — and
/// it says it by their tier, and the tier of a world lives in the contract
/// of the access.
const AUTHORITATIVE_TIERS: &[&str] = &["restricted", "privileged"];

/// The tier of a world, as the contract of the access holds it.
///
/// The contract is the one the RBAC crate reads, so the tier of a world is
/// the same one whichever plane answered.
fn sensitivity_of_world(world_slug: &str) -> String {
    world_sensitivity(world_slug).unwrap_or_else(|| "standard".to_string())
}

/// Whether a world is held by the server.
///
/// The world used to be judged by whether its name was in the list the
/// protocol writes down — and the list holds only some of the worlds that
/// are really held by the server. So a change to a world of a tier the
/// protocol names was merged without anybody seeing it.
///
/// The list is still honoured, and the tier of the world is honoured too —
/// so a world that is held by the server is held by it whichever way it is
/// named. The TypeScript engine reaches the same decision.
#[must_use]
pub fn is_authoritative_world(world_slug: Option<&str>) -> bool {
    let Some(slug) = world_slug else {
        return false;
    };
    if PROTECTED_FINANCIAL_SLUGS.contains(&slug) {
        return true;
    }
    let sensitivity = sensitivity_of_world(slug).to_lowercase();
    AUTHORITATIVE_TIERS.contains(&sensitivity.as_str())
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Hlc {
    pub physical_ms: u64,
    pub counter: u32,
    pub device_id: String,
}

impl Hlc {
    /// Parses an HLC using the same strict format as the TypeScript engine:
    /// exactly thirteen digits of milliseconds, a four digit counter and a
    /// device id of one to thirty-two word characters.
    ///
    /// The previous parser accepted anything that looked like a number, so a
    /// malformed value parsed here and was rejected there, and the two engines
    /// then disagreed about whether the mutation should be applied.
    #[must_use]
    pub fn parse(raw: &str) -> Option<Self> {
        let raw = raw.trim();
        let (left, device) = raw.split_once('@')?;
        let (ms_str, cnt_str) = left.split_once('#')?;

        if ms_str.len() != 13 || !ms_str.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        if cnt_str.len() != 4 || !cnt_str.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        if device.is_empty()
            || device.len() > 32
            || !device
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
        {
            return None;
        }

        Some(Self {
            physical_ms: ms_str.parse().ok()?,
            counter: cnt_str.parse().ok()?,
            device_id: device.to_string(),
        })
    }

    #[must_use]
    pub fn format(&self) -> String {
        format!(
            "{:013}#{:04}@{}",
            self.physical_ms, self.counter, self.device_id
        )
    }

    /// Whether the clock is within the drift the protocol allows.
    ///
    /// The protocol declares the drift, and nothing read it — so a device
    /// whose clock was an hour ahead was taken at its word, and its change
    /// won against every change of every other device. And it kept
    /// winning: the change of the other device was older than the change
    /// of the device that was ahead, so it was dropped as stale. So one
    /// device with a wrong clock silenced every other device of the
    /// workspace.
    ///
    /// A clock that is behind is not refused — a device that was offline
    /// for a while has a clock that is older, and its change is the one
    /// the server was waiting for.
    #[must_use]
    pub fn within_drift(&self, now_ms: u64, max_drift_ms: u64) -> bool {
        self.physical_ms.saturating_sub(now_ms) <= max_drift_ms
    }
}

impl Ord for Hlc {
    fn cmp(&self, other: &Self) -> Ordering {
        self.physical_ms
            .cmp(&other.physical_ms)
            .then_with(|| self.counter.cmp(&other.counter))
            .then_with(|| self.device_id.cmp(&other.device_id))
    }
}

impl PartialOrd for Hlc {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncMergeInput {
    pub world_slug: Option<String>,
    pub current_hlc: String,
    pub current_rev: u64,
    pub incoming_hlc: String,
    pub incoming_base_rev: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncMergeDecision {
    pub outcome: String,
    pub winning_hlc: String,
    pub reason: String,
}

#[must_use]
pub fn resolve_sync_conflict(input: &SyncMergeInput) -> SyncMergeDecision {
    let is_protected = is_authoritative_world(input.world_slug.as_deref());

    if is_protected {
        if let Some(base_rev) = input.incoming_base_rev {
            if base_rev < input.current_rev {
                return SyncMergeDecision {
                    outcome: "conflict_review".to_string(),
                    winning_hlc: input.current_hlc.clone(),
                    reason: format!(
                        "Financial/Privileged domain \"{}\" rejected stale revision {base_rev} < {}; requires server reconciliation.",
                        input.world_slug.as_deref().unwrap_or("protected"),
                        input.current_rev
                    ),
                };
            }
        }
    }

    // The decision table is the same as the TypeScript engine:
    //   - no current value, or the incoming value is newer or equal -> applied
    //   - anything else -> the current value is kept
    // The comparison falls back to a lexicographic comparison when either
    // value is malformed, so a malformed pair can never flip the decision
    // between the two engines.
    let incoming = Hlc::parse(&input.incoming_hlc);
    let current = Hlc::parse(&input.current_hlc);

    let incoming_is_newer = match (&incoming, &current) {
        (Some(inc), Some(cur)) => inc >= cur,
        (Some(_), None) => true,
        (None, Some(_)) => false,
        (None, None) => input.incoming_hlc >= input.current_hlc,
    };

    if input.current_hlc.trim().is_empty() || incoming_is_newer {
        return SyncMergeDecision {
            outcome: "applied".to_string(),
            winning_hlc: input.incoming_hlc.clone(),
            reason: "Incoming HLC is newer or equal (LWW applied).".to_string(),
        };
    }

    SyncMergeDecision {
        outcome: "ignored_stale".to_string(),
        winning_hlc: input.current_hlc.clone(),
        reason: "Local/server HLC is newer than incoming offline mutation.".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use craft_contracts::load_engine_parity_vectors;

    /// The Rust engine and the TypeScript engine must reach the same merge
    /// decision for the same input. The vectors in
    /// contracts/engine-parity-vectors.json are shared by both sides.
    #[test]
    fn matches_the_shared_parity_vectors() {
        let vectors = load_engine_parity_vectors().expect("parity vectors must parse");
        assert!(
            !vectors.hlc_merge.cases.is_empty(),
            "the parity vectors must not be empty"
        );

        for vector in &vectors.hlc_merge.cases {
            let decision = resolve_sync_conflict(&SyncMergeInput {
                world_slug: None,
                current_hlc: vector.current_hlc.clone(),
                current_rev: 1,
                incoming_hlc: vector.incoming_hlc.clone(),
                incoming_base_rev: None,
            });
            assert_eq!(
                decision.outcome, vector.outcome,
                "hlc vector '{}' disagreed on the outcome",
                vector.name
            );
            assert_eq!(
                decision.winning_hlc, vector.winning_hlc,
                "hlc vector '{}' disagreed on the winning value",
                vector.name
            );
        }
    }

    #[test]
    fn a_malformed_hlc_does_not_parse() {
        assert!(Hlc::parse("not-an-hlc").is_none());
        assert!(Hlc::parse("1740000000000#1@web").is_none());
        assert!(Hlc::parse("174000000000#0001@web").is_none());
        assert!(Hlc::parse("1740000000000#0001@").is_none());
        assert!(Hlc::parse("1740000000000#0001@web space").is_none());
        assert!(Hlc::parse("1740000000000#0001@web").is_some());
    }
}
