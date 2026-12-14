use crate::db::orm::{OrmEngine, OrmError, OrmSearchOptions};
use craft_contracts::{
    load_addons_contract, load_models_contract, load_schema_version, load_universe_contract,
    load_workspace_registry,
};
use loco_rs::prelude::*;
use serde_json::json;

/// What the workspace holds, counted rather than written down.
///
/// The counts used to be two constants, so the server reported the same
/// numbers whatever it had actually been given. They are counted now: the
/// models and the add-ons from the contract, the worlds and the continents
/// from the universe, the registry from the registry, and the records from
/// the database.
pub async fn meta(State(ctx): State<AppContext>) -> Result<Response> {
    let engine = OrmEngine::new(ctx.db.clone());

    let models_count = load_models_contract().map_or(0, |c| c.models.len());
    let addons_count = load_addons_contract().map_or(0, |c| c.addons.len());

    // The universe says how many worlds there are and how they are
    // grouped, so the numbers cannot drift from the contract.
    //
    // A failure of the contract is a failure of the server, not a count of
    // nothing: it used to be swallowed, so the server reported a workspace
    // with no worlds at all.
    let universe = load_universe_contract().map_err(|err| Error::Message(err.to_string()))?;
    let continents_count = universe.continents.len();
    let worlds_count = universe.primary_worlds.len() + universe.expansion_worlds.len();
    let nexus_capabilities_count = universe.nexus_capabilities.len();

    // The registry says which apps, packages and crates the workspace
    // holds.
    let registry = load_workspace_registry().map_err(|err| Error::Message(err.to_string()))?;
    let apps_count = registry.apps.len();
    let packages_count = registry.packages.len();
    let crates_count = registry.crates.len();

    // The version is the one the contract declares, so the server does
    // not report a version of its own.
    let version =
        load_schema_version().map_or_else(|_| "unknown".to_string(), |v| v.schema_version);

    let workspaces_count = count_records(&engine, "craft.workspace", None)
        .await
        .map_err(|err| Error::Message(err.to_string()))?;
    let work_items_count = count_records(&engine, "craft.work_item", Some(REPORTED_WORKSPACE))
        .await
        .map_err(|err| Error::Message(err.to_string()))?;
    let nexus_events_count = count_records(&engine, "craft.nexus_event", Some(REPORTED_WORKSPACE))
        .await
        .map_err(|err| Error::Message(err.to_string()))?;

    let unread_notifications_count = engine
        .search(
            "craft.notification",
            &OrmSearchOptions {
                workspace_id: Some(REPORTED_WORKSPACE.to_string()),
                filters: vec![("is_read".to_string(), json!(false))],
                ..OrmSearchOptions::default()
            },
        )
        .await
        .map_err(|err| Error::Message(err.to_string()))?
        .len();

    format::json(json!({
        "product": "CRAFT",
        "tagline": "One Workspace. Every Tool. All Built Around You.",
        "vision": "All-in-One Modular Business & Company Operating System",
        "version": version,
        "architecture": "Add-On Kernel · Odoo-Style Auto-Sync ORM · Rust Loco.rs Parity · 99-World Spatial OS",
        "continentsCount": continents_count,
        "worldsCount": worlds_count,
        "nexusCapabilitiesCount": nexus_capabilities_count,
        "destinationsCount": worlds_count,
        "addonsCount": addons_count,
        "modelsCount": models_count,
        "appsCount": apps_count,
        "packagesCount": packages_count,
        "cratesCount": crates_count,
        "desktopReady": "Tauri-compatible static frontend + portable SQLite + WASM plugin host",
        "databaseEngine": "SQLite (Odoo-Style Declarative Auto-Sync)",
        "openApiVersion": "3.1.0",
        "workspacesCount": workspaces_count,
        "workItemsCount": work_items_count,
        "unreadNotificationsCount": unread_notifications_count,
        "nexusEventsCount": nexus_events_count,
    }))
}

/// The workspace the counts are of.
///
/// The data plane counts the work items, the Nexus events and the unread
/// notifications of the studio, and the core server counts the same ones of
/// the same workspace — so both planes answer the same number.
const REPORTED_WORKSPACE: &str = "ws-studio-zero";

/// How many records a model holds.
///
/// A model that belongs to a workspace is counted for that workspace and
/// for no other. The count used to be taken by searching without a
/// workspace, which the ORM refuses for a scoped model, so the error was
/// swallowed and the number that came back was always nothing.
///
/// The error is reported instead of being turned into a number, so a count
/// that could not be taken is visible rather than silently zero.
async fn count_records(
    engine: &OrmEngine,
    model: &str,
    workspace_id: Option<&str>,
) -> Result<usize, OrmError> {
    engine.count(model, workspace_id).await
}

pub fn routes() -> Routes {
    Routes::new().add("/meta", get(meta))
}
