use axum::{routing::get, Json};
use loco_rs::controller::Routes;
use serde::Serialize;

#[derive(Serialize)]
pub struct MetaResponse {
    pub product: &'static str,
    pub tagline: &'static str,
    pub vision: &'static str,
    pub version: &'static str,
    pub architecture: &'static str,
    pub destinations_count: u8,
    pub desktop_ready: &'static str,
}

pub async fn meta() -> Json<MetaResponse> {
    Json(MetaResponse {
        product: "CRAFT",
        tagline: "MAKE WORK MOVE.",
        vision: "One workspace. Humans and agents. One delivery system.",
        version: env!("CARGO_PKG_VERSION"),
        architecture: "Modular Monolith (Loco.rs + SeaORM · SQLite Dev · PostgreSQL Ready)",
        destinations_count: 9,
        desktop_ready: "Tauri 2 Compatible",
    })
}

pub fn routes() -> Routes {
    Routes::new().add("/meta", get(meta))
}
