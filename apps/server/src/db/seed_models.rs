//! The records the core server starts the workspace with.
//!
//! The core server wrote only the demo operators, so every list it served
//! was empty while the data plane answered with the records of the
//! workspace. The seeds live in the contract of the add-ons now, so both
//! servers start with the same records.
//!
//! A seed never overwrites what a person changed and never stops the
//! server from starting: a record that is already there is left alone, and
//! a record that does not fit its model is skipped.

use crate::db::orm::{OrmEngine, OrmError};
use craft_contracts::load_addons_contract;
use sea_orm::DatabaseConnection;
use serde_json::{Map, Value};

/// What the seeding did.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SeedReport {
    /// The batches that were written.
    pub batches_written: usize,
    /// The records that were written.
    pub records_written: usize,
    /// The batches that were left alone because the workspace already held
    /// records of that model.
    pub batches_skipped: usize,
    /// The records that were left alone because they were already there.
    pub records_skipped: usize,
    /// The records that did not fit their model and were skipped.
    pub records_refused: usize,
}

/// Writes the records the workspace starts with.
///
/// The batches are counted per batch, in the workspace they are seeded into,
/// so a model whose first batch is already there is not seeded a second
/// time — which would fail on the record that is already there and stop the
/// server from starting.
pub async fn seed_model_records(engine: &OrmEngine) -> Result<SeedReport, OrmError> {
    let contract = load_addons_contract()?;
    let mut report = SeedReport::default();

    for addon in &contract.addons {
        for batch in &addon.seeds {
            // A batch of a model the contract does not hold is skipped,
            // rather than stopping the server from starting.
            let Ok(model) = OrmEngine::<DatabaseConnection>::model(&batch.model) else {
                report.batches_skipped += 1;
                continue;
            };

            let workspace_id = batch.workspace_id.trim();
            let workspace = if workspace_id.is_empty() {
                None
            } else {
                Some(workspace_id)
            };

            // The batch is counted in the workspace it is seeded into.
            let already_seeded = if model.workspace_scoped {
                match workspace {
                    Some(ws) => engine.count(&batch.model, Some(ws)).await.unwrap_or(0) > 0,
                    None => true,
                }
            } else {
                engine.count(&batch.model, None).await.unwrap_or(0) > 0
            };
            if already_seeded {
                report.batches_skipped += 1;
                continue;
            }

            report.batches_written += 1;

            for record in &batch.records {
                let id = record
                    .get("id")
                    .and_then(Value::as_str)
                    .map(str::trim)
                    .filter(|value| !value.is_empty());

                // A record that is already there is left alone, so a seed
                // that runs on every start never overwrites what a person
                // changed.
                if let Some(id) = id {
                    if engine
                        .read(&batch.model, id, workspace)
                        .await
                        .ok()
                        .flatten()
                        .is_some()
                    {
                        report.records_skipped += 1;
                        continue;
                    }
                }

                match engine
                    .create(&batch.model, &Value::Object(record.clone()), workspace)
                    .await
                {
                    Ok(_) => report.records_written += 1,
                    // A record that does not fit its model is skipped, so it
                    // never stops the server from starting.
                    Err(_) => report.records_refused += 1,
                }
            }
        }
    }

    Ok(report)
}

/// The records of a seed, as the payload the engine writes.
#[must_use]
pub fn seed_payload(record: &Map<String, Value>) -> Value {
    Value::Object(record.clone())
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;
    use crate::db::orm::OrmSearchOptions;
    use crate::db::schema_sync::sync_declarative_models;
    use sea_orm::Database;

    /// The core server starts with the records of the workspace.
    ///
    /// It used to write only the demo operators, so every list it served
    /// was empty while the data plane answered with the records of the
    /// workspace.
    #[tokio::test]
    async fn writes_the_records_the_workspace_starts_with() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        let report = seed_model_records(&engine)
            .await
            .expect("the records are written");
        assert!(report.batches_written > 100, "the batches are written");
        assert!(report.records_written > 300, "the records are written");

        // The workspaces of the workspace are there.
        let workspaces = engine
            .search("craft.workspace", &OrmSearchOptions::default())
            .await
            .expect("the workspaces are readable");
        assert_eq!(workspaces.len(), 2, "the two workspaces are there");

        // And the work items of the studio.
        let work_items = engine
            .count("craft.work_item", Some("ws-studio-zero"))
            .await
            .expect("the count is taken");
        assert!(work_items > 0, "the work items of the studio are there");
    }

    /// A seed that runs again changes nothing.
    ///
    /// The seed runs on every start, so a record that a person changed has
    /// to survive it, and the server has to keep starting.
    #[tokio::test]
    async fn a_seed_that_runs_again_changes_nothing() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        seed_model_records(&engine)
            .await
            .expect("the records are written");
        let second = seed_model_records(&engine)
            .await
            .expect("the records are written again");

        assert_eq!(second.records_written, 0, "nothing is written twice");
        assert_eq!(second.batches_written, 0, "no batch is written twice");

        let workspaces = engine
            .search("craft.workspace", &OrmSearchOptions::default())
            .await
            .expect("the workspaces are readable");
        assert_eq!(workspaces.len(), 2, "the two workspaces are still there");
    }
}
