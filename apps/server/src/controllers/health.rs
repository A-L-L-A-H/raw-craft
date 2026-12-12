use crate::domain::orm_sync;
use loco_rs::prelude::*;
use serde_json::json;

pub async fn health(_ctx: State<AppContext>) -> Result<Response> {
    format::json(json!({
        "status": "ok",
        "service": "craft-universe-kernel",
        "database": {
            "engine": "sqlite",
            "connected": true,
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
