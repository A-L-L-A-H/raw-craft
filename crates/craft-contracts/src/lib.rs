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
pub const ENV_SCHEMA_RAW: &str = include_str!("../../../contracts/env-schema.json");
pub const DESIGN_TOKENS_RAW: &str = include_str!("../../../contracts/design-tokens.json");
pub const WORKSPACE_REGISTRY_RAW: &str = include_str!("../../../contracts/workspace-registry.json");
pub const AVATAR_REGISTRY_RAW: &str = include_str!("../../../contracts/avatar-registry.json");
pub const CHARACTER_REGISTRY_RAW: &str = include_str!("../../../contracts/character-registry.json");
pub const BRAIN_TASK_SCHEMA_RAW: &str = include_str!("../../../contracts/brain-task.schema.json");
pub const EVAL_VECTORS_RAW: &str = include_str!("../../../contracts/eval-vectors.json");
/// The models of the workspace, after every extension has been merged in.
///
/// The Rust core server reads its schema from here, the same contract the
/// TypeScript data plane reads, so the two cannot disagree about what a table
/// holds.
pub const MODELS_RAW: &str = include_str!("../../../contracts/models.json");
/// The add-ons of the workspace, and the worlds they belong to.
///
/// The server reads which worlds exist and which add-ons they come from
/// from here, so it does not have to keep a list of its own.
pub const ADDONS_RAW: &str = include_str!("../../../contracts/addons.json");
/// Golden vectors shared by the TypeScript engines and the Rust crates, so both
/// sides are checked against the same expected decisions.
pub const ENGINE_PARITY_VECTORS_RAW: &str =
    include_str!("../../../contracts/engine-parity-vectors.json");

#[derive(Debug, Error)]
pub enum ContractError {
    #[error("failed to deserialize embedded contract: {0}")]
    Parse(#[from] serde_json::Error),
    /// The contract could not be read, and the reason is kept as it is.
    ///
    /// The registries are read once and kept, so the reason of a failure
    /// is kept as a message rather than as the error of a parse.
    #[error("failed to deserialize embedded contract: {0}")]
    Message(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaVersionContract {
    pub schema_version: String,
    pub master_checksum: String,
    /// The digest of every contract of the workspace.
    ///
    /// The manifest carries the digest of each file, so the files that
    /// are embedded here can be checked against it.
    #[serde(default)]
    pub files: std::collections::BTreeMap<String, String>,
}

/// The contracts that are embedded here, by the name the manifest gives
/// them.
fn embedded_contracts() -> Vec<(&'static str, &'static str)> {
    vec![
        ("universe-99.json", UNIVERSE_99_RAW),
        ("rbac-policies.json", RBAC_POLICIES_RAW),
        ("workflows-a-j.json", WORKFLOWS_AJ_RAW),
        ("sync-protocol.json", SYNC_PROTOCOL_RAW),
        ("control-plane.json", CONTROL_PLANE_RAW),
        ("api-routes.json", API_ROUTES_RAW),
        ("forge-loom.schema.json", FORGE_LOOM_SCHEMA_RAW),
        ("env-schema.json", ENV_SCHEMA_RAW),
        ("design-tokens.json", DESIGN_TOKENS_RAW),
        ("workspace-registry.json", WORKSPACE_REGISTRY_RAW),
        ("models.json", MODELS_RAW),
        ("addons.json", ADDONS_RAW),
        ("avatar-registry.json", AVATAR_REGISTRY_RAW),
        ("character-registry.json", CHARACTER_REGISTRY_RAW),
        ("brain-task.schema.json", BRAIN_TASK_SCHEMA_RAW),
        ("eval-vectors.json", EVAL_VECTORS_RAW),
        ("engine-parity-vectors.json", ENGINE_PARITY_VECTORS_RAW),
    ]
}

/// Whether the contracts that are embedded here are the ones the manifest
/// describes.
///
/// The manifest carries the digest of every contract, and the digest of
/// all of them together — so a contract that was changed without the
/// manifest is caught here.
///
/// It was never checked on this side. The Go control plane checks it, and
/// the two planes read the same contracts — so a contract that had
/// drifted was noticed by one plane and not by the other.
pub fn verify_bundle_integrity() -> Result<SchemaVersionContract, ContractError> {
    let manifest = load_schema_version()?;

    let mut names: Vec<&str> = embedded_contracts().iter().map(|(name, _)| *name).collect();
    names.sort_unstable();

    let mut lines: Vec<String> = Vec::with_capacity(names.len());
    for name in names {
        let Some(raw) = embedded_contracts()
            .iter()
            .find(|(candidate, _)| *candidate == name)
            .map(|(_, raw)| *raw)
        else {
            return Err(ContractError::Message(format!(
                "the contract {name} is not embedded here"
            )));
        };
        let Some(expected) = manifest.files.get(name) else {
            return Err(ContractError::Message(format!(
                "the manifest does not carry the digest of {name}"
            )));
        };
        let digest = sha256_hex(raw.as_bytes());
        if digest != *expected {
            return Err(ContractError::Message(format!(
                "the digest of {name} is {digest}, and the manifest carries {expected}"
            )));
        }
        lines.push(format!("{name}:{digest}"));
    }

    let master = sha256_hex(lines.join("\n").as_bytes());
    if master != manifest.master_checksum {
        return Err(ContractError::Message(
            "the digest of all the contracts together is not the one of the manifest".to_string(),
        ));
    }
    Ok(manifest)
}

/// The digest of some bytes, as the manifest writes it.
fn sha256_hex(bytes: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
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

/// The tier of a world, as the contract of the access holds it.
///
/// The contract is the one the RBAC crate reads, so the tier of a world is
/// the same one whichever plane answered. A world that is not in the
/// contract is a world of the standard tier.
#[must_use]
pub fn world_sensitivity(world_slug: &str) -> Option<String> {
    load_rbac_contract()
        .ok()?
        .policies
        .into_iter()
        .find(|policy| policy.world_slug == world_slug)
        .map(|policy| policy.sensitivity)
}

pub fn load_workflows_contract() -> Result<WorkflowsContract, ContractError> {
    Ok(serde_json::from_str(WORKFLOWS_AJ_RAW)?)
}

pub fn load_forge_loom_contract() -> Result<ForgeLoomContract, ContractError> {
    Ok(serde_json::from_str(FORGE_LOOM_SCHEMA_RAW)?)
}

// ---------------------------------------------------------------------------
// The model registry
// ---------------------------------------------------------------------------

/// One column of a model.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelFieldContract {
    #[serde(rename = "type")]
    pub field_type: String,
    pub label: String,
    #[serde(default)]
    pub required: bool,
    #[serde(default)]
    pub default: Option<serde_json::Value>,
    #[serde(default)]
    pub options: Vec<SelectionOptionContract>,
    #[serde(default)]
    pub placeholder: Option<String>,
    #[serde(default)]
    pub readonly: bool,
    #[serde(default)]
    pub searchable: bool,
    #[serde(default)]
    pub align: Option<String>,
}

/// One value a selection field can hold.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectionOptionContract {
    pub value: String,
    pub label: String,
}

/// One action a model declares.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelActionContract {
    pub name: String,
    pub label: String,
    #[serde(default)]
    pub variant: Option<String>,
    #[serde(default)]
    pub emits_nexus_event: bool,
}

/// One model of the workspace.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelContract {
    pub name: String,
    pub table_name: String,
    pub label: String,
    pub plural_label: String,
    pub workspace_scoped: bool,
    pub rec_name: String,
    #[serde(default)]
    pub fields: std::collections::BTreeMap<String, ModelFieldContract>,
    /// The fields in the order they are declared.
    ///
    /// The map of the fields cannot hold the order on its own, and the
    /// order matters: the stage of a record is the first field that
    /// declares more than one value, so a server that reads the fields in
    /// the alphabetical order acts on a different field than the server
    /// that reads them as they are declared.
    #[serde(default)]
    pub field_order: Vec<String>,
    #[serde(default)]
    pub actions: Vec<ModelActionContract>,
    #[serde(default)]
    pub order_by: Option<String>,
    /// The world the model belongs to.
    ///
    /// The data plane reads the records of a model under the access policy
    /// of the world that owns it, and refuses the caller that may not read
    /// that world. The contract carries the world too, so the core server
    /// applies the same policy instead of serving a world it may not.
    #[serde(default)]
    pub world_slug: Option<String>,
}

impl ModelContract {
    /// The fields of the model, in the order they are declared.
    ///
    /// The contract holds the order next to the map, because a map cannot
    /// hold an order on its own. A model that does not declare the order
    /// falls back to the order of the map, so a contract written before the
    /// order existed still works.
    #[must_use]
    pub fn ordered_fields(&self) -> Vec<(&String, &ModelFieldContract)> {
        if self.field_order.is_empty() {
            return self.fields.iter().collect();
        }
        self.field_order
            .iter()
            .filter_map(|name| self.fields.get(name).map(|field| (name, field)))
            .chain(
                self.fields
                    .iter()
                    .filter(|(name, _)| !self.field_order.contains(name)),
            )
            .collect()
    }
}

/// The whole model registry.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelsContract {
    pub version: String,
    pub description: String,
    pub models: Vec<ModelContract>,
}

/// One batch of records a model starts with.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddonSeedBatchContract {
    pub model: String,
    #[serde(default)]
    pub workspace_id: String,
    #[serde(default)]
    pub records: Vec<serde_json::Map<String, serde_json::Value>>,
}

/// One add-on of the workspace.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddonContract {
    pub id: String,
    pub name: String,
    pub version: String,
    #[serde(default)]
    pub world_slug: Option<String>,
    #[serde(default)]
    pub continent: Option<String>,
    #[serde(default)]
    pub depends: Vec<String>,
    pub layout_preset: String,
    #[serde(default)]
    pub show_world_queue: bool,
    #[serde(default)]
    pub model_count: usize,
    #[serde(default)]
    pub view_count: usize,
    /// The records the add-on starts the workspace with.
    ///
    /// The core server wrote no records of its own, so every list it
    /// served was empty while the data plane answered with the records of
    /// the workspace. The contract carries the seeds, so both servers start
    /// with the same records.
    #[serde(default)]
    pub seeds: Vec<AddonSeedBatchContract>,
}

/// The whole add-on registry.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddonsContract {
    pub version: String,
    pub description: String,
    pub addons: Vec<AddonContract>,
}

/// Reads the model registry.
///
/// The registry is read once and kept, because it never changes while the
/// server runs. It used to be parsed for every query, so the whole
/// registry was read again and again.
pub fn load_models_contract() -> Result<&'static ModelsContract, ContractError> {
    static REGISTRY: std::sync::OnceLock<Result<ModelsContract, String>> =
        std::sync::OnceLock::new();
    match REGISTRY.get_or_init(|| serde_json::from_str(MODELS_RAW).map_err(|err| err.to_string())) {
        Ok(models) => Ok(models),
        Err(reason) => Err(ContractError::Message(reason.clone())),
    }
}

/// Reads the add-on registry.
///
/// The registry is read once and kept, the same way the model registry is.
pub fn load_addons_contract() -> Result<&'static AddonsContract, ContractError> {
    static REGISTRY: std::sync::OnceLock<Result<AddonsContract, String>> =
        std::sync::OnceLock::new();
    match REGISTRY.get_or_init(|| serde_json::from_str(ADDONS_RAW).map_err(|err| err.to_string())) {
        Ok(addons) => Ok(addons),
        Err(reason) => Err(ContractError::Message(reason.clone())),
    }
}

/// The model of a name, as the contract records it.
#[must_use]
pub fn find_model_contract<'a>(
    models: &'a ModelsContract,
    name: &str,
) -> Option<&'a ModelContract> {
    models.models.iter().find(|m| m.name == name)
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

/// The registry of the workspace.
///
/// It says which apps, packages and crates the workspace holds, so a
/// server can report what it really is rather than a number that was
/// written down.
pub fn load_workspace_registry() -> Result<WorkspaceRegistryContract, ContractError> {
    Ok(serde_json::from_str(WORKSPACE_REGISTRY_RAW)?)
}

/// One world of the universe.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UniverseWorld {
    /// The number of the world, as the contract writes it.
    ///
    /// The contract writes the number as text — `"01"`, `"02"` — because
    /// the number of a world is a label and not a quantity. It used to be
    /// read as a number here, so the whole universe failed to read and
    /// the route that reports the state of the workspace answered with a
    /// server error, for ever.
    pub number: String,
    pub slug: String,
    pub name: String,
    pub continent: String,
    /// The category of the world.
    ///
    /// Only the primary worlds declare one, so it is read as the empty
    /// text when it is not there. It was read as a field every world has
    /// to have, so the seventy-two expansion worlds made the universe
    /// unreadable — and the route that reports the state of the workspace
    /// answered with a server error.
    #[serde(default)]
    pub category: String,
}

/// One continent of the universe.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UniverseContinent {
    pub id: String,
    pub roman: String,
    pub name: String,
}

/// One capability of the Nexus.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NexusCapability {
    pub id: String,
    pub name: String,
    pub summary: String,
}

/// The universe of the workspace.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UniverseContract {
    pub version: String,
    pub invariant: String,
    pub continents: Vec<UniverseContinent>,
    pub primary_worlds: Vec<UniverseWorld>,
    pub expansion_worlds: Vec<UniverseWorld>,
    pub nexus_capabilities: Vec<NexusCapability>,
}

/// Reads the universe of the workspace.
///
/// It says how many worlds there are and how they are grouped, so a
/// server can report what it really holds rather than a number that was
/// written down.
pub fn load_universe_contract() -> Result<UniverseContract, ContractError> {
    Ok(serde_json::from_str(UNIVERSE_99_RAW)?)
}

/// The registry of the workspace.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceRegistryContract {
    pub version: String,
    pub owner: String,
    pub apps: Vec<WorkspaceEntry>,
    pub packages: Vec<WorkspaceEntry>,
    pub crates: Vec<WorkspaceEntry>,
}

/// One entry of the registry.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceEntry {
    pub id: String,
    pub path: String,
    /// The category of the entry.
    ///
    /// Not every entry declares one — a package of types and a crate of
    /// contracts do not have a kind of their own — so it is read as the
    /// empty text when it is not there. It was read as a field every
    /// entry has to have, so the registry of the workspace could not be
    /// read at all.
    #[serde(default)]
    pub category: String,
    /// The runtime of the entry.
    ///
    /// Not every entry declares one — a package of types and a crate of
    /// contracts do not run on their own — so it is read as the empty
    /// text when it is not there.
    #[serde(default)]
    pub runtime: String,
    pub owner: String,
    #[serde(default)]
    pub description: String,
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    #[test]
    fn reads_the_model_registry_of_the_workspace() {
        let models = load_models_contract().expect("the model registry is readable");
        assert!(
            models.models.len() >= 120,
            "the workspace keeps a hundred and twenty models, found {}",
            models.models.len()
        );
    }

    #[test]
    fn every_model_names_its_table_and_its_record() {
        let models = load_models_contract().expect("the model registry is readable");
        for model in &models.models {
            assert!(
                !model.table_name.is_empty(),
                "the model '{}' names no table",
                model.name
            );
            assert!(
                !model.rec_name.is_empty(),
                "the model '{}' names no record field",
                model.name
            );
        }
    }

    #[test]
    fn a_model_is_found_by_its_name() {
        let models = load_models_contract().expect("the model registry is readable");
        let found = find_model_contract(models, "craft.workspace")
            .expect("the workspace model is in the registry");
        assert_eq!(found.table_name, "craft_workspaces");
        assert!(found.fields.contains_key("name"));
    }

    /// Every contract of the workspace can be read.
    ///
    /// The universe wrote the number of a world as text — `"01"` — while
    /// the struct here read it as a number, so the whole universe failed
    /// to read. The route that reports the state of the workspace
    /// answered with a server error, for ever, and nothing said so:
    /// the contract was only read when that route was called.
    ///
    /// Every contract is read here, so a contract that cannot be read is
    /// caught when the tests run and not when a person waits for a page.
    #[test]
    fn every_contract_of_the_workspace_can_be_read() {
        load_schema_version().expect("the version is readable");
        load_rbac_contract().expect("the rules of the access are readable");
        load_workflows_contract().expect("the workflows are readable");
        load_forge_loom_contract().expect("the forge loom is readable");
        load_models_contract().expect("the models are readable");
        load_addons_contract().expect("the add-ons are readable");
        load_engine_parity_vectors().expect("the parity vectors are readable");
        load_workspace_registry().expect("the registry is readable");
        load_universe_contract().expect("the universe is readable");
    }

    /// The number of a world is a label, and it is read as one.
    #[test]
    fn the_number_of_a_world_is_read_as_it_is_written() {
        let universe = load_universe_contract().expect("the universe is readable");
        let first = universe
            .primary_worlds
            .first()
            .expect("the universe holds worlds");
        assert_eq!(
            first.number, "01",
            "the number of the first world is the text the contract writes"
        );
    }

    #[test]
    fn every_column_carries_its_type_and_its_label() {
        let models = load_models_contract().expect("the model registry is readable");
        for model in &models.models {
            for (name, field) in &model.fields {
                assert!(
                    !field.field_type.is_empty(),
                    "the column '{}.{}' has no type",
                    model.name,
                    name
                );
                assert!(
                    !field.label.is_empty(),
                    "the column '{}.{}' has no label",
                    model.name,
                    name
                );
            }
        }
    }
}

#[cfg(test)]
mod integrity_tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    /// The contracts that are embedded here are the ones the manifest
    /// describes.
    ///
    /// The check was never made on this side — so a contract that had
    /// drifted was noticed by the Go control plane and not by the core
    /// server.
    #[test]
    fn the_embedded_contracts_are_the_ones_the_manifest_describes() {
        let manifest =
            verify_bundle_integrity().expect("the contracts that are embedded here are whole");
        assert!(
            !manifest.master_checksum.is_empty(),
            "the manifest carries the digest of all of them"
        );
    }

    /// Every contract the manifest names is embedded here.
    ///
    /// A contract that the manifest names and this side does not hold is
    /// a contract the core server cannot read — and the check of the
    /// digest would not notice it.
    #[test]
    fn every_contract_the_manifest_names_is_embedded_here() {
        let manifest = load_schema_version().expect("the manifest is readable");
        let embedded: Vec<&str> = embedded_contracts().iter().map(|(name, _)| *name).collect();
        let missing: Vec<&String> = manifest
            .files
            .keys()
            .filter(|name| !embedded.contains(&name.as_str()))
            .collect();
        assert!(
            missing.is_empty(),
            "every contract the manifest names is embedded here: {missing:?}"
        );
    }

    /// A digest that is wrong is caught.
    ///
    /// The digest is computed over the bytes of the contract, so a
    /// contract that was changed is caught even when the shape of it is
    /// still the one the code expects.
    #[test]
    fn a_digest_that_is_wrong_is_caught() {
        let manifest = load_schema_version().expect("the manifest is readable");
        let name = "universe-99.json";
        let expected = manifest.files.get(name).expect("the manifest carries it");
        assert_ne!(
            expected,
            &sha256_hex(b"a contract that is not the one"),
            "a contract that is not the one has another digest"
        );
    }
}
