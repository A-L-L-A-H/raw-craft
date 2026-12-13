//! A migrator for the CRAFT Rust core server.
//!
//! The server stores its data in the same declarative shape the TypeScript
//! Data Plane uses, so the migration set is the contract sync: one table per
//! registered model, plus the session and audit tables the server owns.

use sea_orm_migration::MigratorTrait;

/// The migration set of the CRAFT Rust core server.
///
/// The server mirrors the contract of the TypeScript Data Plane, and the
/// schema is created from the contract sync rather than from a migration file.
/// The migrator therefore owns no migrations of its own; it exists so the
/// Loco.rs boot sequence has a migrator to run.
#[derive(Debug, Clone)]
pub struct Migrator;

impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn sea_orm_migration::MigrationTrait>> {
        Vec::new()
    }
}
