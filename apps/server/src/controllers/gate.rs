//! The gate a route that writes has to pass.
//!
//! The data plane asks who the caller is before it changes anything. The
//! core server did not, so every route that writes — the ORM, the
//! workspaces, the Nexus, the work items and the notifications — was open
//! to anyone who could reach the server, even though the data plane hands
//! the caller's token over with every request.
//!
//! The gate reads the session the caller presents. A request that carries
//! no session is refused, the way the data plane refuses one.

use crate::db::auth;
use crate::db::entities::craft_users::Entity as CraftUsers;
use axum::http::HeaderMap;
use axum::response::Response;
use loco_rs::prelude::*;
use sea_orm::entity::prelude::EntityTrait;
use sea_orm::DatabaseConnection;
use serde_json::json;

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

/// Whether the caller may change the workspace.
///
/// The gate is about the caller's identity, not about the world they
/// touch. The data plane applies the world policy on top of it, and the
/// core server serves the same world policy through the same contract.
#[must_use]
pub fn may_write(caller: &Caller) -> bool {
    WRITE_ROLES.contains(&caller.role.as_str())
}

/// The answer a route that writes gives to a caller it cannot identify.
///
/// The data plane refuses with a 401 and a code the client understands, so
/// the core server refuses the same way.
pub async fn refuse_unauthenticated(
    db: &DatabaseConnection,
    headers: &HeaderMap,
) -> Option<Response> {
    match resolve_caller(db, headers).await {
        Some(caller) if may_write(&caller) => None,
        Some(_) => Some(
            format::json(json!({
                "error": "Your role may not change the workspace.",
                "code": "AUTH_ROLE_FORBIDDEN",
            }))
            .unwrap_or_default(),
        ),
        None => Some(
            format::json(json!({
                "error": "Authentication required. Sign in with your operator account.",
                "code": "AUTH_REQUIRED",
            }))
            .unwrap_or_default(),
        ),
    }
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
    let Some(caller) = resolve_caller(db, headers).await else {
        return Some(
            format::json(json!({
                "error": "Authentication required. Sign in with your operator account.",
                "code": "AUTH_REQUIRED",
            }))
            .unwrap_or_default(),
        );
    };

    if !may_write(&caller) {
        return Some(
            format::json(json!({
                "error": "Your role may not change the workspace.",
                "code": "AUTH_ROLE_FORBIDDEN",
            }))
            .unwrap_or_default(),
        );
    }

    refuse_forbidden_world(&caller, world_slug)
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
    Some(
        format::json(json!({
            "error": format!(
                "Role '{}' may not change '{}' ({} tier).",
                caller.role, world_slug, decision.sensitivity
            ),
            "code": "AUTH_ROLE_FORBIDDEN",
            "worldSlug": world_slug,
        }))
        .unwrap_or_default(),
    )
}
