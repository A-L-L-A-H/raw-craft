//! Compile-time embedded Single Source of Truth (`/contracts/*.json`) for all Rust binaries.

use serde::{Deserialize, Serialize};
use thiserror::Error;

pub const UNIVERSE_99_RAW: &str = include_str!("../../../contracts/universe-99.json");
pub const RBAC_POLICIES_RAW: &str = include_str!("../../../contracts/rbac-policies.json");
pub const WORKFLOWS_AJ_RAW: &str = include_str!("../../../contracts/workflows-a-j.json");
pub const SCHEMA_VERSION_RAW: &str = include_str!("../../../contracts/schema-version.json");
pub const SYNC_PROTOCOL_RAW: &str = include_str!("../../../contracts/sync-protocol.json");
pub const CONTROL_PLANE_RAW: &str = include_str!("../../../contracts/control-plane.json");
pub const API_ROUTES_RAW: &str = include_str!("../../../contracts/api-routes.json");
pub const FORGE_LOOM_SCHEMA_RAW: &str = include_str!("../../../contracts/forge-loom.schema.json");
pub const WORKSPACE_REGISTRY_RAW: &str = include_str!("../../../contracts/workspace-registry.json");
pub const ENV_SCHEMA_RAW: &str = include_str!("../../../contracts/env-schema.json");
pub const DESIGN_TOKENS_RAW: &str = include_str!("../../../contracts/design-tokens.json");
/// Golden vectors shared by the TypeScript engines and the Rust crates, so both
/// sides are checked against the same expected decisions.
pub const ENGINE_PARITY_VECTORS_RAW: &str =
    include_str!("../../../contracts/engine-parity-vectors.json");

#[derive(Debug, Error)]
pub enum ContractError {
    #[error("failed to deserialize embedded contract: {0}")]
    Parse(#[from] serde_json::Error),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaVersionContract {
    pub schema_version: String,
    pub master_checksum: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorldAccessPolicy {
    pub world_slug: String,
    pub sensitivity: String,
    pub allowed_read_roles: Vec<String>,
    pub allowed_write_roles: Vec<String>,
    pub rationale: String,
    pub authority_owner: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RbacContract {
    pub version: String,
    pub roles: Vec<String>,
    pub tiers: Vec<String>,
    pub policies: Vec<WorldAccessPolicy>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkflowStep {
    pub world_slug: String,
    pub action: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkflowChain {
    pub code: String,
    pub name: String,
    pub steps: Vec<WorkflowStep>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkflowsContract {
    pub version: String,
    pub workflows: Vec<WorkflowChain>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceEntry {
    pub id: String,
    pub path: String,
    pub category: String,
    pub runtime: String,
    pub owner: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceRegistryContract {
    pub version: String,
    pub owner: String,
    pub apps: Vec<WorkspaceEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ForgePolicyDefaults {
    pub max_diff_lines_per_patch: u32,
    pub auto_verify_on_approve: bool,
    pub auto_rollback_on_fail: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ForgeLoomContract {
    pub version: String,
    pub snapshot_format_version: String,
    pub providers: Vec<String>,
    pub sub_agent_roles: Vec<String>,
    pub pipeline_stage_order: Vec<String>,
    pub pipeline_statuses: Vec<String>,
    pub starter_mcp_server_ids: Vec<String>,
    pub default_policy: ForgePolicyDefaults,
    pub doctor_pillars: Vec<String>,
}

pub fn load_schema_version() -> Result<SchemaVersionContract, ContractError> {
    Ok(serde_json::from_str(SCHEMA_VERSION_RAW)?)
}

pub fn load_rbac_contract() -> Result<RbacContract, ContractError> {
    Ok(serde_json::from_str(RBAC_POLICIES_RAW)?)
}

pub fn load_workflows_contract() -> Result<WorkflowsContract, ContractError> {
    Ok(serde_json::from_str(WORKFLOWS_AJ_RAW)?)
}

pub fn load_forge_loom_contract() -> Result<ForgeLoomContract, ContractError> {
    Ok(serde_json::from_str(FORGE_LOOM_SCHEMA_RAW)?)
}

// ---------------------------------------------------------------------------
// Shared engine parity vectors
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RbacParityVector {
    pub name: String,
    pub role: String,
    pub world_slug: String,
    pub mode: String,
    pub allowed: bool,
    pub sensitivity: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LedgerEntryVector {
    pub ref_code: String,
    /// Amounts are strings so a total beyond the safe integer range of a
    /// JSON number survives the round trip.
    pub debit_cents: String,
    pub credit_cents: String,
    pub currency: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LedgerParityVector {
    pub name: String,
    pub entries: Vec<LedgerEntryVector>,
    pub balanced: bool,
    pub total_debit_cents: String,
    pub total_credit_cents: String,
    pub variance_cents: String,
    pub entry_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HlcMergeParityVector {
    pub name: String,
    pub current_hlc: String,
    pub incoming_hlc: String,
    pub outcome: String,
    pub winning_hlc: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineParityVectors {
    pub version: String,
    pub rbac: RbacVectorSection,
    pub ledger: LedgerVectorSection,
    pub hlc_merge: HlcMergeVectorSection,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RbacVectorSection {
    pub note: String,
    pub cases: Vec<RbacParityVector>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LedgerVectorSection {
    pub note: String,
    pub cases: Vec<LedgerParityVector>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HlcMergeVectorSection {
    pub note: String,
    pub cases: Vec<HlcMergeParityVector>,
}

/// The golden vectors both engines are checked against.
pub fn load_engine_parity_vectors() -> Result<EngineParityVectors, ContractError> {
    Ok(serde_json::from_str(ENGINE_PARITY_VECTORS_RAW)?)
}

pub fn load_workspace_registry() -> Result<WorkspaceRegistryContract, ContractError> {
    Ok(serde_json::from_str(WORKSPACE_REGISTRY_RAW)?)
}
