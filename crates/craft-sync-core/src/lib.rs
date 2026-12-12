//! Local-First Hybrid Logical Clock (HLC) & Conflict Resolution shared by Desktop, Mobile, and Server.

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
    "threat-watch",
];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Hlc {
    pub physical_ms: u64,
    pub counter: u32,
    pub device_id: String,
}

impl Hlc {
    #[must_use]
    pub fn parse(raw: &str) -> Option<Self> {
        let (left, device) = raw.trim().split_once('@')?;
        let (ms_str, cnt_str) = left.split_once('#')?;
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
    let is_protected = input
        .world_slug
        .as_deref()
        .is_some_and(|slug| PROTECTED_FINANCIAL_SLUGS.contains(&slug));

    if is_protected {
        if let Some(base_rev) = input.incoming_base_rev {
            if base_rev < input.current_rev {
                return SyncMergeDecision {
                    outcome: "conflict_review".to_string(),
                    winning_hlc: input.current_hlc.clone(),
                    reason: format!(
                        "Protected domain rejected stale revision {base_rev} < {}; requires server reconciliation.",
                        input.current_rev
                    ),
                };
            }
        }
    }

    match (
        Hlc::parse(&input.incoming_hlc),
        Hlc::parse(&input.current_hlc),
    ) {
        (Some(inc), Some(cur)) if inc >= cur => SyncMergeDecision {
            outcome: "applied".to_string(),
            winning_hlc: input.incoming_hlc.clone(),
            reason: "Incoming HLC is newer or equal (LWW applied).".to_string(),
        },
        (Some(_), None) => SyncMergeDecision {
            outcome: "applied".to_string(),
            winning_hlc: input.incoming_hlc.clone(),
            reason: "Initial record creation accepted.".to_string(),
        },
        _ => SyncMergeDecision {
            outcome: "ignored_stale".to_string(),
            winning_hlc: input.current_hlc.clone(),
            reason: "Server HLC is newer than offline delta.".to_string(),
        },
    }
}
