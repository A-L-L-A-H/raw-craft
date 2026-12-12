use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddonDescriptor {
    pub id: String,
    pub name: String,
    pub version: String,
    pub world_slug: Option<String>,
    pub continent: Option<String>,
    pub depends: Vec<String>,
    pub layout_preset: String,
    pub installed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrmModelSpec {
    pub name: String,
    pub table_name: String,
    pub label: String,
    pub plural_label: String,
    pub workspace_scoped: bool,
    pub rec_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrmRecord {
    pub id: String,
    pub workspace_id: Option<String>,
    pub values: Value,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkItemHandoffRequest {
    pub to_world_slug: String,
    pub workspace_id: Option<String>,
    pub note: Option<String>,
    pub workflow_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NexusEventPayload {
    pub workspace_id: String,
    pub from_world_slug: String,
    pub to_world_slug: String,
    pub workflow_code: Option<String>,
    pub event_type: Option<String>,
    pub summary: String,
}

/// Declarative Odoo-style model auto-sync descriptor (zero manual SQL migration files).
pub mod orm_sync {
    pub const KERNEL_MODE: &str = "odoo-style-orm-auto-sync";
    pub const DEFAULT_MODELS_COUNT: usize = 126;
    pub const DEFAULT_ADDONS_COUNT: usize = 100;
}
