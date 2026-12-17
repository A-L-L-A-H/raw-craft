//! The tests of the gate of the core server.
//!
//! Every test here reproduces an attack that the audit ran against a
//! running server, and shows that the server refuses it now.
//!
//! The tests call the handlers of the server directly, over the same
//! database the running server uses — so the answer they read is the
//! answer a caller gets.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;
use loco_rs::app::AppContext;
use loco_rs::config::{Config, Database as LocoDatabase, Logger, Server, Workers};
use loco_rs::controller::{middleware, Json};
use loco_rs::environment::Environment;
use sea_orm::{ConnectionTrait, Database as SeaDatabase, DatabaseConnection, Statement};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Arc;

/// The database the tests work on.
type Db = DatabaseConnection;

/// The world that is closed to an operator.
const RESTRICTED_WORLD: &str = "treasury";

/// The workspace of the studio.
const STUDIO: &str = "ws-studio-zero";

/// The workspace of the foundry.
const FOUNDRY: &str = "ws-foundry-nine";

/// The context the handlers are called with.
///
/// The context is built by hand rather than booted, so the test holds the
/// database it works on and nothing else.
fn context(db: Db) -> AppContext {
    let config = Config {
        logger: Logger {
            enable: false,
            ..Logger::default()
        },
        server: Server {
            binding: "0.0.0.0".to_string(),
            port: 5150,
            host: "http://127.0.0.1".to_string(),
            ident: None,
            middlewares: middleware::Config::default(),
        },
        database: LocoDatabase {
            uri: "sqlite::memory:".to_string(),
            enable_logging: false,
            min_connections: 1,
            max_connections: 1,
            connect_timeout: 5000,
            idle_timeout: 300_000,
            acquire_timeout: Some(5000),
            auto_migrate: true,
            dangerously_truncate: false,
            dangerously_recreate: false,
        },
        queue: None,
        auth: None,
        workers: Workers::default(),
        mailer: None,
        initializers: None,
        settings: None,
        scheduler: None,
    };

    AppContext {
        environment: Environment::Test,
        db,
        queue_provider: None,
        config,
        mailer: None,
        storage: Arc::new(loco_rs::storage::Storage::single(
            loco_rs::storage::drivers::null::new(),
        )),
        cache: Arc::new(loco_rs::cache::Cache::new(
            loco_rs::cache::drivers::null::new(),
        )),
    }
}

/// A database with the schema of the workspace and the records of it.
async fn workspace() -> Db {
    let db = SeaDatabase::connect("sqlite::memory:")
        .await
        .expect("the in-memory database opens");
    crate::db::schema_sync::sync_declarative_models(&db)
        .await
        .expect("the schema is created");
    crate::db::seed::ensure_auth_tables(&db)
        .await
        .expect("the tables of the accounts are made");

    // The two workspaces of the workspace.
    let engine = crate::db::orm::OrmEngine::new(db.clone());
    for (id, slug, name) in [
        (STUDIO, "studio-zero", "Studio Zero"),
        (FOUNDRY, "foundry-nine", "Foundry Nine"),
    ] {
        engine
            .create(
                "craft.workspace",
                &json!({ "id": id, "slug": slug, "name": name, "motto": "Make work move." }),
                None,
            )
            .await
            .expect("the workspace is written");
    }

    db
}

/// Writes an account with a role, and returns the session of it.
async fn write_operator(db: &Db, id: &str, role: &str, is_demo: i32) -> String {
    db.execute(Statement::from_string(
        db.get_database_backend(),
        format!(
            "INSERT INTO \"craft_users\" (\"id\", \"email\", \"name\", \"role\", \"title\", \"department\", \"home_world_slug\", \"avatar_url\", \"bio\", \"password_hash\", \"is_demo\", \"created_at\") VALUES ('{id}', '{id}@craft.os', '{id}', '{role}', 'Operator', 'The Core', 'headquarters', '', '', '', {is_demo}, '2026-01-01T00:00:00Z')"
        ),
    ))
    .await
    .expect("the account is written");

    crate::db::auth::issue_session(db, id, "Test Session")
        .await
        .expect("the session is issued")
}

/// The headers of a request that carries a session.
fn headers_with(token: &str) -> HeaderMap {
    let mut headers = HeaderMap::new();
    headers.insert(
        "authorization",
        format!("Bearer {token}")
            .parse()
            .expect("the header is valid"),
    );
    headers
}

/// The body of an answer, read as JSON.
async fn body_of(response: Response) -> Value {
    let bytes = axum::body::to_bytes(response.into_body(), 1_000_000)
        .await
        .expect("the body is read");
    serde_json::from_slice(&bytes).unwrap_or_else(|_| json!({}))
}

/// The code of an answer.
fn code_of(body: &Value) -> String {
    body.get("code")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string()
}

/// The query of a request.
fn query_of(pairs: &[(&str, &str)]) -> Query<HashMap<String, String>> {
    Query(
        pairs
            .iter()
            .map(|(name, value)| ((*name).to_string(), (*value).to_string()))
            .collect(),
    )
}

/// Creates a record of a model.
async fn orm_create(
    ctx: &AppContext,
    model: &str,
    workspace_id: &str,
    body: Value,
    headers: HeaderMap,
) -> Response {
    crate::controllers::orm::orm_create(
        Path(model.to_string()),
        State(ctx.clone()),
        query_of(&[("workspaceId", workspace_id)]),
        headers,
        Json(body),
    )
    .await
    .expect("the handler answers")
}

/// Writes a record of a model.
async fn orm_write(
    ctx: &AppContext,
    model: &str,
    id: &str,
    workspace_id: &str,
    body: Value,
    headers: HeaderMap,
) -> Response {
    crate::controllers::orm::orm_write(
        Path((model.to_string(), id.to_string())),
        State(ctx.clone()),
        query_of(&[("workspaceId", workspace_id)]),
        headers,
        Json(body),
    )
    .await
    .expect("the handler answers")
}

/// Removes a record of a model.
async fn orm_unlink(
    ctx: &AppContext,
    model: &str,
    id: &str,
    workspace_id: &str,
    headers: HeaderMap,
) -> Response {
    crate::controllers::orm::orm_unlink(
        Path((model.to_string(), id.to_string())),
        State(ctx.clone()),
        query_of(&[("workspaceId", workspace_id)]),
        headers,
    )
    .await
    .expect("the handler answers")
}

/// Runs an action on a record of a model.
async fn orm_action(
    ctx: &AppContext,
    model: &str,
    id: &str,
    action: &str,
    workspace_id: &str,
    headers: HeaderMap,
) -> Response {
    crate::controllers::orm::orm_action(
        Path((model.to_string(), id.to_string(), action.to_string())),
        State(ctx.clone()),
        query_of(&[("workspaceId", workspace_id)]),
        headers,
        Json(json!({})),
    )
    .await
    .expect("the handler answers")
}

/// Reads the records of a model.
async fn orm_search(
    ctx: &AppContext,
    model: &str,
    workspace_id: &str,
    headers: HeaderMap,
) -> Response {
    crate::controllers::orm::orm_search(
        Path(model.to_string()),
        State(ctx.clone()),
        query_of(&[("workspaceId", workspace_id)]),
        headers,
    )
    .await
    .expect("the handler answers")
}

/// The number of records of a model in the database.
async fn count_records(db: &Db, model: &str, workspace_id: &str) -> usize {
    let engine = crate::db::orm::OrmEngine::new(db.clone());
    engine
        .search(
            model,
            &crate::db::orm::OrmSearchOptions {
                workspace_id: Some(workspace_id.to_string()),
                ..crate::db::orm::OrmSearchOptions::default()
            },
        )
        .await
        .expect("the records are readable")
        .len()
}

// ---------------------------------------------------------------------------
// Defect 1 — the write path did not apply the policy of the world.
// ---------------------------------------------------------------------------

/// An operator may not write to the treasury.
///
/// The read of the treasury was refused to an operator — but the write
/// was not, so the row landed in the table of the treasury. The policy
/// of the treasury says that only the administrators and the directors
/// may write to it.
#[tokio::test]
async fn an_operator_may_not_write_to_the_treasury() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let token = write_operator(&db, "usr-operator", "Operator", 0).await;

    // The read of the treasury is refused.
    let read = orm_search(&ctx, "treasury.invoice", STUDIO, headers_with(&token)).await;
    assert_eq!(
        read.status(),
        StatusCode::FORBIDDEN,
        "the read of the treasury is refused to an operator"
    );

    // The write of the treasury is refused as well.
    let written = orm_create(
        &ctx,
        "treasury.invoice",
        STUDIO,
        json!({
            "workspace_id": STUDIO,
            "invoice_no": "INV-1",
            "customer": "The Foundry",
        }),
        headers_with(&token),
    )
    .await;
    assert_eq!(
        written.status(),
        StatusCode::FORBIDDEN,
        "the write of the treasury is refused to an operator"
    );
    let body = body_of(written).await;
    assert_eq!(
        code_of(&body),
        "RBAC_FORBIDDEN",
        "the refusal carries the code the data plane sends"
    );
    assert_eq!(
        body.get("mode").and_then(Value::as_str),
        Some("write"),
        "the refusal says the mode it refused"
    );
    assert_eq!(
        body.get("worldSlug").and_then(Value::as_str),
        Some(RESTRICTED_WORLD),
        "the refusal names the world it closed"
    );

    // And the row did not land in the table.
    assert_eq!(
        count_records(&db, "treasury.invoice", STUDIO).await,
        0,
        "the record of the treasury was not written"
    );
}

/// An operator may not write a record that names the treasury.
///
/// The model of the work item belongs to the mission yard, which is open
/// to everybody — so the gate of the model let the write through. But the
/// record names the treasury, and the treasury is closed to an operator.
#[tokio::test]
async fn an_operator_may_not_write_a_record_that_names_the_treasury() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let token = write_operator(&db, "usr-operator", "Operator", 0).await;

    let written = orm_create(
        &ctx,
        "craft.work_item",
        STUDIO,
        json!({
            "workspace_id": STUDIO,
            "title": "A task of the treasury",
            "destination_slug": RESTRICTED_WORLD,
        }),
        headers_with(&token),
    )
    .await;

    assert_eq!(
        written.status(),
        StatusCode::FORBIDDEN,
        "a record of a world the caller may not touch is refused"
    );
    let body = body_of(written).await;
    assert_eq!(code_of(&body), "RBAC_FORBIDDEN");

    assert_eq!(
        count_records(&db, "craft.work_item", STUDIO).await,
        0,
        "the record was not written"
    );
}

/// An operator may not move a record into the treasury.
///
/// The write of a record of the mission yard is open — but the record may
/// not be moved into a world that is closed to the caller.
#[tokio::test]
async fn an_operator_may_not_move_a_record_into_the_treasury() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let token = write_operator(&db, "usr-operator", "Operator", 0).await;

    // A record of the open world, written by an administrator.
    let admin = write_operator(&db, "usr-admin", "Admin", 0).await;
    let created = orm_create(
        &ctx,
        "craft.work_item",
        STUDIO,
        json!({
            "workspace_id": STUDIO,
            "title": "A task of the mission yard",
            "destination_slug": "mission-yard",
        }),
        headers_with(&admin),
    )
    .await;
    assert_eq!(created.status(), StatusCode::OK, "the record is written");
    let id = body_of(created)
        .await
        .get("record")
        .and_then(|record| record.get("id"))
        .and_then(Value::as_str)
        .expect("the record has an identifier")
        .to_string();

    // The operator may not move it into the treasury.
    let moved = orm_write(
        &ctx,
        "craft.work_item",
        &id,
        STUDIO,
        json!({ "workspace_id": STUDIO, "destination_slug": RESTRICTED_WORLD }),
        headers_with(&token),
    )
    .await;
    assert_eq!(
        moved.status(),
        StatusCode::FORBIDDEN,
        "a record may not be moved into a world the caller may not touch"
    );
    assert_eq!(code_of(&body_of(moved).await), "RBAC_FORBIDDEN");
}

/// An operator may not remove a record of the treasury.
///
/// The removal of a record is a change of the world, so the policy of the
/// world holds it as well.
#[tokio::test]
async fn an_operator_may_not_remove_a_record_of_the_treasury() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let admin = write_operator(&db, "usr-admin", "Admin", 0).await;
    let token = write_operator(&db, "usr-operator", "Operator", 0).await;

    let created = orm_create(
        &ctx,
        "treasury.invoice",
        STUDIO,
        json!({
            "workspace_id": STUDIO,
            "invoice_no": "INV-2",
            "customer": "The Foundry",
        }),
        headers_with(&admin),
    )
    .await;
    assert_eq!(created.status(), StatusCode::OK, "the record is written");
    let id = body_of(created)
        .await
        .get("record")
        .and_then(|record| record.get("id"))
        .and_then(Value::as_str)
        .expect("the record has an identifier")
        .to_string();

    let removed = orm_unlink(&ctx, "treasury.invoice", &id, STUDIO, headers_with(&token)).await;
    assert_eq!(
        removed.status(),
        StatusCode::FORBIDDEN,
        "a record of a world the caller may not touch may not be removed"
    );
    assert_eq!(code_of(&body_of(removed).await), "RBAC_FORBIDDEN");
}

/// An operator may not run an action on a record of the treasury.
///
/// An action is a change of the record, so the world of the record holds
/// it to the same policy as a write.
#[tokio::test]
async fn an_operator_may_not_run_an_action_on_a_record_of_the_treasury() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let admin = write_operator(&db, "usr-admin", "Admin", 0).await;
    let token = write_operator(&db, "usr-operator", "Operator", 0).await;

    let created = orm_create(
        &ctx,
        "treasury.invoice",
        STUDIO,
        json!({
            "workspace_id": STUDIO,
            "invoice_no": "INV-3",
            "customer": "The Foundry",
        }),
        headers_with(&admin),
    )
    .await;
    assert_eq!(created.status(), StatusCode::OK, "the record is written");
    let id = body_of(created)
        .await
        .get("record")
        .and_then(|record| record.get("id"))
        .and_then(Value::as_str)
        .expect("the record has an identifier")
        .to_string();

    let acted = orm_action(
        &ctx,
        "treasury.invoice",
        &id,
        "mark_resolved",
        STUDIO,
        headers_with(&token),
    )
    .await;
    assert_eq!(
        acted.status(),
        StatusCode::FORBIDDEN,
        "an action on a record of a world the caller may not touch is refused"
    );
    assert_eq!(code_of(&body_of(acted).await), "RBAC_FORBIDDEN");
}

/// An administrator may write to the treasury.
///
/// The gate is there to keep the callers that may not touch a world out
/// of it — not to close the world to everybody.
#[tokio::test]
async fn an_administrator_may_write_to_the_treasury() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let admin = write_operator(&db, "usr-admin", "Admin", 0).await;

    let written = orm_create(
        &ctx,
        "treasury.invoice",
        STUDIO,
        json!({
            "workspace_id": STUDIO,
            "invoice_no": "INV-4",
            "customer": "The Foundry",
        }),
        headers_with(&admin),
    )
    .await;
    assert_eq!(
        written.status(),
        StatusCode::OK,
        "an administrator may write to the treasury"
    );
    assert_eq!(
        count_records(&db, "treasury.invoice", STUDIO).await,
        1,
        "the record is in the table"
    );
}

/// An operator may write to a world that is open to everybody.
///
/// The gate of the write must not close the open worlds — the work item
/// of the mission yard is written every day.
#[tokio::test]
async fn an_operator_may_write_to_an_open_world() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let token = write_operator(&db, "usr-operator", "Operator", 0).await;

    let written = orm_create(
        &ctx,
        "craft.work_item",
        STUDIO,
        json!({
            "workspace_id": STUDIO,
            "title": "A task of the mission yard",
            "destination_slug": "mission-yard",
        }),
        headers_with(&token),
    )
    .await;
    assert_eq!(
        written.status(),
        StatusCode::OK,
        "an operator may write to a world that is open"
    );
    assert_eq!(
        count_records(&db, "craft.work_item", STUDIO).await,
        1,
        "the record is in the table"
    );
}

// ---------------------------------------------------------------------------
// Defect 2 — the read path did not look at the world of the record.
// ---------------------------------------------------------------------------

/// An operator may not read a work item of the treasury.
///
/// The work item belongs to the mission yard, which is open — so the
/// gate of the model let the read through. But the record names the
/// treasury, and the treasury is closed to an operator even to read.
#[tokio::test]
async fn an_operator_may_not_read_a_work_item_of_the_treasury() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let admin = write_operator(&db, "usr-admin", "Admin", 0).await;
    let token = write_operator(&db, "usr-operator", "Operator", 0).await;

    // The administrator writes a work item for the treasury.
    let created = orm_create(
        &ctx,
        "craft.work_item",
        STUDIO,
        json!({
            "workspace_id": STUDIO,
            "title": "A task of the treasury",
            "destination_slug": RESTRICTED_WORLD,
        }),
        headers_with(&admin),
    )
    .await;
    assert_eq!(created.status(), StatusCode::OK, "the record is written");

    // The operator reads the work items of the studio.
    let read = orm_search(&ctx, "craft.work_item", STUDIO, headers_with(&token)).await;
    assert_eq!(read.status(), StatusCode::OK, "the read is answered");
    let body = body_of(read).await;
    let records = body
        .get("records")
        .and_then(Value::as_array)
        .expect("the answer holds the records");
    assert!(
        records.is_empty(),
        "the record of the treasury is not in the answer: {records:?}"
    );
}

/// A model that names no world is checked for the worlds its records name.
///
/// The notification names no world of its own — so the gate of the model
/// had nothing to check, and the records of every world were handed over.
#[tokio::test]
async fn a_model_that_names_no_world_is_checked_for_the_worlds_its_records_name() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let admin = write_operator(&db, "usr-admin", "Admin", 0).await;
    let token = write_operator(&db, "usr-operator", "Operator", 0).await;

    // The administrator writes a notification of the treasury, and one of
    // the headquarters.
    for (title, world) in [
        ("A notification of the treasury", RESTRICTED_WORLD),
        ("A notification of the headquarters", "headquarters"),
    ] {
        let created = orm_create(
            &ctx,
            "craft.notification",
            STUDIO,
            json!({
                "workspace_id": STUDIO,
                "title": title,
                "body": "The body of it",
                "destination_slug": world,
            }),
            headers_with(&admin),
        )
        .await;
        assert_eq!(created.status(), StatusCode::OK, "the record is written");
    }

    // The operator reads the notifications of the studio — and the one of
    // the treasury is not in the answer.
    let read = orm_search(&ctx, "craft.notification", STUDIO, headers_with(&token)).await;
    assert_eq!(read.status(), StatusCode::OK, "the read is answered");
    let body = body_of(read).await;
    let records = body
        .get("records")
        .and_then(Value::as_array)
        .expect("the answer holds the records");
    assert_eq!(
        records.len(),
        1,
        "only the notification of the open world is in the answer: {records:?}"
    );
    assert_eq!(
        records[0].get("title").and_then(Value::as_str),
        Some("A notification of the headquarters"),
        "and it is the right one"
    );
}

/// An administrator reads every record of the studio.
///
/// The filter holds back the records of the worlds the caller may not
/// read — and nobody else.
#[tokio::test]
async fn an_administrator_reads_every_record_of_the_studio() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let admin = write_operator(&db, "usr-admin", "Admin", 0).await;

    for (title, world) in [
        ("A notification of the treasury", RESTRICTED_WORLD),
        ("A notification of the headquarters", "headquarters"),
    ] {
        let created = orm_create(
            &ctx,
            "craft.notification",
            STUDIO,
            json!({
                "workspace_id": STUDIO,
                "title": title,
                "body": "The body of it",
                "destination_slug": world,
            }),
            headers_with(&admin),
        )
        .await;
        assert_eq!(created.status(), StatusCode::OK, "the record is written");
    }

    let read = orm_search(&ctx, "craft.notification", STUDIO, headers_with(&admin)).await;
    let body = body_of(read).await;
    let records = body
        .get("records")
        .and_then(Value::as_array)
        .expect("the answer holds the records");
    assert_eq!(
        records.len(),
        2,
        "an administrator reads every record: {records:?}"
    );
}

// ---------------------------------------------------------------------------
// Defect 3 — the registry of the workspaces was written through the ORM.
// ---------------------------------------------------------------------------

/// A write of the registry of the workspaces is refused.
///
/// The registry is the list of the workspaces themselves — so a write of
/// it crosses the tenants. It used to go through: the workspace of the
/// foundry was renamed through the studio, and a caller could invent a
/// workspace of its own making.
#[tokio::test]
async fn a_write_of_the_registry_of_the_workspaces_is_refused() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let token = write_operator(&db, "usr-operator", "Operator", 0).await;

    // The rename of the workspace of another tenant is refused.
    let renamed = orm_write(
        &ctx,
        "craft.workspace",
        FOUNDRY,
        STUDIO,
        json!({ "workspace_id": STUDIO, "name": "The Foundry, renamed" }),
        headers_with(&token),
    )
    .await;
    assert_eq!(
        renamed.status(),
        StatusCode::FORBIDDEN,
        "the registry of the workspaces is not written through the ORM"
    );
    let body = body_of(renamed).await;
    assert_eq!(
        code_of(&body),
        "WORKSPACE_REGISTRY_FORBIDDEN",
        "the refusal carries a code of its own"
    );

    // The workspace of the foundry still bears its own name.
    let engine = crate::db::orm::OrmEngine::new(db.clone());
    let foundry = engine
        .read("craft.workspace", FOUNDRY, None)
        .await
        .expect("the workspace is readable")
        .expect("the workspace is there");
    assert_eq!(
        foundry.get("name").and_then(Value::as_str),
        Some("Foundry Nine"),
        "the workspace of the foundry was not renamed"
    );

    // The invention of a workspace is refused as well.
    let invented = orm_create(
        &ctx,
        "craft.workspace",
        STUDIO,
        json!({
            "workspace_id": STUDIO,
            "id": "ws-of-its-own-making",
            "slug": "of-its-own-making",
            "name": "A workspace of its own making",
        }),
        headers_with(&token),
    )
    .await;
    assert_eq!(
        invented.status(),
        StatusCode::FORBIDDEN,
        "a workspace cannot be invented through the ORM"
    );

    // And the workspace of its own making is not there.
    assert!(
        !crate::controllers::gate::workspace_exists(&ctx, "ws-of-its-own-making").await,
        "the workspace of its own making was not written"
    );
}

/// The removal of a workspace through the ORM is refused.
///
/// The registry is the list of the workspaces — so it is not removed
/// through the ORM either.
#[tokio::test]
async fn the_removal_of_a_workspace_through_the_orm_is_refused() {
    let db = workspace().await;
    let ctx = context(db.clone());
    let token = write_operator(&db, "usr-operator", "Operator", 0).await;

    let removed = orm_unlink(
        &ctx,
        "craft.workspace",
        FOUNDRY,
        STUDIO,
        headers_with(&token),
    )
    .await;
    assert_eq!(
        removed.status(),
        StatusCode::FORBIDDEN,
        "the registry of the workspaces is not removed through the ORM"
    );
    assert_eq!(
        code_of(&body_of(removed).await),
        "WORKSPACE_REGISTRY_FORBIDDEN"
    );
    assert!(
        crate::controllers::gate::workspace_exists(&ctx, FOUNDRY).await,
        "the workspace of the foundry is still there"
    );
}

// ---------------------------------------------------------------------------
// Defect 4 — the sign-in of a demo operator worked after the claim.
// ---------------------------------------------------------------------------

/// The sign-in of a demo operator is refused after the claim.
///
/// The claim of the administrator is the end of the machine of one
/// operator. The sign-in used to work after it — so an anonymous caller
/// named the demo administrator and was handed a session of the role
/// Admin, and that session could read and write the treasury.
#[tokio::test]
async fn the_sign_in_of_a_demo_operator_is_refused_after_the_claim() {
    let db = workspace().await;
    let ctx = context(db.clone());

    // The demo administrator is there.
    write_operator(&db, "usr-mina", "Admin", 1).await;

    // The workspace is claimed by an administrator.
    write_operator(&db, "usr-admin", "Admin", 0).await;

    // The anonymous sign-in of the demo administrator is refused.
    let response = crate::controllers::auth::demo_login(
        State(ctx.clone()),
        Json(json!({ "userId": "usr-mina" })),
    )
    .await
    .expect("the handler answers");

    assert_eq!(
        response.status(),
        StatusCode::BAD_REQUEST,
        "the sign-in of a demo operator is refused after the claim"
    );
    let body = body_of(response).await;
    assert_eq!(
        code_of(&body),
        "AUTH_ADMIN_CLAIMED",
        "the refusal carries a code of its own"
    );
    assert!(
        body.get("token").is_none(),
        "no token is handed out: {body:?}"
    );
}

/// The sign-in of a demo operator works before the claim.
///
/// The gate is there to close the machine of one operator after the
/// administrator has claimed the workspace — and not to close it before.
#[tokio::test]
async fn the_sign_in_of_a_demo_operator_works_before_the_claim() {
    let db = workspace().await;
    let ctx = context(db.clone());

    write_operator(&db, "usr-mina", "Admin", 1).await;

    let response = crate::controllers::auth::demo_login(
        State(ctx.clone()),
        Json(json!({ "userId": "usr-mina" })),
    )
    .await
    .expect("the handler answers");

    assert_eq!(
        response.status(),
        StatusCode::OK,
        "the sign-in of a demo operator works before the claim"
    );
    let body = body_of(response).await;
    assert!(
        body.get("token").and_then(Value::as_str).is_some(),
        "a token is handed out: {body:?}"
    );
}

/// The sign-in of a demo operator is refused when the claim is marked.
///
/// The data plane marks the claim in `craft_auth_meta` — and the core
/// server reads that mark as well, so a workspace that was claimed on
/// either plane is closed on both.
#[tokio::test]
async fn the_sign_in_of_a_demo_operator_is_refused_when_the_claim_is_marked() {
    let db = workspace().await;
    let ctx = context(db.clone());

    write_operator(&db, "usr-mina", "Admin", 1).await;

    db.execute(Statement::from_string(
        db.get_database_backend(),
        "CREATE TABLE IF NOT EXISTS \"craft_auth_meta\" (\"key\" TEXT PRIMARY KEY, \"value\" TEXT NOT NULL, \"updated_at\" TEXT NOT NULL)".to_string(),
    ))
    .await
    .expect("the table is made");
    db.execute(Statement::from_string(
        db.get_database_backend(),
        "INSERT INTO \"craft_auth_meta\" (\"key\", \"value\", \"updated_at\") VALUES ('admin_claimed', '1', '2026-01-01T00:00:00Z')".to_string(),
    ))
    .await
    .expect("the mark is written");

    let response = crate::controllers::auth::demo_login(
        State(ctx.clone()),
        Json(json!({ "userId": "usr-mina" })),
    )
    .await
    .expect("the handler answers");

    assert_eq!(
        response.status(),
        StatusCode::BAD_REQUEST,
        "the sign-in of a demo operator is refused when the claim is marked"
    );
    assert!(body_of(response).await.get("token").is_none());
}

/// The demo operators are not offered once the workspace is claimed.
///
/// The sign-in of a demo operator is closed — so the list of them is empty
/// as well, the way the data plane answers it.
#[tokio::test]
async fn the_demo_operators_are_not_offered_once_the_workspace_is_claimed() {
    let db = workspace().await;
    let ctx = context(db.clone());

    write_operator(&db, "usr-mina", "Admin", 1).await;
    write_operator(&db, "usr-admin", "Admin", 0).await;

    let response = crate::controllers::auth::demo_users(State(ctx.clone()))
        .await
        .expect("the handler answers");
    let body = body_of(response).await;
    let users = body
        .get("users")
        .and_then(Value::as_array)
        .expect("the answer holds the users");
    assert!(
        users.is_empty(),
        "no demo operator is offered once the workspace is claimed: {users:?}"
    );
}
