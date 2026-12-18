use crate::controllers::gate::{
    is_workspace_registry, refuse_unauthenticated, refuse_unauthenticated_read,
    refuse_unknown_workspace, refuse_workspace_registry_write, refuse_write_to_worlds,
    resolve_caller, workspace_exists,
};
use crate::db::orm::{OrmEngine, OrmError, OrmSearchOptions};
use axum::extract::Query;
use axum::http::HeaderMap;
use axum::response::IntoResponse;
use loco_rs::prelude::*;
use sea_orm::DatabaseConnection;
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
/// and the body is read first, the way the routes of the workspaces read
/// it.
///
/// It used to be the query alone — so the workspace of a body was thrown
/// away, and the record was written in the workspace of the machine. So
/// a caller that named a workspace in the body had its record written in
/// another workspace, and it read that other workspace when it came back
/// for it.
fn workspace_of(query: &HashMap<String, String>, body: Option<&Value>) -> Option<String> {
    if let Some(body) = body {
        if let Some(named) = body.get("workspaceId").and_then(Value::as_str) {
            if !named.trim().is_empty() {
                return Some(named.trim().to_string());
            }
        }
    }
    query_string(query, "workspaceId")
}

/// The worlds a record names.
///
/// A record may point at a world — a work item at the world it is for, a
/// notification at the world it is about, an event at the worlds it
/// joins.
///
/// The gate of the ORM looked at the world of the *model* and never at
/// the world of the *record*, so a caller could read a record of a world
/// it may not read — while the route that is written for the same record
/// refused it. So a record of the treasury was handed to an operator
/// through the core server, because the model of the work item belongs to
/// the mission yard.
///
/// The names are the ones the data plane reads, so both planes hold the
/// same record to the same world.
fn worlds_named_by_record(values: &serde_json::Map<String, Value>) -> Vec<String> {
    const CANDIDATES: [&str; 8] = [
        "destination_slug",
        "destinationSlug",
        "from_world_slug",
        "fromWorldSlug",
        "to_world_slug",
        "toWorldSlug",
        "world_slug",
        "worldSlug",
    ];

    let mut worlds = Vec::new();
    for candidate in CANDIDATES {
        let Some(value) = values.get(candidate).and_then(Value::as_str) else {
            continue;
        };
        let slug = value.trim();
        if slug.is_empty() {
            continue;
        }
        if !worlds.iter().any(|world| world == slug) {
            worlds.push(slug.to_string());
        }
    }
    worlds
}

/// The worlds a body of a request names.
///
/// The body is the payload of a write — so the world it names is the
/// world the record is put in.
fn worlds_named_by_body(values: &Value) -> Vec<String> {
    let Some(object) = values.as_object() else {
        return Vec::new();
    };
    worlds_named_by_record(object)
}

/// The world of the model, as the contract records it.
fn model_world(model: &str) -> Option<String> {
    OrmEngine::<DatabaseConnection>::model(model)
        .ok()
        .and_then(|model| model.world_slug.clone())
        .map(|slug| slug.trim().to_string())
        .filter(|slug| !slug.is_empty())
}

/// Whether the caller may read a world.
///
/// The caller is the one the token names, and the role is the one the
/// account holds. A caller that cannot be named is an operator — the way
/// the data plane reads it — so the worlds that are closed are closed to
/// it as well.
fn may_read_world(caller_role: &str, world_slug: &str) -> bool {
    craft_rbac::evaluate_access(caller_role, world_slug, craft_rbac::AccessMode::Read).allowed
}

/// The filters of a request.
///
/// Every parameter that is not the workspace, the text or the limit is a
/// filter on a field of the model, the way the data plane reads it. The
/// filters used to be left empty, so a request for the records of one world
/// was answered with the records of every world.
///
/// The parameters are read in a fixed order, so the same request produces
/// the same statement every time it is made.
fn query_filters(query: &HashMap<String, String>) -> Vec<(String, Value)> {
    let mut names: Vec<&String> = query.keys().collect();
    names.sort();

    let mut filters = Vec::new();
    for name in names {
        if matches!(name.as_str(), "workspaceId" | "search" | "limit") {
            continue;
        }
        let Some(value) = query_string(query, name) else {
            continue;
        };
        filters.push((name.clone(), Value::from(value)));
    }
    filters
}

/// The records of a model, as the search asks for them.
pub async fn orm_search(
    Path(model): Path<String>,
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
) -> Result<Response> {
    // The records are the state of the workspace.
    if let Some(refused) = refuse_unauthenticated_read(&ctx.db, &headers).await {
        return Ok(refused);
    }
    let engine = OrmEngine::new(ctx.db.clone());

    // The records of a model belong to a world, and the access policy of
    // that world decides who may read them. The data plane applies the
    // policy before it reads anything; the core server did not, so a
    // caller who may not read the treasury could read it through the core
    // server.
    let world_slug = model_world(&model);
    if let Some(world) = world_slug.as_deref() {
        // The workspace of one operator on one machine has no role to
        // check, and the operator may read every world of it. The data
        // plane lets that operator read every world too.
        if !crate::controllers::gate::is_solo_local_now(&ctx.db).await {
            let caller = resolve_caller(&ctx.db, &headers).await;
            let role = caller
                .as_ref()
                .map(|caller| caller.role.as_str())
                .unwrap_or("Operator");
            let decision = craft_rbac::evaluate_access(role, world, craft_rbac::AccessMode::Read);
            if !decision.allowed {
                return Ok(refuse_world_read(role, world, &decision));
            }
        }
    }

    // The records are of a workspace that is there.
    //
    // The route did not ask — so a caller could read the records of a
    // workspace of its own making, and write into it.
    if let Some(workspace_id) = query_string(&query, "workspaceId") {
        if !workspace_exists(&ctx, &workspace_id).await {
            return Ok(refuse_unknown_workspace(&workspace_id));
        }
    }

    let options = OrmSearchOptions {
        workspace_id: query_string(&query, "workspaceId"),
        filters: query_filters(&query),
        search: query_string(&query, "search"),
        limit: query_string(&query, "limit").and_then(|v| v.parse().ok()),
    };

    match engine.search(&model, &options).await {
        Ok(records) => {
            // A record of a world the caller may not read is not read.
            //
            // The gate looked at the world of the model and never at the
            // world of the record — so a record of a world that is closed
            // to the caller was handed over with everything in it. The
            // data plane filters every record by the worlds it names, so
            // the core server does the same.
            let visible = filter_readable_records(&ctx, &headers, records).await;
            Ok(format::json(json!({ "model": model, "records": visible }))?)
        }
        // A query the ORM refuses is a bad request, and the data plane
        // answers it with a 400. The core server answered with a 200, so a
        // caller could not tell a refused query from an empty answer.
        Err(err) => Ok(orm_error(&err)),
    }
}

/// The records the caller may read.
///
/// A record is held back when it names a world the caller may not read.
/// A record that names no world at all is held by the gate of the model —
/// and a model that names no world either is held by nothing, so a record
/// of a model without a world was read by everybody. The gate of the
/// model is asked here as well, so a model that names no world is checked
/// for the worlds its records name, and never for nothing at all.
async fn filter_readable_records(
    ctx: &AppContext,
    headers: &HeaderMap,
    records: Vec<crate::db::orm::OrmRecord>,
) -> Vec<crate::db::orm::OrmRecord> {
    // The workspace of one operator on one machine has no role to check,
    // and the operator may read every world of it.
    if crate::controllers::gate::is_solo_local_now(&ctx.db).await {
        return records;
    }

    let caller = resolve_caller(&ctx.db, headers).await;
    let role = caller
        .as_ref()
        .map(|caller| caller.role.as_str())
        .unwrap_or("Operator");

    records
        .into_iter()
        .filter(|record| {
            worlds_named_by_record(record)
                .iter()
                .all(|world| may_read_world(role, world))
        })
        .collect()
}

/// The models the workspace keeps.
pub async fn orm_models(_ctx: State<AppContext>) -> Result<Response> {
    match OrmEngine::<DatabaseConnection>::models() {
        Ok(models) => {
            let summaries: Vec<Value> = models
                .iter()
                .map(|m| {
                    json!({
                        "name": m.name,
                        "tableName": m.table_name,
                        "label": m.label,
                        "pluralLabel": m.plural_label,
                        "workspaceScoped": m.workspace_scoped,
                        "recName": m.rec_name,
                        "fieldCount": m.fields.len(),
                        "actions": m.actions.len(),
                    })
                })
                .collect();
            Ok(format::json(json!({ "models": summaries }))?)
        }
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": orm_error_code(&err),
        }))?),
    }
}

/// Creates a record.
pub async fn orm_create(
    Path(model): Path<String>,
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
    Json(values): Json<Value>,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    // The registry of the workspaces is not written through the ORM — it
    // is the list of the workspaces itself, and a write of it would cross
    // the tenants.
    if is_workspace_registry(&model) {
        return Ok(refuse_workspace_registry_write(&model));
    }
    let engine = OrmEngine::new(ctx.db.clone());
    // The body names the workspace as well as the query does — and the
    // body is read first.
    let workspace_id = workspace_of(&query, Some(&values));
    // The record is of a workspace that is there.
    if let Some(named) = workspace_id.as_deref() {
        if !workspace_exists(&ctx, named).await {
            return Ok(refuse_unknown_workspace(named));
        }
    }

    // The world of the model and the worlds the record names are the
    // worlds the write touches.
    //
    // The write path did not ask the policy of any world — so an
    // operator who may not read the treasury could write to it through
    // the core server, and the row landed in the table. The data plane
    // applies the policy of the world of the model and of the worlds the
    // record names, so the core server does the same.
    let mut worlds = worlds_named_by_body(&values);
    if let Some(world) = model_world(&model) {
        worlds.insert(0, world);
    }
    if let Some(refused) = refuse_write_to_worlds(&ctx.db, &headers, &worlds).await {
        return Ok(refused);
    }

    match engine
        .create(&model, &values, workspace_id.as_deref())
        .await
    {
        Ok(record) => Ok(format::json(json!({ "model": model, "record": record }))?),
        Err(err) => Ok(orm_error(&err)),
    }
}

/// Writes the fields of a record.
pub async fn orm_write(
    Path((model, id)): Path<(String, String)>,
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
    Json(values): Json<Value>,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    // The registry of the workspaces is not written through the ORM — it
    // is the list of the workspaces itself, and a write of it would cross
    // the tenants.
    if is_workspace_registry(&model) {
        return Ok(refuse_workspace_registry_write(&model));
    }
    let engine = OrmEngine::new(ctx.db.clone());
    // The body names the workspace as well as the query does — and the
    // body is read first.
    let workspace_id = workspace_of(&query, Some(&values));
    // The record is of a workspace that is there.
    if let Some(named) = workspace_id.as_deref() {
        if !workspace_exists(&ctx, named).await {
            return Ok(refuse_unknown_workspace(named));
        }
    }

    // The world the record is moved to is checked, and so is the world
    // it is in — a record of a world the caller may not touch may not be
    // moved either.
    let mut worlds = worlds_named_by_body(&values);
    if let Some(world) = model_world(&model) {
        worlds.insert(0, world);
    }
    let existing = engine
        .read(&model, &id, workspace_id.as_deref())
        .await
        .ok()
        .flatten();
    if let Some(existing) = existing.as_ref() {
        worlds.extend(worlds_named_by_record(existing));
    }
    if let Some(refused) = refuse_write_to_worlds(&ctx.db, &headers, &worlds).await {
        return Ok(refused);
    }

    match engine
        .write(&model, &id, &values, workspace_id.as_deref())
        .await
    {
        Ok(Some(record)) => Ok(format::json(
            json!({ "model": model, "id": id, "record": record }),
        )?),
        Ok(None) => Ok(format::json(json!({
            "error": format!("Record '{id}' was not found."),
            "code": "ORM_RECORD_NOT_FOUND",
        }))?),
        Err(err) => Ok(orm_error(&err)),
    }
}

/// Removes a record.
pub async fn orm_unlink(
    Path((model, id)): Path<(String, String)>,
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    // The registry of the workspaces is not written through the ORM — it
    // is the list of the workspaces itself, and a write of it would cross
    // the tenants.
    if is_workspace_registry(&model) {
        return Ok(refuse_workspace_registry_write(&model));
    }
    let engine = OrmEngine::new(ctx.db.clone());
    let workspace_id = query_string(&query, "workspaceId");
    // The record is of a workspace that is there.
    if let Some(named) = workspace_id.as_deref() {
        if !workspace_exists(&ctx, named).await {
            return Ok(refuse_unknown_workspace(named));
        }
    }

    // A record of a world the caller may not touch may not be removed
    // either.
    let mut worlds = Vec::new();
    if let Some(world) = model_world(&model) {
        worlds.push(world);
    }
    let existing = engine
        .read(&model, &id, workspace_id.as_deref())
        .await
        .ok()
        .flatten();
    if let Some(existing) = existing.as_ref() {
        worlds.extend(worlds_named_by_record(existing));
    }
    if let Some(refused) = refuse_write_to_worlds(&ctx.db, &headers, &worlds).await {
        return Ok(refused);
    }

    match engine.unlink(&model, &id, workspace_id.as_deref()).await {
        Ok(true) => Ok(format::json(
            json!({ "model": model, "id": id, "ok": true }),
        )?),
        Ok(false) => Ok(format::json(json!({
            "error": format!("Record '{id}' was not found."),
            "code": "ORM_RECORD_NOT_FOUND",
        }))?),
        Err(err) => Ok(orm_error(&err)),
    }
}

/// The answer the ORM gives when it refuses.
///
/// The data plane answers a refused query with a 400, and the core server
/// answered with a 200, so a caller could not tell a refused change from a
/// change that had been made.
fn orm_error(err: &OrmError) -> Response {
    // The answer says what kind of failure it is, and not what the
    // database said.
    //
    // It used to carry the message of the driver — so a caller read the
    // name of the table, the name of the column, and the constraint it
    // broke, and could map the shape of the database of the workspace
    // without ever having been inside it.
    //
    // The detail is in the log of the server, where the person who runs
    // it can read it.
    let message = match err {
        OrmError::Db(_) => "the record could not be written.".to_string(),
        other => other.to_string(),
    };

    (
        axum::http::StatusCode::BAD_REQUEST,
        axum::Json(json!({
            "error": message,
            "code": orm_error_code(err),
        })),
    )
        .into_response()
}

/// The code that goes with an error of the ORM.
fn orm_error_code(err: &OrmError) -> &'static str {
    match err {
        OrmError::UnknownModel(_) => "ORM_UNKNOWN_MODEL",
        OrmError::UnsafeIdentifier(_) => "ORM_UNSAFE_IDENTIFIER",
        OrmError::Invalid(_) => "ORM_INVALID_PAYLOAD",
        OrmError::Contract(_) | OrmError::Json(_) => "ORM_CONTRACT_ERROR",
        OrmError::Db(_) => "ORM_DATABASE_ERROR",
    }
}

/// Runs a declarative action on a record.
///
/// The action is answered by the declarative engine, which the server reads
/// the actions of a model from.
pub async fn orm_action(
    Path((model, id, action)): Path<(String, String, String)>,
    State(ctx): State<AppContext>,
    Query(query): RequestQuery,
    headers: HeaderMap,
    Json(params): Json<Value>,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    // The registry of the workspaces is not written through the ORM — an
    // action on it would change the list of the workspaces itself.
    if is_workspace_registry(&model) {
        return Ok(refuse_workspace_registry_write(&model));
    }
    let engine = OrmEngine::new(ctx.db.clone());
    let workspace_id = query_string(&query, "workspaceId");
    // The record is of a workspace that is there.
    if let Some(named) = workspace_id.as_deref() {
        if !workspace_exists(&ctx, named).await {
            return Ok(refuse_unknown_workspace(named));
        }
    }

    // An action is a change of the record, so the world of the model and
    // the world the record is in are held to the same policy as a write.
    //
    // The action path did not ask it — so an operator who may not touch
    // the treasury could run an action on a record of it through the core
    // server, even though the data plane refuses them.
    let mut worlds = Vec::new();
    if let Some(world) = model_world(&model) {
        worlds.push(world);
    }
    let existing = engine
        .read(&model, &id, workspace_id.as_deref())
        .await
        .ok()
        .flatten();
    if let Some(existing) = existing.as_ref() {
        worlds.extend(worlds_named_by_record(existing));
    }
    if let Some(refused) = refuse_write_to_worlds(&ctx.db, &headers, &worlds).await {
        return Ok(refused);
    }

    match crate::db::actions::run_declarative_action(
        &engine,
        &model,
        &id,
        &action,
        &params,
        workspace_id.as_deref(),
    )
    .await
    {
        Ok(result) => Ok(format::json(result)?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "ORM_ACTION_FAILED",
        }))?),
    }
}

/// The answer a read of a world the caller may not read gets.
///
/// The data plane refuses with a 403 and the code `RBAC_FORBIDDEN`, and the
/// body names the role, the mode, the world and the policy that closed it.
/// The core server serves the same refusal, so a client reads the same
/// answer whichever plane answered.
fn refuse_world_read(
    role: &str,
    world_slug: &str,
    decision: &craft_rbac::AccessDecision,
) -> Response {
    let error = decision.reason.clone().unwrap_or_else(|| {
        format!(
            "Role \"{role}\" is not authorized to view records in \"{world_slug}\" ({} tier).",
            decision.sensitivity.to_uppercase()
        )
    });

    let mut body = json!({
        "error": error,
        "code": "RBAC_FORBIDDEN",
        "role": role,
        "mode": "read",
        "worldSlug": world_slug,
    });

    if let Some(policy) = &decision.policy {
        body["policy"] = serde_json::to_value(policy).unwrap_or(serde_json::Value::Null);
    }

    (axum::http::StatusCode::FORBIDDEN, axum::Json(body)).into_response()
}

pub fn routes() -> Routes {
    Routes::new()
        .add("/orm/models", get(orm_models))
        .add("/orm/{model}", get(orm_search).post(orm_create))
        .add("/orm/{model}/{id}", patch(orm_write).delete(orm_unlink))
        .add("/orm/{model}/{id}/action/{action}", post(orm_action))
}
