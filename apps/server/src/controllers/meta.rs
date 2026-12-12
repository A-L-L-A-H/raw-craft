use crate::domain::orm_sync;
use loco_rs::prelude::*;
use serde_json::json;

pub async fn meta(_ctx: State<AppContext>) -> Result<Response> {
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
        "addonsCount": orm_sync::DEFAULT_ADDONS_COUNT,
        "modelsCount": orm_sync::DEFAULT_MODELS_COUNT,
        "databaseEngine": "SQLite WAL (Odoo-Style Declarative Auto-Sync)",
        "openApiVersion": "3.1.0",
        "realtimeTransport": "SSE",
        "swarmMode": "parallel-dag"
    }))
}

pub fn routes() -> Routes {
    Routes::new().add("/meta", get(meta))
}
