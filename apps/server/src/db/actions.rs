//! The declarative actions of the workspace.
//!
//! A model declares the actions it offers, and the engine carries them out:
//! advancing a record to its next stage, resolving it, flipping a flag or
//! raising a measure. The actions a world declares are the actions its
//! records carry, so the server answers with the same effect the data plane
//! produces.

use crate::db::orm::{CraftConnection, OrmEngine, OrmError};
use sea_orm::{DatabaseConnection, TransactionTrait};
use serde_json::{json, Value};
use thiserror::Error;

/// The error an action can fail with.
#[derive(Debug, Error)]
pub enum ActionError {
    #[error("the action could not be carried out: {0}")]
    Orm(#[from] OrmError),
    #[error("action \"{0}\" is not supported on model \"{1}\".")]
    Unsupported(String, String),
    #[error("{0}")]
    Message(String),
}

/// The record an action works on.
struct ActionContext {
    record: serde_json::Map<String, Value>,
}

/// The field a record is advanced by.
///
/// The field is the one that carries the life of the record: a selection
/// that holds more than one value. The names are looked at first, because a
/// model may declare more than one selection and only one of them is the
/// stage.
///
/// The fields are read in the order they are declared, the way the data
/// plane reads them. They used to be read in the alphabetical order, so the
/// stage of a record was a different field on the two planes: the workspace
/// setting advanced the language of the interface instead of the stage of
/// the expansion.
fn stage_field(model: &craft_contracts::ModelContract) -> Option<String> {
    const STAGE_NAMES: [&str; 4] = ["stage", "status", "phase", "pipeline"];

    for name in STAGE_NAMES {
        if let Some(def) = model.fields.get(name) {
            if def.field_type == "selection" && def.options.len() > 1 {
                return Some((*name).to_string());
            }
        }
    }

    // A model that names its stage in another way still has one: the first
    // selection that holds more than one value.
    model
        .ordered_fields()
        .into_iter()
        .find(|(_, def)| def.field_type == "selection" && def.options.len() > 1)
        .map(|(name, _)| name.clone())
}

/// The smallest step a metric may be raised by.
///
/// It is the same bound the data plane gives a field of a number — so
/// the two planes hold to the same one.
const MINIMUM_METRIC_STEP: i64 = -1_000_000_000;

/// The largest step a metric may be raised by.
///
/// It is the same bound the data plane gives a field of a number — so
/// the two planes hold to the same one.
const MAXIMUM_METRIC_STEP: i64 = 1_000_000_000;

/// The field a record is closed by.
///
/// It is a field of its own, because a record is closed by the field that
/// names its state — which is not always the field it is advanced by. The
/// data plane reads it the same way, so a record is closed on the same
/// field on both planes.
fn resolved_field(model: &craft_contracts::ModelContract) -> Option<String> {
    const RESOLVED_NAMES: [&str; 3] = ["status", "state", "stage"];

    for name in RESOLVED_NAMES {
        if let Some(def) = model.fields.get(name) {
            if def.field_type == "selection" && !def.options.is_empty() {
                return Some((*name).to_string());
            }
        }
    }

    None
}

/// The values the stage of a model can hold.
fn stage_options(model: &craft_contracts::ModelContract, field: &str) -> Vec<String> {
    match model.fields.get(field) {
        Some(def) => def.options.iter().map(|o| o.value.clone()).collect(),
        None => Vec::new(),
    }
}

/// The answer of an action that changed a record.
fn answer(
    model_name: &str,
    id: &str,
    action: &str,
    record: &serde_json::Map<String, Value>,
) -> Value {
    json!({
        "model": model_name,
        "id": id,
        "action": action,
        "record": record,
    })
}

/// Runs a declarative action on a record.
///
/// The action is looked up in the model the contract records, so an action
/// that was never declared is refused rather than carried out.
pub async fn run_declarative_action(
    engine: &OrmEngine,
    model_name: &str,
    id: &str,
    action: &str,
    params: &Value,
    workspace_id: Option<&str>,
) -> Result<Value, ActionError> {
    let model = OrmEngine::<DatabaseConnection>::model(model_name)?;
    let record = engine
        .read(model_name, id, workspace_id)
        .await?
        .ok_or_else(|| ActionError::Unsupported(action.to_string(), model_name.to_string()))?;

    let context = ActionContext {
        record: record.clone(),
    };

    // The change of the record and the event that records it are written
    // together.
    //
    // They used to be written one after the other — so an event that
    // could not be written left the record changed and the caller told
    // the action had failed. So the caller tried it again, and the record
    // moved twice: a stage that was advanced went two stages on, and a
    // stage that was closed was closed again.
    //
    // So the action is carried out in a transaction, and the change is
    // undone with the event when the event cannot be written.
    let transaction = engine
        .connection()
        .begin()
        .await
        .map_err(|err| ActionError::Message(format!("The action could not be begun: {err}")))?;
    let outcome = {
        let engine = OrmEngine::over(&transaction);
        let result = match action {
            "advance_stage" => advance_stage(&engine, &model, id, &context, workspace_id).await,
            "mark_resolved" => mark_resolved(&engine, &model, id, &context, workspace_id).await,
            "toggle_flag" => toggle_flag(&engine, &model, id, &context, workspace_id).await,
            "bump_metric" => bump_metric(&engine, &model, id, &context, workspace_id, params).await,
            _ => Err(ActionError::Unsupported(
                action.to_string(),
                model_name.to_string(),
            )),
        };
        match result {
            Ok(value) => {
                transaction.commit().await.map_err(|err| {
                    ActionError::Message(format!("The action could not be committed: {err}"))
                })?;
                Ok(value)
            }
            Err(err) => {
                // The change is undone with the event.
                let _ = transaction.rollback().await;
                Err(err)
            }
        }
    };
    outcome
}

/// Moves a record to the stage that follows the one it is in.
async fn advance_stage<C: CraftConnection>(
    engine: &OrmEngine<C>,
    model: &craft_contracts::ModelContract,
    id: &str,
    context: &ActionContext,
    workspace_id: Option<&str>,
) -> Result<Value, ActionError> {
    let model_name = model.name.as_str();
    let Some(field) = stage_field(model) else {
        return Err(ActionError::Unsupported(
            "advance_stage".to_string(),
            model_name.to_string(),
        ));
    };
    let options = stage_options(model, &field);
    if options.is_empty() {
        return Err(ActionError::Unsupported(
            "advance_stage".to_string(),
            model_name.to_string(),
        ));
    }

    let current = context
        .record
        .get(&field)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let index = options.iter().position(|o| o == &current).unwrap_or(0);
    let next = options[(index + 1) % options.len()].clone();

    let updated = engine
        .write(
            model_name,
            id,
            &json!({ field.clone(): next.clone() }),
            workspace_id,
        )
        .await?
        .ok_or_else(|| {
            ActionError::Unsupported("advance_stage".to_string(), model_name.to_string())
        })?;

    // The move is recorded as an event on the Nexus, so the other worlds can
    // see that it happened.
    //
    // A failure of the record is reported, because the action says it was
    // recorded as an event and nothing was.
    record_nexus_move(engine, context, model_name, &next, workspace_id).await?;

    Ok(answer(model_name, id, "advance_stage", &updated))
}

/// Records the move of a record as an event on the Nexus.
async fn record_nexus_move<C: CraftConnection>(
    engine: &OrmEngine<C>,
    context: &ActionContext,
    model_name: &str,
    stage: &str,
    workspace_id: Option<&str>,
) -> Result<(), ActionError> {
    let from = context
        .record
        .get("from_world_slug")
        .and_then(Value::as_str)
        .unwrap_or("headquarters")
        .to_string();
    let to = context
        .record
        .get("to_world_slug")
        .and_then(Value::as_str)
        .unwrap_or("headquarters")
        .to_string();

    engine
        .create(
            "craft.nexus_event",
            &json!({
                "workspace_id": workspace_id.unwrap_or("ws-studio-zero"),
                "from_world_slug": from,
                "to_world_slug": to,
                "workflow_code": "A",
                "event_type": format!("{model_name}.stage_advanced"),
                "summary": format!("A record moved to {stage}"),
            }),
            workspace_id,
        )
        .await
        .map(|_| ())
        .map_err(|err| {
            ActionError::Message(format!("The move was not recorded on the Nexus: {err}"))
        })
}

/// Closes a record by moving it to the last stage it can hold.
async fn mark_resolved<C: CraftConnection>(
    engine: &OrmEngine<C>,
    model: &craft_contracts::ModelContract,
    id: &str,
    _context: &ActionContext,
    workspace_id: Option<&str>,
) -> Result<Value, ActionError> {
    let model_name = model.name.as_str();
    let Some(field) = resolved_field(model) else {
        return Err(ActionError::Unsupported(
            "mark_resolved".to_string(),
            model_name.to_string(),
        ));
    };
    let options = stage_options(model, &field);
    let Some(last) = options.last().cloned() else {
        return Err(ActionError::Unsupported(
            "mark_resolved".to_string(),
            model_name.to_string(),
        ));
    };

    let updated = engine
        .write(
            model_name,
            id,
            &json!({ field.clone(): last }),
            workspace_id,
        )
        .await?
        .ok_or_else(|| {
            ActionError::Unsupported("mark_resolved".to_string(), model_name.to_string())
        })?;

    Ok(answer(model_name, id, "mark_resolved", &updated))
}

/// Flips a flag of a record.
async fn toggle_flag<C: CraftConnection>(
    engine: &OrmEngine<C>,
    model: &craft_contracts::ModelContract,
    id: &str,
    context: &ActionContext,
    workspace_id: Option<&str>,
) -> Result<Value, ActionError> {
    let model_name = model.name.as_str();
    // The fields are read in the order they are declared, the way the data
    // plane reads them.
    let Some(field) = model
        .ordered_fields()
        .into_iter()
        .find(|(_, def)| def.field_type == "boolean")
        .map(|(name, _)| name.clone())
    else {
        return Err(ActionError::Unsupported(
            "toggle_flag".to_string(),
            model_name.to_string(),
        ));
    };

    let current = context
        .record
        .get(&field)
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let updated = engine
        .write(
            model_name,
            id,
            &json!({ field.clone(): !current }),
            workspace_id,
        )
        .await?
        .ok_or_else(|| {
            ActionError::Unsupported("toggle_flag".to_string(), model_name.to_string())
        })?;

    Ok(answer(model_name, id, "toggle_flag", &updated))
}

/// Raises a measure of a record.
async fn bump_metric<C: CraftConnection>(
    engine: &OrmEngine<C>,
    model: &craft_contracts::ModelContract,
    id: &str,
    context: &ActionContext,
    workspace_id: Option<&str>,
    params: &Value,
) -> Result<Value, ActionError> {
    let model_name = model.name.as_str();
    // The fields are read in the order they are declared, the way the data
    // plane reads them.
    let Some((field, _)) = model
        .ordered_fields()
        .into_iter()
        .find(|(_, def)| def.field_type == "integer")
    else {
        return Err(ActionError::Unsupported(
            "bump_metric".to_string(),
            model_name.to_string(),
        ));
    };
    let field = field.clone();
    // The step of a metric is a number the caller gave, and it is
    // checked before it is added.
    //
    // It used to be added as it was — so a step of the largest number
    // the language holds made the sum overflow, and the handler
    // panicked. The server stayed up and answered every request with a
    // server error, and the panic was in the log of the server.
    let by = params.get("by").and_then(Value::as_i64).unwrap_or(1);
    if !(MINIMUM_METRIC_STEP..=MAXIMUM_METRIC_STEP).contains(&by) {
        return Err(ActionError::Message(format!(
            "The step of a metric has to be between {MINIMUM_METRIC_STEP} and {MAXIMUM_METRIC_STEP}."
        )));
    }
    let current = context
        .record
        .get(&field)
        .and_then(Value::as_i64)
        .unwrap_or(0);

    // And the sum is checked too — so a metric that is already at the
    // edge does not overflow when it is raised.
    let next = current.checked_add(by).ok_or_else(|| {
        ActionError::Message(format!(
            "The metric \"{field}\" cannot be raised by {by} — it is already at the edge of what it holds."
        ))
    })?;

    let updated = engine
        .write(
            model_name,
            id,
            &json!({ field.clone(): next }),
            workspace_id,
        )
        .await?
        .ok_or_else(|| {
            ActionError::Unsupported("bump_metric".to_string(), model_name.to_string())
        })?;

    Ok(answer(model_name, id, "bump_metric", &updated))
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;
    use crate::db::schema_sync::sync_declarative_models;
    use craft_contracts::load_models_contract;
    use sea_orm::Database;

    /// The actions of a model are carried out on the record they name.
    #[tokio::test]
    async fn advances_a_record_to_the_stage_that_follows() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        let created = engine
            .create(
                "craft.work_item",
                &json!({
                    "title": "A task",
                    "destination_slug": "mission-yard",
                    "kind": "task",
                    "status": "open",
                    "priority": "normal",
                }),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is created");
        let id = created
            .get("id")
            .and_then(Value::as_str)
            .expect("the record has an identifier")
            .to_string();

        let before = created
            .get("status")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();

        let answer = run_declarative_action(
            &engine,
            "craft.work_item",
            &id,
            "advance_stage",
            &json!({}),
            Some("ws-studio-zero"),
        )
        .await
        .expect("the action is carried out");

        let after = answer
            .get("record")
            .and_then(|r| r.get("status"))
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        assert_ne!(after, before, "the record moved to another stage");
        assert_ne!(after, "", "the record landed on a stage that is named");
    }

    /// An action that the model does not declare is refused.
    #[tokio::test]
    async fn refuses_an_action_the_model_does_not_declare() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        let created = engine
            .create(
                "craft.work_item",
                &json!({
                    "title": "A task",
                    "destination_slug": "mission-yard",
                    "kind": "task",
                    "status": "open",
                    "priority": "normal",
                }),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is created");
        let id = created
            .get("id")
            .and_then(Value::as_str)
            .expect("the record has an identifier")
            .to_string();

        let result = run_declarative_action(
            &engine,
            "craft.work_item",
            &id,
            "self_destruct",
            &json!({}),
            Some("ws-studio-zero"),
        )
        .await;
        assert!(
            result.is_err(),
            "an action that was never declared is refused"
        );
    }

    /// The stage of a model is the selection field it declares.
    ///
    /// The fields are read in the order they are declared. They used to be
    /// read in the alphabetical order, so the workspace setting advanced
    /// the language of the interface instead of the stage of the
    /// expansion.
    #[test]
    fn the_stage_of_a_model_is_the_first_selection_it_declares() {
        let contract = load_models_contract().expect("the contract is readable");
        let model = craft_contracts::find_model_contract(contract, "craft.workspace_setting")
            .expect("the workspace setting model is in the contract");

        // The stage is the mode of the expansion, not the language of the
        // interface, which is declared after it.
        let field = stage_field(model).expect("the model declares a stage");
        assert_eq!(
            field, "progressive_mode",
            "the stage is the first selection that holds more than one value"
        );

        let options = stage_options(model, &field);
        assert_eq!(options.len(), 2, "the stage holds more than one value");
    }

    /// A record is closed by the field that names its state.
    #[test]
    fn a_record_is_closed_by_the_field_that_names_its_state() {
        let contract = load_models_contract().expect("the contract is readable");
        let model = craft_contracts::find_model_contract(contract, "craft.work_item")
            .expect("the work item model is in the contract");

        let field = resolved_field(model).expect("the model declares a state");
        assert_eq!(field, "status", "the state of a work item is its status");
    }

    /// The stage of a model is the selection field it declares.
    #[test]
    fn the_stage_of_a_model_is_its_selection_field() {
        let contract = load_models_contract().expect("the contract is readable");
        let model = craft_contracts::find_model_contract(contract, "craft.work_item")
            .expect("the work item model is in the contract");

        let field = stage_field(model).expect("the model declares a stage");
        assert_eq!(field, "status");
        let options = stage_options(model, &field);
        assert!(options.len() > 1, "the stage holds more than one value");
    }
}
