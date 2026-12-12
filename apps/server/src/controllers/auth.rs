use loco_rs::prelude::*;
use serde_json::{json, Value};

pub async fn demo_users(State(_ctx): State<AppContext>) -> Result<Response> {
    format::json(json!({ "users": [] }))
}

pub async fn demo_login(
    State(_ctx): State<AppContext>,
    Json(body): Json<Value>,
) -> Result<Response> {
    format::json(json!({ "token": "loco-demo-token", "userId": body.get("userId") }))
}

pub async fn register(
    State(_ctx): State<AppContext>,
    Json(body): Json<Value>,
) -> Result<Response> {
    format::json(json!({ "registered": true, "email": body.get("email") }))
}

pub async fn login(
    State(_ctx): State<AppContext>,
    Json(body): Json<Value>,
) -> Result<Response> {
    format::json(json!({ "authenticated": true, "email": body.get("email") }))
}

pub async fn logout(State(_ctx): State<AppContext>) -> Result<Response> {
    format::json(json!({ "ok": true }))
}

pub async fn me(State(_ctx): State<AppContext>) -> Result<Response> {
    format::json(json!({ "user": null, "sessions": [] }))
}

pub async fn update_profile(
    State(_ctx): State<AppContext>,
    Json(body): Json<Value>,
) -> Result<Response> {
    format::json(json!({ "updated": true, "profile": body }))
}

pub fn routes() -> Routes {
    Routes::new()
        .add("/auth/demo-users", get(demo_users))
        .add("/auth/demo-login", post(demo_login))
        .add("/auth/register", post(register))
        .add("/auth/login", post(login))
        .add("/auth/logout", post(logout))
        .add("/auth/me", get(me))
        .add("/auth/profile", patch(update_profile))
}
