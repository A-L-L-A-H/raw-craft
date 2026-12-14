use crate::db::orm::{OrmEngine, OrmSearchOptions};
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

    let workspaces_count = count_records(&engine, "craft.workspace").await;
    let work_items_count = count_records(&engine, "craft.work_item").await;
    let nexus_events_count = count_records(&engine, "craft.nexus_event").await;

    let unread_notifications_count = engine
        .search(
            "craft.notification",
            &OrmSearchOptions {
                filters: vec![("is_read".to_string(), json!(false))],
                ..OrmSearchOptions::default()
            },
        )
        .await
        .map_or(0, |records| records.len());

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

/// How many records a model holds.
async fn count_records(engine: &OrmEngine, model: &str) -> usize {
    engine
        .search(model, &OrmSearchOptions::default())
        .await
        .map(|records| records.len())
        .unwrap_or(0)
}

pub fn routes() -> Routes {
    Routes::new().add("/meta", get(meta))
}
