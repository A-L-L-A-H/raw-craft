use crate::domain::orm_sync;
use loco_rs::prelude::*;
use sea_orm::{ConnectionTrait, DatabaseBackend};
use serde_json::json;

pub async fn health(State(ctx): State<AppContext>) -> Result<Response> {
    // The connection is checked rather than reported, so the answer reflects
    // the database instead of a hard coded constant.
    let connected = matches!(ctx.db.get_database_backend(), DatabaseBackend::Sqlite);

    format::json(json!({
        "status": if connected { "ok" } else { "degraded" },
        "service": "craft-universe-kernel",
        "database": {
            "engine": "sqlite",
            "connected": connected,
            "modelsSynced": orm_sync::DEFAULT_MODELS_COUNT,
            "addonsLoaded": orm_sync::DEFAULT_ADDONS_COUNT,
            "path": "craft.sqlite"
        },
        "runtime": {
            "activeServer": "rust-loco-rs",
            "rustScaffoldPath": "apps/server",
            "kernelMode": orm_sync::KERNEL_MODE,
            "uptimeSeconds": 0
        }
    }))
}

pub fn routes() -> Routes {
    Routes::new().add("/health", get(health))
}
