//! The session table.
//!
//! A session carries a deadline, so a token issued today stops working once
//! its lifetime is over.

use sea_orm::entity::prelude::*;
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Serialize)]
#[sea_orm(table_name = "craft_sessions")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub token: String,
    #[sea_orm(column_name = "user_id")]
    pub user_id: String,
    #[sea_orm(column_name = "device_label")]
    pub device_label: String,
    #[sea_orm(column_name = "created_at")]
    pub created_at: String,
    #[sea_orm(column_name = "expires_at")]
    pub expires_at: String,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
