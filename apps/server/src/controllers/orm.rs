use loco_rs::prelude::*;
use serde_json::{json, Value};

pub async fn orm_models(_ctx: State<AppContext>) -> Result<Response> {
    format::json(json!({ "models": [] }))
}

pub async fn orm_search(Path(model): Path<String>, _ctx: State<AppContext>) -> Result<Response> {
    format::json(json!({ "model": model, "records": [] }))
}

pub async fn orm_create(
    Path(model): Path<String>,
    _ctx: State<AppContext>,
    Json(values): Json<Value>,
) -> Result<Response> {
    format::json(json!({ "model": model, "record": values }))
}

pub async fn orm_write(
    Path((model, id)): Path<(String, String)>,
    _ctx: State<AppContext>,
    Json(values): Json<Value>,
) -> Result<Response> {
    format::json(json!({ "model": model, "id": id, "record": values }))
}

pub async fn orm_unlink(
    Path((model, id)): Path<(String, String)>,
    _ctx: State<AppContext>,
) -> Result<Response> {
    format::json(json!({ "model": model, "id": id, "ok": true }))
}

pub async fn orm_action(
    Path((model, id, action)): Path<(String, String, String)>,
    _ctx: State<AppContext>,
    Json(params): Json<Value>,
) -> Result<Response> {
    format::json(json!({ "model": model, "id": id, "action": action, "params": params }))
}

pub fn routes() -> Routes {
    Routes::new()
        .add("/orm/models", get(orm_models))
        .add("/orm/:model", get(orm_search).post(orm_create))
        .add("/orm/:model/:id", patch(orm_write).delete(orm_unlink))
        .add("/orm/:model/:id/action/:action", post(orm_action))
}
