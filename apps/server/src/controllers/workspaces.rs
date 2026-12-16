use crate::controllers::gate::{refuse_unauthenticated, refuse_write};
use crate::db::orm::{OrmEngine, OrmRecord, OrmSearchOptions};
use axum::extract::Query;
use axum::http::HeaderMap;
use loco_rs::prelude::*;
use serde_json::{json, Value};
use std::collections::HashMap;

/// The parameters of a request.
type RequestQuery = Query<HashMap<String, String>>;

/// Reads one parameter of a request.
fn query_string(query: &HashMap<String, String>, name: &str) -> Option<String> {
    query.get(name).cloned().filter(|v| !v.trim().is_empty())
}

/// The workspace a request is about.
///
/// The body of a request names the workspace as well as the query does —
/// and the body is the one that carries the work. So the body is read
/// first, and the query is the one that is read when the body names
/// none.
///
/// It used to be the query alone — so the workspace of a body was
/// thrown away, and the record was written in the workspace of the
/// machine. So a caller that named a workspace in the body had its
/// record written in another workspace, and it read that other
/// workspace when it came back for it.
fn workspace_of(query: &HashMap<String, String>, body: Option<&Value>) -> String {
    if let Some(body) = body {
        if let Some(named) = body.get("workspaceId").and_then(Value::as_str) {
            if !named.trim().is_empty() {
                return named.trim().to_string();
            }
        }
    }
    query_string(query, "workspaceId").unwrap_or_else(|| "ws-studio-zero".to_string())
}

/// Whether a workspace is one of this workspace.
///
/// The name of a workspace is only a name — a caller may write any name
/// at all. So the name is checked against the workspaces that exist, and
/// a name that is of no workspace is refused. Without that check a
/// caller could put a record into a workspace of its own making — a
/// workspace where nothing else reaches, so the record was written and
/// nobody ever saw it.
async fn workspace_exists(ctx: &AppContext, workspace_id: &str) -> bool {
    let engine = OrmEngine::new(ctx.db.clone());
    // The record is read by its own key — the way every other record is.
    //
    // It was searched for by a filter of "id" — but "id" is not a field
    // the model declares, so the search was refused and every workspace
    // was of no workspace. So the guard refused the workspaces that are
    // there as well.
    match engine.read("craft.workspace", workspace_id, None).await {
        Ok(Some(_)) => true,
        Ok(None) | Err(_) => false,
    }
}

/// The refusal of a workspace that is of no workspace.
fn refuse_unknown_workspace(workspace_id: &str) -> Response {
    format::json(json!({
        "error": format!("The workspace \"{workspace_id}\" is not one of this workspace."),
        "code": "WORKSPACE_FORBIDDEN",
    }))
    .unwrap_or_else(|_| {
        (
            axum::http::StatusCode::INTERNAL_SERVER_ERROR,
            axum::Json(json!({ "error": "The refusal could not be written." })),
        )
            .into_response()
    })
}

/// The workspaces of the workspace.
pub async fn workspaces_list(State(ctx): State<AppContext>) -> Result<Response> {
    let engine = OrmEngine::new(ctx.db.clone());
    match engine
        .search("craft.workspace", &OrmSearchOptions::default())
        .await
    {
        Ok(records) => Ok(format::json(json!({ "workspaces": records }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "WORKSPACE_LIST_FAILED",
        }))?),
    }
}

/// The settings of a workspace.
pub async fn settings_get(
    Path(id): Path<String>,
    State(ctx): State<AppContext>,
) -> Result<Response> {
    // The settings are of a workspace that is there.
    //
    // They were not — so reading the settings of a workspace that is of
    // no workspace made them. So a caller could bring a workspace of its
    // own making into being by asking for its settings, and every
    // record of it would be a record of a workspace that nothing else
    // reaches.
    if !workspace_exists(&ctx, &id).await {
        return Ok(refuse_unknown_workspace(&id));
    }
    let engine = OrmEngine::new(ctx.db.clone());
    let options = OrmSearchOptions {
        workspace_id: Some(id.clone()),
        ..OrmSearchOptions::default()
    };

    let found = match engine.search("craft.workspace_setting", &options).await {
        Ok(records) => records.into_iter().next(),
        Err(err) => {
            return Ok(format::json(json!({
                "error": err.to_string(),
                "code": "SETTINGS_READ_FAILED",
            }))?)
        }
    };

    let settings = if let Some(settings) = found {
        settings
    } else {
        // A workspace that has never been saved gets the settings the model
        // declares, and the record is written, so the settings that are
        // read back are the ones that are held.
        {
            let created = engine
                .create(
                    "craft.workspace_setting",
                    &json!({
                        "id": id,
                        "workspace_id": id,
                    }),
                    Some(&id),
                )
                .await;
            match created {
                Ok(settings) => settings,
                Err(err) => {
                    return Ok(format::json(json!({
                        "error": err.to_string(),
                        "code": "SETTINGS_READ_FAILED",
                    }))?)
                }
            }
        }
    };

    Ok(format::json(json!({ "settings": settings }))?)
}

/// Writes the settings of a workspace.
pub async fn settings_patch(
    Path(id): Path<String>,
    State(ctx): State<AppContext>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    // The settings are of a workspace that is there.
    //
    // They were not — so a caller could change the settings of a
    // workspace of its own making.
    if !workspace_exists(&ctx, &id).await {
        return Ok(refuse_unknown_workspace(&id));
    }
    let engine = OrmEngine::new(ctx.db.clone());

    // The settings are written as the model declares them: the lists of
    // worlds are held as the text the column holds.
    let mut values = serde_json::Map::new();
    let mut copy = |name: &str, key: &str| {
        if let Some(value) = body.get(key) {
            if !value.is_null() {
                values.insert(name.to_string(), value.clone());
            }
        }
    };
    copy("industry_pack_slug", "industryPackSlug");
    copy("progressive_mode", "progressiveMode");
    copy("focus_mode", "focusMode");
    copy("locale", "locale");

    for (column, key) in [
        ("enabled_worlds_json", "enabledWorlds"),
        ("enabled_sub_worlds_json", "enabledSubWorlds"),
    ] {
        if let Some(list) = body.get(key).and_then(Value::as_array) {
            values.insert(
                column.to_string(),
                json!(serde_json::to_string(list).unwrap_or_default()),
            );
        }
    }

    let options = OrmSearchOptions {
        workspace_id: Some(id.clone()),
        ..OrmSearchOptions::default()
    };

    let result = match engine.search("craft.workspace_setting", &options).await {
        Ok(records) => records.into_iter().next(),
        Err(err) => {
            return Ok(format::json(json!({
                "error": err.to_string(),
                "code": "SETTINGS_READ_FAILED",
            }))?)
        }
    };

    let saved = if let Some(existing) = result {
        let record_id = existing
            .get("id")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        engine
            .write(
                "craft.workspace_setting",
                &record_id,
                &json!(values),
                Some(&id),
            )
            .await
    } else {
        let mut payload = values;
        payload.insert("workspace_id".to_string(), json!(id.clone()));
        engine
            .create("craft.workspace_setting", &json!(payload), Some(&id))
            .await
            .map(Some)
    };

    match saved {
        Ok(Some(settings)) => Ok(format::json(json!({ "settings": settings }))?),
        Ok(None) => Ok(format::json(json!({
            "error": "The settings could not be written.",
            "code": "SETTINGS_WRITE_FAILED",
        }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "SETTINGS_WRITE_FAILED",
        }))?),
    }
}

/// The events the Nexus carried.
pub async fn nexus_list(
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
) -> Result<Response> {
    let workspace_id = workspace_of(&query, None);
    if !workspace_exists(&ctx, &workspace_id).await {
        return Ok(refuse_unknown_workspace(&workspace_id));
    }
    let engine = OrmEngine::new(ctx.db.clone());
    let options = OrmSearchOptions {
        workspace_id: Some(workspace_id),
        limit: query_string(&query, "limit").and_then(|v| v.parse().ok()),
        ..OrmSearchOptions::default()
    };

    match engine.search("craft.nexus_event", &options).await {
        Ok(records) => Ok(format::json(json!({ "events": records }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "NEXUS_LIST_FAILED",
        }))?),
    }
}

/// Carries an event on the Nexus.
pub async fn nexus_emit(
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
    Json(payload): Json<Value>,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    let engine = OrmEngine::new(ctx.db.clone());
    let workspace_id = workspace_of(&query, Some(&payload));
    if !workspace_exists(&ctx, &workspace_id).await {
        return Ok(refuse_unknown_workspace(&workspace_id));
    }

    let mut values = serde_json::Map::new();
    for (column, key) in [
        ("from_world_slug", "fromWorldSlug"),
        ("to_world_slug", "toWorldSlug"),
        ("workflow_code", "workflowCode"),
        ("event_type", "eventType"),
        ("summary", "summary"),
    ] {
        if let Some(value) = payload.get(key) {
            if !value.is_null() {
                values.insert(column.to_string(), value.clone());
            }
        }
    }
    values.insert("workspace_id".to_string(), json!(workspace_id.clone()));

    match engine
        .create("craft.nexus_event", &json!(values), Some(&workspace_id))
        .await
    {
        Ok(event) => Ok(format::json(json!({ "event": event }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "NEXUS_EMIT_FAILED",
        }))?),
    }
}

/// The work items of a workspace.
pub async fn work_items_list(
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
) -> Result<Response> {
    let engine = OrmEngine::new(ctx.db.clone());
    let workspace_id = workspace_of(&query, None);
    if !workspace_exists(&ctx, &workspace_id).await {
        return Ok(refuse_unknown_workspace(&workspace_id));
    }

    let mut filters: Vec<(String, Value)> = Vec::new();
    if let Some(destination) = query_string(&query, "destinationSlug") {
        filters.push(("destination_slug".to_string(), json!(destination)));
    }

    let options = OrmSearchOptions {
        workspace_id: Some(workspace_id),
        filters,
        limit: query_string(&query, "limit").and_then(|v| v.parse().ok()),
        ..OrmSearchOptions::default()
    };

    match engine.search("craft.work_item", &options).await {
        Ok(records) => Ok(format::json(json!({ "items": records }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "WORK_ITEM_LIST_FAILED",
        }))?),
    }
}

/// Creates a work item.
pub async fn work_items_create(
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Result<Response> {
    // The world the item goes to decides whether the caller may put it
    // there, the way the data plane decides.
    let target_world = body
        .get("destinationSlug")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    if let Some(refused) = refuse_write(&ctx.db, &headers, &target_world).await {
        return Ok(refused);
    }
    let engine = OrmEngine::new(ctx.db.clone());
    let workspace_id = workspace_of(&query, Some(&body));
    if !workspace_exists(&ctx, &workspace_id).await {
        return Ok(refuse_unknown_workspace(&workspace_id));
    }

    let mut values = serde_json::Map::new();
    for (column, key) in [
        ("destination_slug", "destinationSlug"),
        ("title", "title"),
        ("kind", "kind"),
        ("status", "status"),
        ("priority", "priority"),
        ("assignee", "assignee"),
    ] {
        if let Some(value) = body.get(key) {
            if !value.is_null() {
                values.insert(column.to_string(), value.clone());
            }
        }
    }
    values.insert("workspace_id".to_string(), json!(workspace_id.clone()));

    match engine
        .create("craft.work_item", &json!(values), Some(&workspace_id))
        .await
    {
        Ok(item) => Ok(format::json(json!({ "item": item }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "WORK_ITEM_CREATE_FAILED",
        }))?),
    }
}

/// Writes the fields of a work item.
pub async fn work_items_patch(
    Path(id): Path<String>,
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    let engine = OrmEngine::new(ctx.db.clone());
    let workspace_id = workspace_of(&query, Some(&body));
    if !workspace_exists(&ctx, &workspace_id).await {
        return Ok(refuse_unknown_workspace(&workspace_id));
    }

    let mut values = serde_json::Map::new();
    for (column, key) in [
        ("destination_slug", "destinationSlug"),
        ("title", "title"),
        ("status", "status"),
        ("priority", "priority"),
        ("kind", "kind"),
        ("assignee", "assignee"),
    ] {
        if let Some(value) = body.get(key) {
            if !value.is_null() {
                values.insert(column.to_string(), value.clone());
            }
        }
    }

    match engine
        .write("craft.work_item", &id, &json!(values), Some(&workspace_id))
        .await
    {
        Ok(Some(item)) => Ok(format::json(json!({ "item": item }))?),
        Ok(None) => Ok(format::json(json!({
            "error": format!("Work item '{id}' was not found."),
            "code": "WORK_ITEM_NOT_FOUND",
        }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "WORK_ITEM_WRITE_FAILED",
        }))?),
    }
}

/// Removes a work item.
pub async fn work_items_delete(
    Path(id): Path<String>,
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    let engine = OrmEngine::new(ctx.db.clone());
    let workspace_id = workspace_of(&query, None);
    if !workspace_exists(&ctx, &workspace_id).await {
        return Ok(refuse_unknown_workspace(&workspace_id));
    }

    match engine
        .unlink("craft.work_item", &id, Some(&workspace_id))
        .await
    {
        Ok(true) => Ok(format::json(json!({ "id": id, "ok": true }))?),
        Ok(false) => Ok(format::json(json!({
            "error": format!("Work item '{id}' was not found."),
            "code": "WORK_ITEM_NOT_FOUND",
        }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "WORK_ITEM_DELETE_FAILED",
        }))?),
    }
}

/// Hands a work item over to the world that takes it.
pub async fn work_items_handoff(
    Path(id): Path<String>,
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
    Json(payload): Json<Value>,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    let workspace_id = workspace_of(&query, Some(&payload));
    if !workspace_exists(&ctx, &workspace_id).await {
        return Ok(refuse_unknown_workspace(&workspace_id));
    }

    let target = payload
        .get("toWorldSlug")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();

    let summary = payload
        .get("summary")
        .and_then(Value::as_str)
        .unwrap_or("A work item was handed over")
        .to_string();
    let workflow_code = payload
        .get("workflowCode")
        .and_then(Value::as_str)
        .unwrap_or("A")
        .to_string();

    // The hand-off is three writes: the item moves, the event records it
    // and the notification tells the world that takes it.
    //
    // They happen together or not at all. They used to happen one after
    // another with no transaction between them — so when the event could
    // not be written, the item had already moved, no record of it
    // existed, and the world it went to was never told. The caller was
    // told the hand-off failed while the item was in the other world.
    let outcome = ctx
        .db
        .transaction::<_, (OrmRecord, OrmRecord, OrmRecord), Error>(|txn| {
            let engine = OrmEngine::over(txn);
            let id = id.clone();
            let target = target.clone();
            let workspace_id = workspace_id.clone();
            let summary = summary.clone();
            let workflow_code = workflow_code.clone();

            Box::pin(async move {
                // The item moves to the world that takes it.
                let item = match engine
                    .write(
                        "craft.work_item",
                        &id,
                        &json!({ "destination_slug": target.clone() }),
                        Some(&workspace_id),
                    )
                    .await
                {
                    Ok(Some(item)) => item,
                    Ok(None) => {
                        return Err(Error::Message(format!("Work item '{id}' was not found.")))
                    }
                    Err(err) => {
                        return Err(Error::Message(format!(
                            "The hand-off did not happen: {err}"
                        )))
                    }
                };

                let from_world = item
                    .get("destination_slug")
                    .and_then(Value::as_str)
                    .unwrap_or("headquarters")
                    .to_string();

                // The event and the notification are what the hand-off is
                // recorded as.
                let nexus_event = engine
                    .create(
                        "craft.nexus_event",
                        &json!({
                            "workspace_id": workspace_id,
                            "from_world_slug": from_world,
                            "to_world_slug": target,
                            "workflow_code": workflow_code,
                            "event_type": "work_item.handoff",
                            "summary": summary,
                        }),
                        Some(&workspace_id),
                    )
                    .await
                    .map_err(|err| {
                        Error::Message(format!("The hand-off was not recorded: {err}"))
                    })?;

                let notification = engine
                    .create(
                        "craft.notification",
                        &json!({
                            "workspace_id": workspace_id,
                            "destination_slug": target,
                            "title": "Work item handed over",
                            "body": summary,
                            "is_read": false,
                        }),
                        Some(&workspace_id),
                    )
                    .await
                    .map_err(|err| {
                        Error::Message(format!("The hand-off was not announced: {err}"))
                    })?;

                Ok((item, nexus_event, notification))
            })
        })
        .await;

    match outcome {
        Ok((item, nexus_event, notification)) => Ok(format::json(json!({
            "item": item,
            "handoff": payload,
            "nexusEventId": nexus_event.get("id").cloned().unwrap_or_default(),
            "notificationId": notification.get("id").cloned().unwrap_or_default(),
        }))?),
        Err(err) => {
            let message = err.to_string();
            let code = if message.contains("was not found") {
                "WORK_ITEM_NOT_FOUND"
            } else {
                "WORK_ITEM_HANDOFF_FAILED"
            };
            Ok(format::json(json!({
                "error": message,
                "code": code,
            }))?)
        }
    }
}

/// The notifications of a workspace.
pub async fn notifications_list(
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
) -> Result<Response> {
    let workspace_id = workspace_of(&query, None);
    if !workspace_exists(&ctx, &workspace_id).await {
        return Ok(refuse_unknown_workspace(&workspace_id));
    }
    let engine = OrmEngine::new(ctx.db.clone());
    let options = OrmSearchOptions {
        workspace_id: Some(workspace_id),
        limit: query_string(&query, "limit").and_then(|v| v.parse().ok()),
        ..OrmSearchOptions::default()
    };

    match engine.search("craft.notification", &options).await {
        Ok(records) => Ok(format::json(json!({ "notifications": records }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "NOTIFICATION_LIST_FAILED",
        }))?),
    }
}

/// Marks a notification as read.
pub async fn notifications_read(
    Path(id): Path<String>,
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    let engine = OrmEngine::new(ctx.db.clone());
    let workspace_id = workspace_of(&query, None);
    if !workspace_exists(&ctx, &workspace_id).await {
        return Ok(refuse_unknown_workspace(&workspace_id));
    }

    match engine
        .write(
            "craft.notification",
            &id,
            &json!({ "is_read": true }),
            Some(&workspace_id),
        )
        .await
    {
        Ok(Some(notification)) => Ok(format::json(json!({ "notification": notification }))?),
        Ok(None) => Ok(format::json(json!({
            "error": format!("Notification '{id}' was not found."),
            "code": "NOTIFICATION_NOT_FOUND",
        }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "NOTIFICATION_READ_FAILED",
        }))?),
    }
}

/// Marks every notification of a workspace as read.
pub async fn notifications_read_all(
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    let engine = OrmEngine::new(ctx.db.clone());
    let workspace_id = workspace_of(&query, None);
    if !workspace_exists(&ctx, &workspace_id).await {
        return Ok(refuse_unknown_workspace(&workspace_id));
    }

    let options = OrmSearchOptions {
        workspace_id: Some(workspace_id.clone()),
        ..OrmSearchOptions::default()
    };

    let records = match engine.search("craft.notification", &options).await {
        Ok(records) => records,
        Err(err) => {
            return Ok(format::json(json!({
                "error": err.to_string(),
                "code": "NOTIFICATION_READ_FAILED",
            }))?)
        }
    };

    let mut updated = 0;
    for record in records {
        let id = record
            .get("id")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        if id.is_empty() {
            continue;
        }
        if engine
            .write(
                "craft.notification",
                &id,
                &json!({ "is_read": true }),
                Some(&workspace_id),
            )
            .await
            .ok()
            .flatten()
            .is_some()
        {
            updated += 1;
        }
    }

    Ok(format::json(json!({ "updated": updated }))?)
}

pub fn routes() -> Routes {
    Routes::new()
        .add("/workspaces", get(workspaces_list))
        .add(
            "/workspaces/{id}/settings",
            get(settings_get).patch(settings_patch),
        )
        .add("/nexus/events", get(nexus_list).post(nexus_emit))
        .add("/work-items", get(work_items_list).post(work_items_create))
        .add(
            "/work-items/{id}",
            patch(work_items_patch).delete(work_items_delete),
        )
        .add("/work-items/{id}/handoff", post(work_items_handoff))
        .add("/notifications", get(notifications_list))
        .add("/notifications/{id}/read", patch(notifications_read))
        .add("/notifications/read-all", post(notifications_read_all))
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;
    use crate::db::schema_sync::sync_declarative_models;
    use sea_orm::Database;

    /// A workspace that has never been saved gets the settings the model
    /// declares.
    ///
    /// The settings used to be invented by the core server: a pack slug the
    /// contract never declares and no world at all, while the data plane
    /// gave the two starter worlds. The record is written now, with the
    /// defaults the model declares.
    #[tokio::test]
    async fn a_workspace_that_has_no_settings_gets_the_declared_defaults() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        let created = engine
            .create(
                "craft.workspace_setting",
                &json!({
                    "id": "ws-probe",
                    "workspace_id": "ws-probe",
                }),
                Some("ws-probe"),
            )
            .await
            .expect("the settings are created");

        assert_eq!(
            created.get("industry_pack_slug").and_then(Value::as_str),
            Some("minimal-starter"),
            "the pack is the one the model declares"
        );
        assert_eq!(
            created.get("enabled_worlds_json").and_then(Value::as_str),
            Some("[\"mission-yard\",\"bazaar\"]"),
            "the worlds are the two the model declares"
        );
        assert_eq!(
            created.get("progressive_mode").and_then(Value::as_str),
            Some("focused"),
            "the mode is the one the model declares"
        );
        assert_eq!(
            created.get("locale").and_then(Value::as_str),
            Some("en"),
            "the language is the one the model declares"
        );
    }

    /// The settings that are read back are the ones that are held.
    #[tokio::test]
    async fn the_settings_that_are_read_are_the_ones_that_are_held() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        engine
            .create(
                "craft.workspace_setting",
                &json!({
                    "id": "ws-probe",
                    "workspace_id": "ws-probe",
                    "locale": "id",
                }),
                Some("ws-probe"),
            )
            .await
            .expect("the settings are created");

        let options = OrmSearchOptions {
            workspace_id: Some("ws-probe".to_string()),
            ..OrmSearchOptions::default()
        };
        let found = engine
            .search("craft.workspace_setting", &options)
            .await
            .expect("the settings are readable");
        assert_eq!(found.len(), 1, "the settings are there");
        assert_eq!(
            found[0].get("locale").and_then(Value::as_str),
            Some("id"),
            "the language that was written is the language that is read"
        );
    }
}
