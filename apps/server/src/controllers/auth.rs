use crate::db::auth::{self, AuthError};
use crate::db::entities::craft_users::Entity as CraftUsers;
use axum::http::HeaderMap;
use axum::response::IntoResponse;
use loco_rs::prelude::*;
use sea_orm::entity::prelude::{ColumnTrait, EntityTrait, QueryFilter};
use serde_json::{json, Value};

fn auth_error_message(error: &AuthError) -> &'static str {
    match error {
        AuthError::InvalidCredentials => "Invalid email or password.",
        AuthError::UnknownUser => "That operator account was not found.",
        AuthError::InvalidSession => "The session is expired or revoked.",
        AuthError::AlreadyClaimed => "Workspace Admin has already been claimed.",
    }
}

/// The demo operators the workspace offers for a quick sign-in.
///
/// Once the workspace has been claimed by an administrator there is no
/// quick sign-in any more — so no demo operator is offered. The data
/// plane lists none either, so the two planes answer the same question
/// the same way.
pub async fn demo_users(State(ctx): State<AppContext>) -> Result<Response> {
    if crate::controllers::gate::workspace_is_claimed(&ctx.db).await {
        return format::json(json!({ "users": [] }));
    }

    let users = CraftUsers::find()
        .filter(<CraftUsers as EntityTrait>::Column::IsDemo.eq(1))
        .all(&ctx.db)
        .await
        .map_err(|err| Error::Message(err.to_string()))?;

    let listed: Vec<Value> = users
        .into_iter()
        .map(|user| {
            json!({
                "id": user.id,
                "email": user.email,
                "name": user.name,
                "role": user.role,
                "title": user.title,
                "department": user.department,
                "homeWorldSlug": user.home_world_slug,
                "avatarUrl": user.avatar_url,
                "bio": user.bio,
            })
        })
        .collect();

    format::json(json!({ "users": listed }))
}

/// Signs a demo operator in and issues a session.
///
/// The sign-in of a demo operator is the sign-in of the machine of one
/// operator — it asks no password, and it hands out the role of the
/// account it names. So it is only there while the workspace has not been
/// claimed by an administrator.
///
/// It used to work after the claim as well — so an anonymous caller could
/// name the demo administrator and was handed a session of the role
/// Admin, and that session could read and write the worlds the
/// administrators alone may touch. The data plane refuses the same
/// sign-in once the workspace is claimed, so the core server refuses it
/// too.
pub async fn demo_login(
    State(ctx): State<AppContext>,
    Json(body): Json<Value>,
) -> Result<Response> {
    // The workspace has been claimed by an administrator, so the sign-in
    // of the machine of one operator is closed.
    //
    // The refusal carries the status the data plane sends — so a client
    // reads the same thing whichever plane answered.
    if crate::controllers::gate::workspace_is_claimed(&ctx.db).await {
        return Ok((
            axum::http::StatusCode::BAD_REQUEST,
            axum::Json(json!({
                "error": "Workspace Admin is claimed; use password sign-in.",
                "code": "AUTH_ADMIN_CLAIMED",
            })),
        )
            .into_response());
    }

    let user_id = body
        .get("userId")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if user_id.is_empty() {
        return format::json(json!({
            "error": "A demo operator id is required.",
            "code": "AUTH_DEMO_OPERATOR_REQUIRED",
        }));
    }

    let user = CraftUsers::find_by_id(user_id.to_string())
        .filter(<CraftUsers as EntityTrait>::Column::IsDemo.eq(1))
        .one(&ctx.db)
        .await
        .map_err(|err| Error::Message(err.to_string()))?;

    let Some(user) = user else {
        return format::json(json!({
            "error": "Selected demo operator was not found.",
            "code": "AUTH_DEMO_OPERATOR_NOT_FOUND",
        }));
    };

    let token = auth::issue_session(&ctx.db, &user.id, "Demo Sign-In")
        .await
        .map_err(|err| Error::Message(auth_error_message(&err).to_string()))?;

    format::json(json!({
        "token": token,
        "user": {
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "role": user.role,
            "title": user.title,
            "department": user.department,
            "homeWorldSlug": user.home_world_slug,
            "avatarUrl": user.avatar_url,
            "bio": user.bio,
        },
    }))
}

/// Registers a workspace operator.
pub async fn register(State(ctx): State<AppContext>, Json(body): Json<Value>) -> Result<Response> {
    let email = body
        .get("email")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .trim()
        .to_lowercase();
    let name = body
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .trim()
        .to_string();
    let password = body
        .get("password")
        .and_then(Value::as_str)
        .unwrap_or_default();

    // The same rules the data plane applies, so an account is the same
    // account whichever plane created it.
    if !email.contains('@') {
        return format::json(json!({
            "error": "Enter a valid email address.",
            "code": "AUTH_INVALID_REGISTRATION",
        }));
    }
    if name.len() < 2 {
        return format::json(json!({
            "error": "Name must be at least 2 characters.",
            "code": "AUTH_INVALID_REGISTRATION",
        }));
    }
    if password.len() < 6 {
        return format::json(json!({
            "error": "Password must be at least 6 characters.",
            "code": "AUTH_INVALID_REGISTRATION",
        }));
    }

    let existing = CraftUsers::find()
        .filter(<CraftUsers as EntityTrait>::Column::Email.eq(&email))
        .one(&ctx.db)
        .await
        .map_err(|err| Error::Message(err.to_string()))?;
    if existing.is_some() {
        return format::json(json!({
            "error": "An operator with that email already exists.",
            "code": "AUTH_EMAIL_TAKEN",
        }));
    }

    let id = format!("usr-{}", auth::random_token(6));
    let hash = auth::hash_password(password);
    let now = auth::now_iso();

    let record = crate::db::entities::craft_users::ActiveModel {
        id: sea_orm::ActiveValue::Set(id.clone()),
        email: sea_orm::ActiveValue::Set(email.clone()),
        name: sea_orm::ActiveValue::Set(name),
        // The role is never taken from the request.
        //
        // It used to be, so anybody could register themselves as an
        // administrator and then pass the gate of the core server.
        role: sea_orm::ActiveValue::Set("Operator".to_string()),
        title: sea_orm::ActiveValue::Set(
            body.get("title")
                .and_then(Value::as_str)
                .unwrap_or("Workspace Operator")
                .to_string(),
        ),
        department: sea_orm::ActiveValue::Set(
            body.get("department")
                .and_then(Value::as_str)
                .unwrap_or("The Core")
                .to_string(),
        ),
        home_world_slug: sea_orm::ActiveValue::Set(
            body.get("homeWorldSlug")
                .and_then(Value::as_str)
                .unwrap_or("headquarters")
                .to_string(),
        ),
        avatar_url: sea_orm::ActiveValue::Set(String::new()),
        bio: sea_orm::ActiveValue::Set(String::new()),
        password_hash: sea_orm::ActiveValue::Set(hash),
        is_demo: sea_orm::ActiveValue::Set(0),
        created_at: sea_orm::ActiveValue::Set(now),
    };
    record
        .insert(&ctx.db)
        .await
        .map_err(|err| Error::Message(err.to_string()))?;

    format::json(json!({ "registered": true, "id": id, "email": email }))
}

/// Signs an operator in with a password.
pub async fn login(State(ctx): State<AppContext>, Json(body): Json<Value>) -> Result<Response> {
    let email = body
        .get("email")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let password = body
        .get("password")
        .and_then(Value::as_str)
        .unwrap_or_default();

    let user = CraftUsers::find()
        .filter(<CraftUsers as EntityTrait>::Column::Email.eq(email))
        .one(&ctx.db)
        .await
        .map_err(|err| Error::Message(err.to_string()))?;

    let Some(user) = user else {
        // The same answer for an unknown account and a wrong password, so the
        // response does not reveal which accounts exist.
        return format::json(json!({
            "error": "Invalid email or password.",
            "code": "AUTH_INVALID_CREDENTIALS",
        }));
    };

    if !auth::verify_password(password, &user.password_hash) {
        return format::json(json!({
            "error": "Invalid email or password.",
            "code": "AUTH_INVALID_CREDENTIALS",
        }));
    }

    let token = auth::issue_session(&ctx.db, &user.id, "Password Verified Session")
        .await
        .map_err(|err| Error::Message(auth_error_message(&err).to_string()))?;

    format::json(json!({
        "token": token,
        "user": {
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "role": user.role,
            "title": user.title,
            "department": user.department,
            "homeWorldSlug": user.home_world_slug,
            "avatarUrl": user.avatar_url,
            "bio": user.bio,
        },
    }))
}

/// Revokes the session the caller presents.
pub async fn logout(State(ctx): State<AppContext>, headers: HeaderMap) -> Result<Response> {
    if let Some(token) = bearer_token(&headers) {
        auth::revoke_session(&ctx.db, &token)
            .await
            .map_err(|err| Error::Message(auth_error_message(&err).to_string()))?;
    }
    format::json(json!({ "ok": true }))
}

/// Reads the session the caller presents.
pub async fn me(State(ctx): State<AppContext>, headers: HeaderMap) -> Result<Response> {
    let Some(token) = bearer_token(&headers) else {
        return format::json(json!({
            "error": "Authentication required.",
            "code": "AUTH_SESSION_REQUIRED",
        }));
    };

    let Some((user_id, _)) = auth::read_session(&ctx.db, &token)
        .await
        .map_err(|err| Error::Message(auth_error_message(&err).to_string()))?
    else {
        return format::json(json!({
            "error": "The session is expired or revoked.",
            "code": "AUTH_SESSION_INVALID",
        }));
    };

    let Some(user) = CraftUsers::find_by_id(user_id)
        .one(&ctx.db)
        .await
        .map_err(|err| Error::Message(err.to_string()))?
    else {
        return format::json(json!({
            "error": "The session is expired or revoked.",
            "code": "AUTH_SESSION_INVALID",
        }));
    };

    let sessions = auth::list_sessions(&ctx.db, &user.id, &token)
        .await
        .map_err(|err| Error::Message(auth_error_message(&err).to_string()))?;

    format::json(json!({
        "user": {
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "title": user.title,
            "avatarUrl": user.avatar_url,
            "bio": user.bio,
        },
        "sessions": sessions,
    }))
}

/// Updates the profile of the signed-in operator.
pub async fn update_profile(
    State(ctx): State<AppContext>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Result<Response> {
    let Some(token) = bearer_token(&headers) else {
        return format::json(json!({
            "error": "Authentication required.",
            "code": "AUTH_SESSION_REQUIRED",
        }));
    };

    let Some((user_id, _)) = auth::read_session(&ctx.db, &token)
        .await
        .map_err(|err| Error::Message(auth_error_message(&err).to_string()))?
    else {
        return format::json(json!({
            "error": "The session is expired or revoked.",
            "code": "AUTH_SESSION_INVALID",
        }));
    };

    let Some(user) = CraftUsers::find_by_id(user_id)
        .one(&ctx.db)
        .await
        .map_err(|err| Error::Message(err.to_string()))?
    else {
        return format::json(json!({
            "error": "The session is expired or revoked.",
            "code": "AUTH_SESSION_INVALID",
        }));
    };

    let mut record = sea_orm::IntoActiveModel::into_active_model(user);
    if let Some(name) = body.get("name").and_then(Value::as_str) {
        record.name = sea_orm::ActiveValue::Set(name.to_string());
    }
    if let Some(title) = body.get("title").and_then(Value::as_str) {
        record.title = sea_orm::ActiveValue::Set(title.to_string());
    }
    if let Some(bio) = body.get("bio").and_then(Value::as_str) {
        record.bio = sea_orm::ActiveValue::Set(bio.to_string());
    }
    if let Some(avatar) = body.get("avatarUrl").and_then(Value::as_str) {
        record.avatar_url = sea_orm::ActiveValue::Set(avatar.to_string());
    }

    record
        .update(&ctx.db)
        .await
        .map_err(|err| Error::Message(err.to_string()))?;

    format::json(json!({ "updated": true, "profile": body }))
}

/// Reads the bearer token of the request headers.
fn bearer_token(headers: &HeaderMap) -> Option<String> {
    let header = headers.get("authorization")?.to_str().ok()?;
    let token = header.strip_prefix("Bearer ")?.trim();
    if token.is_empty() {
        None
    } else {
        Some(token.to_string())
    }
}

pub fn routes() -> Routes {
    Routes::new()
        .add("/auth/demo-users", get(demo_users))
        .add("/auth/demo-login", post(demo_login))
        .add("/auth/register", post(register))
        .add("/auth/login", post(login))
        .add("/auth/logout", post(logout))
        .add("/auth/me", get(me))
        .add("/auth/profile", patch(update_profile))
}
