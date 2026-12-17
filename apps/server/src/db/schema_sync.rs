//! The schema of the Rust core server, created from the contract of the models.
//!
//! The server keeps its data in the same declarative shape the TypeScript data
//! plane uses, and the schema comes from the same contract. A table is
//! created for every model, and a column that a later extension adds is
//! added to the table that already exists, so the two servers hold the same
//! shape without either of them writing a migration by hand.

use craft_contracts::{load_models_contract, ModelContract, ModelFieldContract};
use sea_orm::{ConnectionTrait, DatabaseConnection, Statement};
use thiserror::Error;

/// The error the schema sync can fail with.
#[derive(Debug, Error)]
pub enum SchemaSyncError {
    #[error("failed reading the contract of the models: {0}")]
    Contract(#[from] craft_contracts::ContractError),
    #[error("failed applying the schema: {0}")]
    Db(#[from] sea_orm::DbErr),
    #[error("unsafe table identifier: {0}")]
    UnsafeIdentifier(String),
}

/// What the schema sync did.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SchemaSyncReport {
    /// The models that were synced.
    pub models_synced: usize,
    /// The tables that were created.
    pub tables_created: usize,
    /// The columns that were added to tables that already existed.
    pub columns_added: usize,
}

/// The record metadata columns the local-first sync protocol declares.
///
/// Every record carries them, so a later pull can tell which mutation last
/// touched it and which node produced it.
const SYNC_METADATA_COLUMNS: &[(&str, &str)] = &[
    ("sync_hlc", "TEXT NOT NULL DEFAULT ''"),
    ("sync_rev", "INTEGER NOT NULL DEFAULT 1"),
    ("sync_deleted_at", "TEXT"),
    ("sync_device_id", "TEXT NOT NULL DEFAULT 'server'"),
];

/// How long the server waits for the lock of the database.
///
/// The core server and the data plane open the same workspace file, and
/// they start at the same time — so the lock of the write is held by
/// one of them while the other changes the shape of the database.
///
/// The wait was not set — so the second one was told that the database
/// was locked, and the server refused to start. The wait is the same
/// the data plane gives: ten seconds.
const BUSY_TIMEOUT_MS: u64 = 10_000;

/// How many times a statement is asked again when the lock of the
/// database is held by another process.
const LOCK_ATTEMPTS: u32 = 20;

/// The wait between the attempts, in milliseconds.
///
/// It grows a little every time — so two processes that wait for the
/// lock do not try at the same moment for ever.
const LOCK_WAIT_MS: u64 = 250;

/// The wait of the lock of the database.
///
/// It is set before anything else — so the statements that follow wait
/// for the other process instead of failing.
pub async fn set_busy_timeout(db: &DatabaseConnection) -> Result<(), SchemaSyncError> {
    db.execute(Statement::from_string(
        db.get_database_backend(),
        format!("PRAGMA busy_timeout = {BUSY_TIMEOUT_MS}"),
    ))
    .await?;
    Ok(())
}

/// Whether a failure is the lock of the database being held by another
/// process.
///
/// It is not a failure of the work — it is the other process doing its
/// work. So it is waited for, and not given up on.
fn is_locked(message: &str) -> bool {
    let lower = message.to_lowercase();
    lower.contains("database is locked") || lower.contains("database table is locked")
}

/// Checks that a name may be used as a table or a column.
///
/// The rule is the one the data plane applies, so a name that is refused
/// there is refused here as well.
fn safe_identifier(value: &str) -> Result<&str, SchemaSyncError> {
    let mut chars = value.chars();
    let valid = match chars.next() {
        Some(first) if first.is_ascii_lowercase() => {
            chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
        }
        _ => false,
    };
    if valid {
        Ok(value)
    } else {
        Err(SchemaSyncError::UnsafeIdentifier(value.to_string()))
    }
}

/// The SQL type of a column.
fn sql_type_for_field(field: &ModelFieldContract) -> &'static str {
    match field.field_type.as_str() {
        "integer" | "boolean" => "INTEGER",
        _ => "TEXT",
    }
}

/// The default value of a column, as it is written in the statement.
fn sql_default_literal(field: &ModelFieldContract) -> String {
    match field.default.as_ref() {
        Some(serde_json::Value::Number(n)) => {
            if field.field_type == "boolean" {
                if n.as_i64().unwrap_or(0) != 0 {
                    "DEFAULT 1".to_string()
                } else {
                    "DEFAULT 0".to_string()
                }
            } else {
                format!("DEFAULT {}", n.as_i64().unwrap_or(0))
            }
        }
        Some(serde_json::Value::Bool(b)) => {
            if *b {
                "DEFAULT 1".to_string()
            } else {
                "DEFAULT 0".to_string()
            }
        }
        Some(serde_json::Value::String(s)) => {
            format!("DEFAULT '{}'", s.replace('\'', "''"))
        }
        _ => "DEFAULT ''".to_string(),
    }
}

/// The columns of a table, in the order they are declared.
/// The key of the table of a model.
///
/// The identifier of a record is only unique inside its workspace. It used
/// to be the key of the table on its own, so two workspaces could not hold
/// a record of the same identifier — and the second one was refused when
/// it was written.
fn primary_key(model: &ModelContract) -> &'static str {
    if model.workspace_scoped {
        "PRIMARY KEY (\"id\", \"workspace_id\")"
    } else {
        "PRIMARY KEY (\"id\")"
    }
}

fn column_definitions(model: &ModelContract) -> Result<Vec<String>, SchemaSyncError> {
    // The identifier of a record is only unique inside its workspace.
    //
    // It used to be the key of the table on its own, so two workspaces
    // could not hold a record of the same identifier — and the second one
    // was refused when it was written. The key of the table is the
    // identifier and the workspace together.
    let mut defs = vec!["\"id\" TEXT NOT NULL".to_string()];
    if model.workspace_scoped {
        defs.push("\"workspace_id\" TEXT NOT NULL".to_string());
    }
    for (name, field) in &model.fields {
        let safe = safe_identifier(name)?;
        defs.push(format!(
            "\"{safe}\" {} NOT NULL {}",
            sql_type_for_field(field),
            sql_default_literal(field)
        ));
    }
    defs.push("\"created_at\" TEXT NOT NULL".to_string());
    defs.push("\"updated_at\" TEXT NOT NULL".to_string());
    for (name, sql_type) in SYNC_METADATA_COLUMNS {
        let safe = safe_identifier(name)?;
        defs.push(format!("\"{safe}\" {sql_type}"));
    }
    Ok(defs)
}

/// Whether a table is there.
///
/// The columns of a table that is not there cannot be read — SQLite
/// answers with an error, and not with an empty answer.
async fn table_exists(db: &DatabaseConnection, table: &str) -> Result<bool, SchemaSyncError> {
    let query = format!(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = '{}'",
        table.replace('\'', "''")
    );
    let rows = db
        .query_all(Statement::from_string(db.get_database_backend(), query))
        .await?;
    Ok(!rows.is_empty())
}

/// The names of the columns a table already has.
async fn existing_columns(
    db: &DatabaseConnection,
    table: &str,
) -> Result<Vec<String>, SchemaSyncError> {
    let query = format!("PRAGMA table_info(\"{table}\")");
    let rows = db
        .query_all(Statement::from_string(db.get_database_backend(), query))
        .await?;
    let mut names = Vec::new();
    for row in rows {
        // PRAGMA table_info returns (cid, name, type, notnull, dflt_value, pk).
        // The name is the second column.
        if let Ok(Some(name)) = row.try_get_by::<Option<String>, _>(1) {
            names.push(name);
        }
    }
    Ok(names)
}

/// Runs a statement, and waits for the lock when another process holds
/// it.
///
/// The lock of the database is held by the other process while it does
/// its work — and the wait of the database itself is the wait — so the
/// statement is asked again, and it runs as soon as the other process
/// is done.
///
/// It used to fail at once — so the core server refused to start when
/// the data plane was changing the shape of the database at the same
/// time, which is what the compose file has them do.
async fn execute_with_wait(db: &DatabaseConnection, sql: &str) -> Result<(), SchemaSyncError> {
    let mut last_error: Option<SchemaSyncError> = None;

    for attempt in 0..LOCK_ATTEMPTS {
        let statement = Statement::from_string(db.get_database_backend(), sql.to_string());
        match db.execute(statement).await {
            Ok(_) => return Ok(()),
            Err(err) => {
                if !is_locked(&err.to_string()) {
                    return Err(SchemaSyncError::Db(err));
                }
                last_error = Some(SchemaSyncError::Db(err));
                // The wait grows a little every time, so the two
                // processes do not try at the same moment for ever.
                tokio::time::sleep(std::time::Duration::from_millis(
                    LOCK_WAIT_MS * u64::from(attempt + 1),
                ))
                .await;
            }
        }
    }

    Err(last_error.unwrap_or_else(|| {
        SchemaSyncError::Db(sea_orm::DbErr::Custom(
            "the lock of the database was held for too long".to_string(),
        ))
    }))
}

/// Adds a column when the table is there and the column is not.
///
/// The check is what makes it safe against a database of any age — the
/// schema asks for the shape it wants, and the shape it finds decides
/// what it does.
///
/// And the addition itself is safe against another process that adds the
/// same column at the same moment. The core server and the data plane
/// open the same workspace file, and they start at the same time — so
/// one of them may find the column already there, and its answer would
/// be that the column is a duplicate, and the server would refuse to
/// start.
async fn add_column_if_missing(
    db: &DatabaseConnection,
    table: &str,
    column: &str,
    definition: &str,
) -> Result<bool, SchemaSyncError> {
    // A table that is not there is left alone.
    //
    // The columns of a table that is not there cannot be read — SQLite
    // answers with an error, and not with an empty answer. So the table
    // is asked about first.
    if !table_exists(db, table).await? {
        return Ok(false);
    }

    let existing = existing_columns(db, table).await?;
    if existing.iter().any(|name| name == column) {
        return Ok(false);
    }

    let sql = format!("ALTER TABLE \"{table}\" ADD COLUMN \"{column}\" {definition}");

    match db
        .execute(Statement::from_string(
            db.get_database_backend(),
            sql.clone(),
        ))
        .await
    {
        Ok(_) => Ok(true),
        Err(err) => {
            let message = err.to_string();
            // Another process added the column between the check and the
            // addition — so the column is there, which is what was
            // wanted, and the failure is not a failure.
            if message.to_lowercase().contains("duplicate column name") {
                let now = existing_columns(db, table).await?;
                if !now.iter().any(|name| name == column) {
                    return Err(SchemaSyncError::Db(err));
                }
                return Ok(false);
            }
            // The lock of the database was held by the other process —
            // so the addition is asked again, and it waits for the lock.
            if is_locked(&message) {
                match execute_with_wait(db, &sql).await {
                    Ok(()) => return Ok(true),
                    Err(second) => {
                        if second
                            .to_string()
                            .to_lowercase()
                            .contains("duplicate column name")
                        {
                            return Ok(false);
                        }
                        return Err(second);
                    }
                }
            }
            Err(SchemaSyncError::Db(err))
        }
    }
}

/// Creates the schema of every model the contract holds.
pub async fn sync_declarative_models(
    db: &DatabaseConnection,
) -> Result<SchemaSyncReport, SchemaSyncError> {
    let contract = load_models_contract()?;

    db.execute(Statement::from_string(
        db.get_database_backend(),
        "CREATE TABLE IF NOT EXISTS _craft_orm_models (
            model_name TEXT PRIMARY KEY,
            table_name TEXT NOT NULL,
            field_count INTEGER NOT NULL,
            synced_at TEXT NOT NULL
        )"
        .to_string(),
    ))
    .await?;

    let mut report = SchemaSyncReport::default();

    for model in &contract.models {
        report.models_synced += 1;
        let table = safe_identifier(&model.table_name)?;
        let existing = existing_columns(db, table).await?;

        if existing.is_empty() {
            let defs = column_definitions(model)?;
            execute_with_wait(
                db,
                &format!(
                    "CREATE TABLE IF NOT EXISTS \"{table}\" ({}, {})",
                    defs.join(", "),
                    primary_key(model)
                ),
            )
            .await?;
            if model.workspace_scoped {
                execute_with_wait(
                    db,
                    &format!("CREATE INDEX IF NOT EXISTS \"idx_{table}_ws\" ON \"{table}\" (\"workspace_id\")"),
                )
                .await?;
            }
            report.tables_created += 1;
        } else {
            let existing_names: std::collections::HashSet<String> =
                existing.iter().cloned().collect();
            for (name, field) in &model.fields {
                let safe = safe_identifier(name)?;
                if existing_names.contains(safe) {
                    continue;
                }
                let definition = format!(
                    "{} NOT NULL {}",
                    sql_type_for_field(field),
                    sql_default_literal(field)
                );
                if add_column_if_missing(db, table, safe, &definition).await? {
                    report.columns_added += 1;
                }
            }
            for (name, sql_type) in SYNC_METADATA_COLUMNS {
                let safe = safe_identifier(name)?;
                if existing_names.contains(safe) {
                    continue;
                }
                if add_column_if_missing(db, table, safe, sql_type).await? {
                    report.columns_added += 1;
                }
            }
        }

        db.execute(Statement::from_string(
            db.get_database_backend(),
            format!(
                "INSERT OR REPLACE INTO _craft_orm_models (model_name, table_name, field_count, synced_at) VALUES ('{}', '{}', {}, datetime('now'))",
                model.name.replace('\'', "''"),
                table,
                model.fields.len()
            ),
        ))
        .await?;
    }

    Ok(report)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    #[test]
    fn refuses_a_name_that_is_not_safe() {
        assert!(safe_identifier("craft_workspaces").is_ok());
        assert!(safe_identifier("craft.workspace").is_err());
        assert!(safe_identifier("CraftWorkspaces").is_err());
        assert!(safe_identifier("2fast").is_err());
        assert!(safe_identifier("drop table").is_err());
    }

    #[test]
    fn a_column_carries_the_type_of_its_field() {
        let contract = load_models_contract().expect("the contract is readable");
        let model = craft_contracts::find_model_contract(contract, "craft.workspace")
            .expect("the workspace model is in the contract");

        let defs = column_definitions(model).expect("the columns are safe");
        assert!(defs.iter().any(|d| d.contains("\"id\" TEXT NOT NULL")));
        assert!(defs
            .iter()
            .any(|d| d.contains("\"created_at\" TEXT NOT NULL")));
        assert!(defs.iter().any(|d| d.contains("\"sync_hlc\"")));
        assert!(
            defs.iter().any(|d| d.contains("INTEGER")),
            "a numeric column is an integer"
        );
    }
}

#[cfg(test)]
mod integration_tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;
    use sea_orm::Database;

    /// The schema is created from the contract, so a table exists for every
    /// model the workspace keeps.
    #[tokio::test]
    async fn a_column_that_another_process_added_is_not_a_failure() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");

        connection
            .execute(Statement::from_string(
                connection.get_database_backend(),
                "CREATE TABLE probe_shared (id TEXT PRIMARY KEY)".to_string(),
            ))
            .await
            .expect("the table is created");

        // The column is added.
        let added = add_column_if_missing(&connection, "probe_shared", "extra", "TEXT")
            .await
            .expect("the column is added");
        assert!(added, "the column was added");

        // And it is added again — and the answer is that it is already
        // there, and not a failure.
        //
        // The core server and the data plane open the same workspace
        // file, and they start at the same time — so one of them may
        // find the column already there, and its answer was "duplicate
        // column name", and the server refused to start.
        let again = add_column_if_missing(&connection, "probe_shared", "extra", "TEXT")
            .await
            .expect("a column that is already there is not a failure");
        assert!(
            !again,
            "the column was already there, and nothing was added"
        );

        // And a table that is not there is left alone.
        let missing = add_column_if_missing(&connection, "probe_absent", "extra", "TEXT")
            .await
            .expect("a table that is not there is left alone");
        assert!(!missing, "there was nothing to add to");
    }

    #[tokio::test]
    async fn creates_a_table_for_every_model() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");

        let report = sync_declarative_models(&connection)
            .await
            .expect("the schema is created");

        let contract = load_models_contract().expect("the contract is readable");
        assert_eq!(report.models_synced, contract.models.len());
        assert_eq!(report.tables_created, contract.models.len());
        assert_eq!(
            report.columns_added, 0,
            "a fresh database has no column to add"
        );

        // The workspace table exists with the columns the contract declares.
        let columns = existing_columns(&connection, "craft_workspaces")
            .await
            .expect("the columns are readable");
        assert!(columns.iter().any(|c| c == "id"));
        assert!(columns.iter().any(|c| c == "created_at"));
        assert!(columns.iter().any(|c| c == "sync_hlc"));

        // A table that is scoped to a workspace carries the scope column.
        let scoped = existing_columns(&connection, "craft_work_items")
            .await
            .expect("the columns are readable");
        assert!(
            scoped.iter().any(|c| c == "workspace_id"),
            "a scoped model carries the scope column"
        );
    }

    /// The identifier of a record is only unique inside its workspace.
    ///
    /// It used to be the key of the table on its own, so two workspaces
    /// could not hold a record of the same identifier — and the second one
    /// was refused when it was written.
    #[tokio::test]
    async fn the_key_of_a_record_is_the_identifier_and_the_workspace() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");

        let contract = load_models_contract().expect("the contract is readable");
        let scoped = contract
            .models
            .iter()
            .find(|m| m.workspace_scoped)
            .expect("the contract holds a scoped model");
        let defs = column_definitions(scoped).expect("the columns are safe");
        let key = primary_key(scoped);
        assert_eq!(
            key, "PRIMARY KEY (\"id\", \"workspace_id\")",
            "the key of a scoped model holds the workspace"
        );
        assert!(
            defs.iter()
                .any(|d| d.contains("\"workspace_id\" TEXT NOT NULL")),
            "the scope column is there"
        );

        let unscoped = contract
            .models
            .iter()
            .find(|m| !m.workspace_scoped)
            .expect("the contract holds a model that belongs to no workspace");
        assert_eq!(
            primary_key(unscoped),
            "PRIMARY KEY (\"id\")",
            "a model that belongs to no workspace keeps the identifier alone"
        );
    }

    /// Running the sync twice changes nothing the second time.
    #[tokio::test]
    async fn running_it_twice_changes_nothing() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");

        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let second = sync_declarative_models(&connection)
            .await
            .expect("the schema is created again");

        assert_eq!(second.tables_created, 0, "no table is created twice");
        assert_eq!(second.columns_added, 0, "no column is added twice");
    }
}
