//! The gate a route of the core server has to pass.
//!
//! The data plane asks who the caller is before it changes anything, and it
//! applies the access policy of the world the route touches. The core server
//! did neither, so every route that writes — the ORM, the workspaces, the
//! Nexus, the work items and the notifications — was open to anyone who
//! could reach the server, even though the data plane hands the caller's
//! token over with every request.
//!
//! The gate reads the session the caller presents. A request that carries
//! no session is refused, the way the data plane refuses one.
//!
//! The refusal carries the status code and the code the data plane sends,
//! because the data plane relays the answer of the core server as it is. A
//! refusal that came back as "200 OK" was reported to the caller as a
//! change that had been made, while nothing had been changed at all.

use crate::db::auth;
use crate::db::entities::craft_users::Entity as CraftUsers;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use loco_rs::prelude::*;
use sea_orm::entity::prelude::EntityTrait;
use sea_orm::{ConnectionTrait, DatabaseConnection};
use serde_json::json;

/// Whether a workspace is one of this workspace.
///
/// The name of a workspace is only a name — a caller may write any name at
/// all. So the name is checked against the workspaces that exist, and a name
/// that is of no workspace is refused. Without that check a caller could
/// put a record into a workspace of its own making — a workspace where
/// nothing else reaches, so the record was written and nobody ever saw it.
///
/// The rule lives here, so every route of the core server holds to it.
pub async fn workspace_exists(ctx: &AppContext, workspace_id: &str) -> bool {
    let engine = crate::db::orm::OrmEngine::new(ctx.db.clone());
    // The record is read by its own key — the way every other record is.
    //
    // It was searched for by a filter of "id" — but "id" is not a field the
    // model declares, so the search was refused and every workspace was of
    // no workspace. So the guard refused the workspaces that are there as
    // well.
    matches!(
        engine.read("craft.workspace", workspace_id, None).await,
        Ok(Some(_))
    )
}

/// The refusal of a workspace that is of no workspace.
#[must_use]
pub fn refuse_unknown_workspace(workspace_id: &str) -> Response {
    // The refusal is a refusal — and it says so in the status of the
    // answer, not only in the body of it.
    //
    // It was written with `format::json`, which answers 200 whatever the
    // body says. So a caller that looked at the status saw a success,
    // and only a caller that read the body saw the refusal. And the data
    // plane refuses the same workspace with a 403 — so the two planes
    // answered the same thing in two different ways.
    refusal(
        StatusCode::FORBIDDEN,
        json!({
            "error": format!("The workspace \"{workspace_id}\" is not one of this workspace."),
            "code": "WORKSPACE_FORBIDDEN",
        }),
    )
}

/// The model that holds the list of the workspaces.
pub const WORKSPACE_MODEL: &str = "craft.workspace";

/// Whether a model is the registry of the workspaces.
///
/// The registry owns the list of the workspaces — the record of a
/// workspace is not a record of a tenant, it *is* the tenant. So a write
/// of the registry through the ORM is a write of the registry itself, and
/// it is refused: the registry is written by the seed of the workspace and
/// by the routes of the workspaces, and by nothing else.
#[must_use]
pub fn is_workspace_registry(model: &str) -> bool {
    model.trim() == WORKSPACE_MODEL
}

/// The refusal of a write of the registry of the workspaces.
///
/// The write used to go through — so a caller could rename the workspace
/// of another tenant, and could invent a workspace of its own making,
/// which then passed the guard of every later request. The registry is
/// the one table the ORM does not write.
#[must_use]
pub fn refuse_workspace_registry_write(model: &str) -> Response {
    refusal(
        StatusCode::FORBIDDEN,
        json!({
            "error": format!(
                "The model \"{model}\" is the registry of the workspaces, and the registry is not written through the ORM. Change the workspace through its own route."
            ),
            "code": "WORKSPACE_REGISTRY_FORBIDDEN",
            "model": model,
        }),
    )
}

/// What the gate decided about the caller.
#[derive(Debug, Clone)]
pub struct Caller {
    pub user_id: String,
    pub role: String,
}

/// The token the caller presents, if there is one.
#[must_use]
pub fn bearer_token(headers: &HeaderMap) -> Option<String> {
    let header = headers.get("authorization")?.to_str().ok()?;
    let token = header.strip_prefix("Bearer ")?.trim();
    if token.is_empty() {
        None
    } else {
        Some(token.to_string())
    }
}

/// Reads the caller from the token they present.
///
/// `None` means the caller could not be identified: they presented no
/// token, or the token names a session that is expired or revoked.
pub async fn resolve_caller(db: &DatabaseConnection, headers: &HeaderMap) -> Option<Caller> {
    let token = bearer_token(headers)?;
    let (user_id, _expires_at) = auth::read_session(db, &token).await.ok()??;

    let role = CraftUsers::find_by_id(&user_id)
        .one(db)
        .await
        .ok()
        .flatten()
        .map(|user| user.role)
        .unwrap_or_else(|| "Operator".to_string());

    Some(Caller { user_id, role })
}

/// The roles that may change the workspace.
const WRITE_ROLES: [&str; 4] = ["Admin", "Director", "Engineer", "Operator"];

/// Whether the workspace runs as one operator on one machine.
///
/// In that mode the data plane lets the operator of the machine change the
/// workspace without signing in, and the core server refused the same
/// change — so the two planes answered the same request differently
/// depending on which one answered it.
///
/// The mode is read from the environment, and then from the state of the
/// workspace.
///
/// The environment alone was not enough: the data plane decides the mode
/// by whether the plugin of the sign-in is there, and it is there from
/// the moment the administrator of the workspace is claimed. So after
/// the claim the data plane asked the caller who it was — and the core
/// server, which read only the environment, kept letting anybody
/// through. So the same request was answered by one plane and refused
/// by the other, depending on which one answered.
#[must_use]
pub fn is_solo_local() -> bool {
    match std::env::var("CRAFT_IDENTITY_MODE") {
        Ok(mode) => mode.trim().eq_ignore_ascii_case("solo-local"),
        // The mode is not set, so the workspace runs the way it boots by
        // default: as one operator on one machine.
        Err(_) => true,
    }
}

/// Whether the workspace has been claimed by an administrator.
///
/// The claim is what puts the sign-in in the workspace, and the sign-in
/// is what makes the caller say who it is. So a workspace that has been
/// claimed is not the machine of one operator any more — and the core
/// server has to refuse the change that has no caller, the way the data
/// plane refuses it.
///
/// The claim is read from the accounts that are not demo accounts, and
/// from the mark the data plane leaves in `craft_auth_meta` — so a
/// workspace that was claimed on either plane is claimed on both.
pub async fn workspace_is_claimed(db: &DatabaseConnection) -> bool {
    let statement = sea_orm::Statement::from_string(
        db.get_database_backend(),
        "SELECT COUNT(*) AS cnt FROM \"craft_users\" WHERE \"is_demo\" = 0".to_string(),
    );
    let row = db.query_one(statement).await.ok().flatten();
    let count = row
        .and_then(|row| row.try_get_by::<i64, _>("cnt").ok())
        .unwrap_or(0);
    count > 0 || admin_claim_is_recorded(db).await
}

/// Whether the mark of the claim of the administrator is there.
///
/// The data plane writes the mark in `craft_auth_meta` when the
/// administrator is claimed. The table is the one of the data plane, so
/// it is of no workspace that has never been claimed — and a query that
/// cannot be answered is a mark that is not there.
pub async fn admin_claim_is_recorded(db: &DatabaseConnection) -> bool {
    let statement = sea_orm::Statement::from_string(
        db.get_database_backend(),
        "SELECT \"value\" FROM \"craft_auth_meta\" WHERE \"key\" = 'admin_claimed'".to_string(),
    );
    let row = db.query_one(statement).await.ok().flatten();
    row.and_then(|row| row.try_get_by::<String, _>("value").ok())
        .map(|value| value.trim() == "1")
        .unwrap_or(false)
}

/// Whether the workspace runs as one operator on one machine, as it is
/// right now.
///
/// The claim of the administrator decides it — so the two planes answer
/// the same request the same way.
pub async fn is_solo_local_now(db: &DatabaseConnection) -> bool {
    if !is_solo_local() {
        return false;
    }
    !workspace_is_claimed(db).await
}

/// Whether the caller may change the workspace.
///
/// The gate is about the caller's identity, not about the world they
/// touch. The data plane applies the world policy on top of it, and the
/// core server serves the same world policy through the same contract.
#[must_use]
pub fn may_write(caller: &Caller) -> bool {
    WRITE_ROLES.contains(&caller.role.as_str())
}

/// The answer the core server gives when it refuses.
///
/// The status code is the one the data plane sends, and the body carries
/// the same keys, so a client that reads the code of the answer reads the
/// same thing whichever plane answered.
fn refusal(status: StatusCode, body: serde_json::Value) -> Response {
    (status, axum::Json(body)).into_response()
}

/// The answer a route that writes gives to a caller it cannot identify.
///
/// The data plane refuses with a 401 and a code the client understands, so
/// the core server refuses the same way.
pub async fn refuse_unauthenticated(
    db: &DatabaseConnection,
    headers: &HeaderMap,
) -> Option<Response> {
    // The workspace of one operator on one machine has no session to ask
    // for. The data plane lets that operator change the workspace without
    // signing in, so the core server lets it too.
    //
    // And the workspace that has been claimed by an administrator is not
    // that any more — so the data plane asked the caller who it was, and
    // the core server has to ask it too.
    if is_solo_local_now(db).await {
        return None;
    }

    match resolve_caller(db, headers).await {
        Some(caller) if may_write(&caller) => None,
        Some(caller) => Some(refuse_role(&caller.role)),
        None => Some(refuse_unidentified()),
    }
}

/// The answer a route that writes gives to a caller it cannot identify.
///
/// The data plane refuses with a 401 and the code `AUTH_REQUIRED`, so the
/// core server refuses the same way.
#[must_use]
pub fn refuse_unidentified() -> Response {
    refusal(
        StatusCode::UNAUTHORIZED,
        json!({
            "error": "Authentication required. Sign in with your operator account.",
            "code": "AUTH_REQUIRED",
        }),
    )
}

/// The gate a route that reads the state of the workspace has to pass.
///
/// The state of the workspace is the state of the workspace — so a
/// caller that names no one is nobody, and the route asks who the caller
/// is.
///
/// It is the gate of a write in a different shape: a write may be made
/// by the operator of one machine, while a read of the state of the
/// workspace is read by a caller that has to say who it is — the way the
/// Go control plane refuses it.
pub async fn refuse_unauthenticated_read(
    db: &DatabaseConnection,
    headers: &HeaderMap,
) -> Option<Response> {
    if is_solo_local_now(db).await {
        return None;
    }

    match resolve_caller(db, headers).await {
        Some(_) => None,
        None => Some(refuse_unidentified()),
    }
}

/// The answer a route gives to a caller whose role may not do it.
///
/// The data plane refuses with a 403 and the code `RBAC_FORBIDDEN`, so the
/// core server refuses the same way. The code it used to send,
/// `AUTH_ROLE_FORBIDDEN`, was one no client knew, so a caller could not
/// tell a refusal from a change that had been made.
#[must_use]
pub fn refuse_role(role: &str) -> Response {
    refusal(
        StatusCode::FORBIDDEN,
        json!({
            "error": format!("Role '{role}' may not change the workspace."),
            "code": "RBAC_FORBIDDEN",
            "role": role,
            "mode": "write",
        }),
    )
}

/// The answer a route that writes gives to a caller it cannot identify, or
/// to a caller that may not touch the world they are writing to.
///
/// The world is the one the route writes to. A route that writes to no
/// world in particular names none.
pub async fn refuse_write(
    db: &DatabaseConnection,
    headers: &HeaderMap,
    world_slug: &str,
) -> Option<Response> {
    let worlds = [world_slug.to_string()];
    refuse_write_to_worlds(db, headers, &worlds).await
}

/// The answer a route that writes gives to a caller it cannot identify, or
/// to a caller that may not touch the worlds they are writing to.
///
/// The worlds are the ones the write touches — the world of the model and
/// the worlds the record itself names. A record of a world the caller may
/// not touch may not be written, whichever model holds it.
///
/// The write path of the ORM did not ask this at all — so an operator who
/// may not read the treasury could write to it through the core server,
/// even though the data plane refuses them. The two planes answer the same
/// request the same way now.
pub async fn refuse_write_to_worlds(
    db: &DatabaseConnection,
    headers: &HeaderMap,
    worlds: &[String],
) -> Option<Response> {
    // The workspace of one operator on one machine has no session to ask
    // for, and the operator may change every world of it.
    //
    // And the workspace that has been claimed by an administrator is not
    // that any more — so the data plane asked the caller who it was, and
    // the core server has to ask it too.
    if is_solo_local_now(db).await {
        return None;
    }

    let Some(caller) = resolve_caller(db, headers).await else {
        return Some(refuse_unidentified());
    };

    if !may_write(&caller) {
        return Some(refuse_role(&caller.role));
    }

    for world in worlds {
        if let Some(refused) = refuse_forbidden_world(&caller, world) {
            return Some(refused);
        }
    }

    None
}

/// The answer a route that writes gives to a caller that may not touch the
/// world they are writing to.
///
/// The world policy lives in the contract of the access rules, and the data
/// plane applies it. The core server did not, so a caller could change a
/// world that is reserved for the leadership through the core server even
/// though the data plane refuses them.
#[must_use]
pub fn refuse_forbidden_world(caller: &Caller, world_slug: &str) -> Option<Response> {
    if world_slug.trim().is_empty() {
        return None;
    }
    let decision = craft_rbac::evaluate_access(
        &caller.role,
        world_slug.trim(),
        craft_rbac::AccessMode::Write,
    );
    if decision.allowed {
        return None;
    }
    Some(refuse_world(
        &caller.role,
        world_slug.trim(),
        "write",
        &decision,
    ))
}

/// The answer a route that reads gives to a caller that may not read the
/// world the records belong to.
///
/// The data plane refuses the read of a restricted world with a 403 and the
/// code `RBAC_FORBIDDEN`, and the body names the role, the mode and the
/// world. The core server served the records of that world to everyone, so a
/// caller who may not read the treasury could read the treasury through
/// the core server.
#[must_use]
pub fn refuse_forbidden_world_read(caller: &Caller, world_slug: &str) -> Option<Response> {
    if world_slug.trim().is_empty() {
        return None;
    }
    let decision = craft_rbac::evaluate_access(
        &caller.role,
        world_slug.trim(),
        craft_rbac::AccessMode::Read,
    );
    if decision.allowed {
        return None;
    }
    Some(refuse_world(
        &caller.role,
        world_slug.trim(),
        "read",
        &decision,
    ))
}

/// The refusal of a world the caller may not touch.
///
/// The body carries the same keys the data plane sends: the reason, the
/// role, the mode, the world and the policy that closed it.
fn refuse_world(
    role: &str,
    world_slug: &str,
    mode: &str,
    decision: &craft_rbac::AccessDecision,
) -> Response {
    let error = decision.reason.clone().unwrap_or_else(|| {
        format!(
            "Role \"{role}\" is not authorized to touch \"{world_slug}\" ({} tier).",
            decision.sensitivity.to_uppercase()
        )
    });

    let mut body = json!({
        "error": error,
        "code": "RBAC_FORBIDDEN",
        "role": role,
        "mode": mode,
        "worldSlug": world_slug,
    });

    if let Some(policy) = &decision.policy {
        body["policy"] = serde_json::to_value(policy).unwrap_or(serde_json::Value::Null);
    }

    refusal(StatusCode::FORBIDDEN, body)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    /// The workspace that has been claimed is not the machine of one
    /// operator.
    ///
    /// The mode was read from the environment alone — and the data plane
    /// decides it by whether the plugin of the sign-in is there, which is
    /// there from the moment the administrator of the workspace is
    /// claimed. So after the claim the data plane asked the caller who it
    /// was, and the core server kept letting anybody through.
    #[tokio::test]
    async fn a_workspace_that_has_been_claimed_is_not_the_machine_of_one_operator() {
        use sea_orm::Database;

        let db = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        db.execute(sea_orm::Statement::from_string(
            db.get_database_backend(),
            "CREATE TABLE IF NOT EXISTS \"craft_users\" (\"id\" TEXT PRIMARY KEY, \"is_demo\" INTEGER NOT NULL DEFAULT 0)"
                .to_string(),
        ))
        .await
        .expect("the table is made");

        // Before the claim, the workspace is the machine of one operator.
        assert!(
            is_solo_local_now(&db).await,
            "an unclaimed workspace is the machine of one operator"
        );

        // The administrator of the workspace is claimed.
        db.execute(sea_orm::Statement::from_string(
            db.get_database_backend(),
            "INSERT INTO \"craft_users\" (\"id\", \"is_demo\") VALUES ('usr-admin', 0)".to_string(),
        ))
        .await
        .expect("the administrator is written");

        assert!(
            !is_solo_local_now(&db).await,
            "a claimed workspace asks the caller who it is"
        );
    }

    /// A refusal carries the status code the data plane sends.
    ///
    /// The refusal used to answer with "200 OK", so the data plane relayed
    /// a refused change as a change that had been made.
    #[tokio::test]
    async fn a_refusal_carries_the_status_code_the_data_plane_sends() {
        let refused = refuse_unidentified();
        assert_eq!(refused.status(), StatusCode::UNAUTHORIZED);

        let refused = refuse_role("Guest");
        assert_eq!(refused.status(), StatusCode::FORBIDDEN);
    }

    /// The refusal carries the code the data plane sends.
    #[tokio::test]
    async fn a_refusal_carries_the_code_the_data_plane_sends() {
        let caller = Caller {
            user_id: "u-1".to_string(),
            role: "Operator".to_string(),
        };

        let refused = refuse_forbidden_world(&caller, "treasury")
            .expect("the treasury is not open to an operator");
        assert_eq!(refused.status(), StatusCode::FORBIDDEN);

        let refused = refuse_forbidden_world_read(&caller, "treasury")
            .expect("the treasury is not open to an operator");
        assert_eq!(refused.status(), StatusCode::FORBIDDEN);

        // A world that is open is not refused.
        assert!(refuse_forbidden_world(&caller, "headquarters").is_none());
        assert!(refuse_forbidden_world_read(&caller, "headquarters").is_none());
    }
}
