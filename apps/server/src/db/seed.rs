//! The data the server starts with.
//!
//! The server read the demo operators and found none, because nothing ever
//! wrote them. The data plane writes them when it starts, so a server that
//! runs on its own has to write them too, or the routes that read them have
//! nothing to read.

use sea_orm::entity::prelude::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter};
use sea_orm::DatabaseConnection;
use serde_json::json;

use crate::db::auth::hash_password;
use crate::db::entities::craft_users::{ActiveModel, Entity as CraftUsers};

/// The password every demo operator has.
pub const DEMO_PASSWORD: &str = "craft-demo-2026";

/// One demo operator.
struct DemoOperator {
    id: &'static str,
    email: &'static str,
    name: &'static str,
    role: &'static str,
    title: &'static str,
    department: &'static str,
    home_world_slug: &'static str,
    avatar_url: &'static str,
    bio: &'static str,
}

/// The demo operators of the workspace.
///
/// They are the same ones the data plane writes, so a session that was
/// issued on one side is honoured on the other.
const DEMO_OPERATORS: &[DemoOperator] = &[
    DemoOperator {
        id: "usr-mina",
        email: "mina@craft.os",
        name: "Mina Kobayashi",
        role: "Admin",
        title: "Principal Systems Architect",
        department: "Continent I · The Core",
        home_world_slug: "headquarters",
        avatar_url: "/assets/illustrations/characters/rocksoul.svg",
        bio: "Stewards the 27-World CRAFT OS kernel, cross-continent budgets, and autonomous agent guardrails.",
    },
    DemoOperator {
        id: "usr-taro",
        email: "taro@craft.os",
        name: "Taro Nakamura",
        role: "Director",
        title: "Head of Commerce & Freight",
        department: "Continent II · The Business",
        home_world_slug: "commerce-harbor",
        avatar_url: "/assets/illustrations/characters/rocks-mascot.svg",
        bio: "Leads Exchange pipeline closing, Commerce Harbor storefronts, Treasury AR, and Supply Yard logistics.",
    },
    DemoOperator {
        id: "usr-kade",
        email: "kade@craft.os",
        name: "Kade Rivera",
        role: "Engineer",
        title: "Staff Infrastructure Engineer",
        department: "Continent III · The Frontier",
        home_world_slug: "cloudworks",
        avatar_url: "/assets/illustrations/characters/craft-bot.svg",
        bio: "Maintains Garage CI, Cloudworks clusters, Guardian Citadel security controls, and Rust Loco.rs parity.",
    },
];

/// Creates the tables the server owns, when they are not there yet.
///
/// The tables of the models come from the contract of the models. The tables
/// of the accounts are owned by the server, so it creates them itself.
pub async fn ensure_auth_tables(db: &DatabaseConnection) -> Result<(), sea_orm::DbErr> {
    use sea_orm::ConnectionTrait;

    db.execute(sea_orm::Statement::from_string(
        db.get_database_backend(),
        "CREATE TABLE IF NOT EXISTS \"craft_users\" (
            \"id\" TEXT PRIMARY KEY,
            \"email\" TEXT NOT NULL UNIQUE,
            \"name\" TEXT NOT NULL,
            \"role\" TEXT NOT NULL DEFAULT 'Operator',
            \"title\" TEXT NOT NULL DEFAULT 'Workspace Operator',
            \"department\" TEXT NOT NULL DEFAULT 'The Core',
            \"home_world_slug\" TEXT NOT NULL DEFAULT 'headquarters',
            \"avatar_url\" TEXT NOT NULL DEFAULT '/assets/illustrations/characters/rocksoul.svg',
            \"bio\" TEXT NOT NULL DEFAULT '',
            \"password_hash\" TEXT NOT NULL DEFAULT '',
            \"is_demo\" INTEGER NOT NULL DEFAULT 0,
            \"created_at\" TEXT NOT NULL
        )"
        .to_string(),
    ))
    .await?;

    db.execute(sea_orm::Statement::from_string(
        db.get_database_backend(),
        "CREATE TABLE IF NOT EXISTS \"craft_sessions\" (
            \"token\" TEXT PRIMARY KEY,
            \"user_id\" TEXT NOT NULL,
            \"device_label\" TEXT NOT NULL DEFAULT 'Unknown Device',
            \"created_at\" TEXT NOT NULL,
            \"expires_at\" TEXT NOT NULL
        )"
        .to_string(),
    ))
    .await?;

    Ok(())
}

/// Writes the demo operators, when there are none.
///
/// A database that already holds an operator is left alone, so a server that
/// restarts does not overwrite an operator who has changed their name.
pub async fn seed_demo_operators(db: &DatabaseConnection) -> Result<usize, sea_orm::DbErr> {
    ensure_auth_tables(db).await?;

    let existing = CraftUsers::find()
        .filter(<CraftUsers as EntityTrait>::Column::IsDemo.eq(1))
        .all(db)
        .await?;
    if !existing.is_empty() {
        return Ok(0);
    }

    let now = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
    // The password of a demo operator is hashed once, so the operators share
    // the same stored value without it being the same for every one of them.
    let password_hash = hash_password(DEMO_PASSWORD);

    let mut written = 0;
    for operator in DEMO_OPERATORS {
        let record = ActiveModel {
            id: sea_orm::ActiveValue::Set(operator.id.to_string()),
            email: sea_orm::ActiveValue::Set(operator.email.to_string()),
            name: sea_orm::ActiveValue::Set(operator.name.to_string()),
            role: sea_orm::ActiveValue::Set(operator.role.to_string()),
            title: sea_orm::ActiveValue::Set(operator.title.to_string()),
            department: sea_orm::ActiveValue::Set(operator.department.to_string()),
            home_world_slug: sea_orm::ActiveValue::Set(operator.home_world_slug.to_string()),
            avatar_url: sea_orm::ActiveValue::Set(operator.avatar_url.to_string()),
            bio: sea_orm::ActiveValue::Set(operator.bio.to_string()),
            password_hash: sea_orm::ActiveValue::Set(password_hash.clone()),
            is_demo: sea_orm::ActiveValue::Set(1),
            created_at: sea_orm::ActiveValue::Set(now.clone()),
        };
        record.insert(db).await?;
        written += 1;
    }

    Ok(written)
}

/// The demo operators as they are written, for a caller that wants to know
/// who the workspace offers.
#[must_use]
pub fn demo_operators() -> Vec<serde_json::Value> {
    DEMO_OPERATORS
        .iter()
        .map(|operator| {
            json!({
                "id": operator.id,
                "email": operator.email,
                "name": operator.name,
                "role": operator.role,
                "title": operator.title,
                "department": operator.department,
                "homeWorldSlug": operator.home_world_slug,
                "avatarUrl": operator.avatar_url,
                "bio": operator.bio,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;
    use crate::db::auth::verify_password;
    use crate::db::schema_sync::sync_declarative_models;
    use sea_orm::Database;

    /// The demo operators are written, so the routes that read them have
    /// something to read.
    #[tokio::test]
    async fn writes_the_demo_operators() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");

        let written = seed_demo_operators(&connection)
            .await
            .expect("the operators are written");
        assert_eq!(written, 3, "the three demo operators are written");

        let operators = CraftUsers::find()
            .filter(<CraftUsers as EntityTrait>::Column::IsDemo.eq(1))
            .all(&connection)
            .await
            .expect("the operators are readable");
        assert_eq!(operators.len(), 3);

        // An operator carries the role that decides what they may do.
        let admin = operators
            .iter()
            .find(|o| o.id == "usr-mina")
            .expect("the admin is there");
        assert_eq!(admin.role, "Admin");
        assert_eq!(admin.home_world_slug, "headquarters");
        assert_ne!(admin.department, "");

        // The password of a demo operator verifies against the stored hash.
        let hash = admin.password_hash.clone();
        assert!(verify_password(DEMO_PASSWORD, &hash));
    }

    /// A database that already holds an operator is left alone.
    #[tokio::test]
    async fn leaves_an_existing_operator_alone() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");

        seed_demo_operators(&connection)
            .await
            .expect("the operators are written");
        let second = seed_demo_operators(&connection)
            .await
            .expect("the operators are written");
        assert_eq!(second, 0, "nothing is written twice");

        let operators = CraftUsers::find()
            .filter(<CraftUsers as EntityTrait>::Column::IsDemo.eq(1))
            .all(&connection)
            .await
            .expect("the operators are readable");
        assert_eq!(
            operators.len(),
            3,
            "the operators are still the three of them"
        );
    }
}
