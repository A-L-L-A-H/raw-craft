//! The user table.

use sea_orm::entity::prelude::*;
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Serialize)]
#[sea_orm(table_name = "craft_users")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub email: String,
    pub name: String,
    /// The role the user holds, which decides what they may do.
    pub role: String,
    pub title: String,
    /// The part of the workspace the user belongs to.
    pub department: String,
    /// The world the user works in.
    #[sea_orm(column_name = "home_world_slug")]
    pub home_world_slug: String,
    #[sea_orm(column_name = "avatar_url")]
    pub avatar_url: String,
    pub bio: String,
    #[sea_orm(column_name = "password_hash")]
    pub password_hash: String,
    #[sea_orm(column_name = "is_demo")]
    pub is_demo: i32,
    #[sea_orm(column_name = "created_at")]
    pub created_at: String,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
