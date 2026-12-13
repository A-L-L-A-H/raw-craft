use crate::db::orm::{OrmEngine, OrmSearchOptions};
use craft_contracts::{load_addons_contract, load_models_contract};
use loco_rs::prelude::*;
use serde_json::json;

/// What the workspace holds, counted rather than written down.
///
/// The counts used to be two constants, so the server reported the same
/// numbers whatever it had actually been given. They are counted now: the
/// models and the add-ons from the contract, and the records from the
/// database.
pub async fn meta(State(ctx): State<AppContext>) -> Result<Response> {
    let engine = OrmEngine::new(ctx.db.clone());

    let models_count = load_models_contract().map_or(0, |c| c.models.len());
    let addons_count = load_addons_contract().map_or(0, |c| c.addons.len());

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
        "version": "0.2.5",
        "architecture": "Add-On Kernel · Odoo-Style Auto-Sync ORM · Rust Loco.rs Parity · 27-World Spatial OS",
        "continentsCount": 3,
        "worldsCount": 27,
        "nexusCapabilitiesCount": 10,
        "destinationsCount": 27,
        "addonsCount": addons_count,
        "modelsCount": models_count,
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
