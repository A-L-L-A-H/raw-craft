use crate::controllers::gate::refuse_unauthenticated;
use crate::db::orm::{OrmEngine, OrmError, OrmSearchOptions};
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
) -> Result<Response> {
    let engine = OrmEngine::new(ctx.db.clone());
    let options = OrmSearchOptions {
        workspace_id: query_string(&query, "workspaceId"),
        filters: query_filters(&query),
        search: query_string(&query, "search"),
        limit: query_string(&query, "limit").and_then(|v| v.parse().ok()),
    };

    match engine.search(&model, &options).await {
        Ok(records) => Ok(format::json(json!({ "model": model, "records": records }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": orm_error_code(&err),
        }))?),
    }
}

/// The models the workspace keeps.
pub async fn orm_models(_ctx: State<AppContext>) -> Result<Response> {
    match OrmEngine::models() {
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
    let workspace_id = query_string(&query, "workspaceId");

    match engine
        .create(&model, &values, workspace_id.as_deref())
        .await
    {
        Ok(record) => Ok(format::json(json!({ "model": model, "record": record }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": orm_error_code(&err),
        }))?),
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
    let workspace_id = query_string(&query, "workspaceId");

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
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": orm_error_code(&err),
        }))?),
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

    match engine.unlink(&model, &id, workspace_id.as_deref()).await {
        Ok(true) => Ok(format::json(
            json!({ "model": model, "id": id, "ok": true }),
        )?),
        Ok(false) => Ok(format::json(json!({
            "error": format!("Record '{id}' was not found."),
            "code": "ORM_RECORD_NOT_FOUND",
        }))?),
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": orm_error_code(&err),
        }))?),
    }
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

pub fn routes() -> Routes {
    Routes::new()
        .add("/orm/models", get(orm_models))
        .add("/orm/{model}", get(orm_search).post(orm_create))
        .add("/orm/{model}/{id}", patch(orm_write).delete(orm_unlink))
        .add("/orm/{model}/{id}/action/{action}", post(orm_action))
}
