use crate::domain::{NexusEventPayload, WorkItemHandoffRequest};
use loco_rs::prelude::*;
use serde_json::{json, Value};

pub async fn workspaces_list(_ctx: State<AppContext>) -> Result<Response> {
    format::json(json!({ "workspaces": [] }))
}

pub async fn settings_get(Path(id): Path<String>, _ctx: State<AppContext>) -> Result<Response> {
    format::json(json!({ "workspaceId": id }))
}

pub async fn settings_patch(
    Path(id): Path<String>,
    _ctx: State<AppContext>,
    Json(body): Json<Value>,
) -> Result<Response> {
    format::json(json!({ "workspaceId": id, "settings": body }))
}

pub async fn nexus_list(_ctx: State<AppContext>) -> Result<Response> {
    format::json(json!({ "events": [] }))
}

pub async fn nexus_emit(
    _ctx: State<AppContext>,
    Json(payload): Json<NexusEventPayload>,
) -> Result<Response> {
    format::json(json!({ "event": payload }))
}

pub async fn work_items_list(_ctx: State<AppContext>) -> Result<Response> {
    format::json(json!({ "items": [] }))
}

pub async fn work_items_create(
    _ctx: State<AppContext>,
    Json(body): Json<Value>,
) -> Result<Response> {
    format::json(json!({ "item": body }))
}

pub async fn work_items_patch(
    Path(id): Path<String>,
    _ctx: State<AppContext>,
    Json(body): Json<Value>,
) -> Result<Response> {
    format::json(json!({ "id": id, "item": body }))
}

pub async fn work_items_delete(
    Path(id): Path<String>,
    _ctx: State<AppContext>,
) -> Result<Response> {
    format::json(json!({ "id": id, "ok": true }))
}

pub async fn work_items_handoff(
    Path(id): Path<String>,
    _ctx: State<AppContext>,
    Json(payload): Json<WorkItemHandoffRequest>,
) -> Result<Response> {
    format::json(json!({ "id": id, "handoff": payload }))
}

pub async fn notifications_list(_ctx: State<AppContext>) -> Result<Response> {
    format::json(json!({ "notifications": [] }))
}

pub async fn notifications_read(
    Path(id): Path<String>,
    _ctx: State<AppContext>,
) -> Result<Response> {
    format::json(json!({ "id": id, "ok": true }))
}

pub async fn notifications_read_all(_ctx: State<AppContext>) -> Result<Response> {
    format::json(json!({ "updated": 0 }))
}

pub fn routes() -> Routes {
    Routes::new()
        .add("/workspaces", get(workspaces_list))
        .add(
            "/workspaces/:id/settings",
            get(settings_get).patch(settings_patch),
        )
        .add("/nexus/events", get(nexus_list).post(nexus_emit))
        .add("/work-items", get(work_items_list).post(work_items_create))
        .add(
            "/work-items/:id",
            patch(work_items_patch).delete(work_items_delete),
        )
        .add("/work-items/:id/handoff", post(work_items_handoff))
        .add("/notifications", get(notifications_list))
        .add("/notifications/:id/read", patch(notifications_read))
        .add("/notifications/read-all", post(notifications_read_all))
}
