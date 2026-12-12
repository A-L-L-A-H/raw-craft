//! Compile-time embedded Single Source of Truth (`/contracts/*.json`) for all Rust binaries.

use serde::{Deserialize, Serialize};
use thiserror::Error;

pub const UNIVERSE_99_RAW: &str = include_str!("../../../contracts/universe-99.json");
pub const RBAC_POLICIES_RAW: &str = include_str!("../../../contracts/rbac-policies.json");
pub const WORKFLOWS_AJ_RAW: &str = include_str!("../../../contracts/workflows-a-j.json");
pub const SCHEMA_VERSION_RAW: &str = include_str!("../../../contracts/schema-version.json");
pub const SYNC_PROTOCOL_RAW: &str = include_str!("../../../contracts/sync-protocol.json");
pub const API_ROUTES_RAW: &str = include_str!("../../../contracts/api-routes.json");
pub const FORGE_LOOM_SCHEMA_RAW: &str = include_str!("../../../contracts/forge-loom.schema.json");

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
pub struct WorkflowChain {
    pub code: String,
    pub name: String,
    pub steps: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkflowsContract {
    pub version: String,
    pub workflows: Vec<WorkflowChain>,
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
