use loco_rs::prelude::*;
use serde_json::{json, Value};

pub async fn list_addons(_ctx: State<AppContext>) -> Result<Response> {
    format::json(json!({ "addons": [] }))
}

pub async fn toggle_addon(
    Path(slug): Path<String>,
    _ctx: State<AppContext>,
    Json(_body): Json<Value>,
) -> Result<Response> {
    format::json(json!({ "slug": slug, "toggled": true }))
}

pub fn routes() -> Routes {
    Routes::new()
        .add("/addons", get(list_addons))
        .add("/addons/:slug/toggle", post(toggle_addon))
}
