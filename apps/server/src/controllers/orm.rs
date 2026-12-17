use crate::controllers::gate::{
    refuse_unauthenticated, refuse_unauthenticated_read, refuse_unknown_workspace, resolve_caller,
    workspace_exists,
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
    let world_slug = OrmEngine::<DatabaseConnection>::model(&model)
        .ok()
        .and_then(|model| model.world_slug.clone());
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
        Ok(records) => Ok(format::json(json!({ "model": model, "records": records }))?),
        // A query the ORM refuses is a bad request, and the data plane
        // answers it with a 400. The core server answered with a 200, so a
        // caller could not tell a refused query from an empty answer.
        Err(err) => Ok(orm_error(&err)),
    }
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
    let engine = OrmEngine::new(ctx.db.clone());
    let workspace_id = query_string(&query, "workspaceId");
    // The record is of a workspace that is there.
    if let Some(named) = workspace_id.as_deref() {
        if !workspace_exists(&ctx, named).await {
            return Ok(refuse_unknown_workspace(named));
        }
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
    let engine = OrmEngine::new(ctx.db.clone());
    let workspace_id = query_string(&query, "workspaceId");
    // The record is of a workspace that is there.
    if let Some(named) = workspace_id.as_deref() {
        if !workspace_exists(&ctx, named).await {
            return Ok(refuse_unknown_workspace(named));
        }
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
