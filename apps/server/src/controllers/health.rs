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

    // The models are counted from the database, not from the contract.
    //
    // The contract says how many models the workspace should have; the
    // database says how many it actually has. Reading the contract here
    // made a server with no tables at all report itself fully synced.
    let models_synced = count_synced_models(&ctx.db).await;
    let models_expected = load_models_contract().map_or(0, |c| c.models.len());
    let addons_loaded = load_addons_contract().map_or(0, |c| c.addons.len());

    // The tables the workspace needs have to be there. A server whose
    // schema was never created is not healthy, whatever the connection
    // says.
    let schema_ready = models_synced > 0 && models_synced == models_expected;

    format::json(json!({
        "status": if connected && schema_ready { "ok" } else { "degraded" },
        "service": "craft-universe-kernel",
        "database": {
            "engine": "sqlite",
            "connected": connected,
            "modelsSynced": models_synced,
            "modelsExpected": models_expected,
            "schemaReady": schema_ready,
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

/// How many models the database really holds.
///
/// The count comes from the table the schema sync writes, so a server whose
/// schema was never created says so.
async fn count_synced_models(db: &sea_orm::DatabaseConnection) -> usize {
    db.query_one(Statement::from_string(
        db.get_database_backend(),
        "SELECT COUNT(*) AS synced FROM _craft_orm_models",
    ))
    .await
    .ok()
    .flatten()
    .and_then(|row| {
        row.try_get_by::<Option<i64>, _>("synced")
            .ok()
            .flatten()
            .and_then(|count| usize::try_from(count.max(0)).ok())
    })
    .unwrap_or(0)
}

pub fn routes() -> Routes {
    Routes::new().add("/health", get(health))
}
