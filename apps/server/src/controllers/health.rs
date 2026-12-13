use craft_contracts::{load_addons_contract, load_models_contract};
use loco_rs::prelude::*;
use sea_orm::{ConnectionTrait, Statement};
use serde_json::json;
use std::time::Instant;

pub async fn health(State(ctx): State<AppContext>) -> Result<Response> {
    let started = Instant::now();

    // The connection is asked, not assumed: a query is run against it, so
    // the answer reflects the database instead of the backend that was
    // configured.
    let connected = ctx
        .db
        .query_one(Statement::from_string(
            ctx.db.get_database_backend(),
            "SELECT 1",
        ))
        .await
        .is_ok();

    // The models and the add-ons come from the contract, so the counts are
    // the ones the workspace really has.
    let models_synced = load_models_contract().map_or(0, |c| c.models.len());
    let addons_loaded = load_addons_contract().map_or(0, |c| c.addons.len());

    format::json(json!({
        "status": if connected { "ok" } else { "degraded" },
        "service": "craft-universe-kernel",
        "database": {
            "engine": "sqlite",
            "connected": connected,
            "modelsSynced": models_synced,
            "addonsLoaded": addons_loaded,
            "path": "craft.sqlite"
        },
        "runtime": {
            "activeServer": "rust-loco-rs",
            "rustScaffoldPath": "apps/server",
            "kernelMode": "odoo-style-orm-auto-sync",
            "uptimeSeconds": started.elapsed().as_secs()
        }
    }))
}

pub fn routes() -> Routes {
    Routes::new().add("/health", get(health))
}
