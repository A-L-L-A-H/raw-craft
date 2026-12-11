use axum::{extract::State, routing::get, Json};
use loco_rs::{app::AppContext, controller::Routes};
use sea_orm::{ConnectionTrait, Statement};
use serde::Serialize;

#[derive(Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub service: &'static str,
    pub database: DatabaseHealth,
    pub timestamp: String,
}

#[derive(Serialize)]
pub struct DatabaseHealth {
    pub engine: &'static str,
    pub connected: bool,
}

pub async fn health(State(ctx): State<AppContext>) -> Json<HealthResponse> {
    let connected = ctx
        .db
        .execute(Statement::from_string(
            ctx.db.get_database_backend(),
            "SELECT 1".to_string(),
        ))
        .await
        .is_ok();

    Json(HealthResponse {
        status: if connected { "ok" } else { "degraded" },
        service: "craft-api-rust",
        database: DatabaseHealth {
            engine: "sqlite",
            connected,
        },
        timestamp: chrono::Utc::now().to_rfc3339(),
    })
}

pub fn routes() -> Routes {
    Routes::new().add("/health", get(health))
}
