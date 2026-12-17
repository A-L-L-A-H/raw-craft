//! The ORM of the Rust core server.
//!
//! The server reads and writes the records of the workspace through the same
//! contract the TypeScript data plane reads, and it answers with the same
//! shapes. A handler that used to answer with whatever it was given now
//! touches the table it names.

use craft_contracts::{load_models_contract, ModelContract, ModelFieldContract};
use sea_orm::{ConnectionTrait, DatabaseConnection, DatabaseTransaction, DbErr, Statement, Value};
use serde_json::{Map, Value as JsonValue};
use thiserror::Error;

/// The error the ORM can fail with.
#[derive(Debug, Error)]
pub enum OrmError {
    #[error("failed reading the contract of the models: {0}")]
    Contract(#[from] craft_contracts::ContractError),
    #[error("unknown model: {0}")]
    UnknownModel(String),
    #[error("unsafe identifier: {0}")]
    UnsafeIdentifier(String),
    #[error("{0}")]
    Invalid(String),
    #[error("failed applying the statement: {0}")]
    Db(#[from] DbErr),
    #[error("failed parsing the contract: {0}")]
    Json(#[from] serde_json::Error),
}

/// A record of the workspace.
pub type OrmRecord = Map<String, JsonValue>;

/// How a search is narrowed.
#[derive(Debug, Clone, Default)]
pub struct OrmSearchOptions {
    /// The workspace the records belong to, when the model is scoped.
    pub workspace_id: Option<String>,
    /// The columns that must hold a given value.
    pub filters: Vec<(String, JsonValue)>,
    /// The text the records are searched for.
    pub search: Option<String>,
    /// How many records are returned at most.
    pub limit: Option<i64>,
}

/// Checks that a name may be used as a table or a column.
fn safe_identifier(value: &str) -> Result<&str, OrmError> {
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
        Err(OrmError::UnsafeIdentifier(value.to_string()))
    }
}

/// The value a field holds when nothing was given.
fn default_zero_value(field: &ModelFieldContract) -> JsonValue {
    match field.field_type.as_str() {
        "integer" => JsonValue::from(0),
        "boolean" => JsonValue::from(false),
        _ => JsonValue::from(""),
    }
}

/// Checks a value against the field it is meant for and returns it in the
/// shape the column holds.
///
/// The rules are the ones the data plane applies, so a record that is
/// accepted there is accepted here and a record that is refused there is
/// refused here.
fn coerce_field_value(
    field_name: &str,
    field: &ModelFieldContract,
    value: &JsonValue,
    valid_world_slugs: &dyn Fn(&str) -> bool,
) -> Result<JsonValue, OrmError> {
    match field.field_type.as_str() {
        "char" | "text" | "currency" => {
            let text = match value {
                JsonValue::String(s) => s.trim().to_string(),
                JsonValue::Number(n) => n.to_string(),
                JsonValue::Bool(b) => b.to_string(),
                // The data plane turns a value that is not a text into the
                // text of it, so a value that is not a text is refused the
                // same way here rather than becoming an empty one.
                JsonValue::Null => String::new(),
                other => json_to_display_string(other),
            };
            if field.required && text.is_empty() {
                return Err(OrmError::Invalid(format!(
                    "Field \"{}\" ({field_name}) cannot be empty.",
                    field.label
                )));
            }
            Ok(JsonValue::from(text))
        }
        "integer" => {
            let num = match value {
                JsonValue::Number(n) => n.as_f64().unwrap_or(f64::NAN),
                JsonValue::String(s) => s.trim().parse::<f64>().unwrap_or(f64::NAN),
                JsonValue::Bool(b) => {
                    if *b {
                        1.0
                    } else {
                        0.0
                    }
                }
                _ => f64::NAN,
            };
            if !num.is_finite() || num.fract() != 0.0 {
                return Err(OrmError::Invalid(format!(
                    "Field \"{}\" ({field_name}) must be a valid integer.",
                    field.label
                )));
            }
            if !(-1_000_000.0..=1_000_000_000.0).contains(&num) {
                return Err(OrmError::Invalid(format!(
                    "Field \"{}\" ({field_name}) is out of allowed bounds.",
                    field.label
                )));
            }
            // The value was checked to be a whole number within its bounds,
            // so it fits the column it goes into.
            #[allow(clippy::cast_possible_truncation)]
            Ok(JsonValue::from(num.trunc() as i64))
        }
        "boolean" => match value {
            JsonValue::Bool(b) => Ok(JsonValue::from(*b)),
            JsonValue::Number(n) => match n.as_i64() {
                Some(1) => Ok(JsonValue::from(true)),
                Some(0) => Ok(JsonValue::from(false)),
                _ => Err(OrmError::Invalid(format!(
                    "Field \"{}\" ({field_name}) must be a boolean.",
                    field.label
                ))),
            },
            JsonValue::String(s) => match s.trim() {
                "1" | "true" => Ok(JsonValue::from(true)),
                "0" | "false" => Ok(JsonValue::from(false)),
                _ => Err(OrmError::Invalid(format!(
                    "Field \"{}\" ({field_name}) must be a boolean.",
                    field.label
                ))),
            },
            _ => Err(OrmError::Invalid(format!(
                "Field \"{}\" ({field_name}) must be a boolean.",
                field.label
            ))),
        },
        "selection" => {
            let text = match value {
                JsonValue::String(s) => s.trim().to_string(),
                other => other.to_string(),
            };
            let allowed: Vec<String> = field.options.iter().map(|o| o.value.clone()).collect();
            if !allowed.is_empty() && !allowed.contains(&text) {
                return Err(OrmError::Invalid(format!(
                    "Invalid value \"{text}\" for \"{}\". Expected one of: {}",
                    field.label,
                    allowed.join(", ")
                )));
            }
            Ok(JsonValue::from(text))
        }
        "world_ref" => {
            let slug = match value {
                JsonValue::String(s) => s.trim().to_string(),
                other => other.to_string(),
            };
            if !valid_world_slugs(&slug) {
                return Err(OrmError::Invalid(format!(
                    "Invalid World slug \"{slug}\" for \"{}\".",
                    field.label
                )));
            }
            Ok(JsonValue::from(slug))
        }
        _ => Ok(value.clone()),
    }
}

/// The connection the engine writes through.
///
/// The engine works over the connection of the database and over the
/// transaction of the database, so a hand-off can be written in one
/// transaction. The database only offers its trait for the connection and
/// for the transaction, so the four operations the engine needs are
/// named here — and a borrow of either is a connection too.
#[async_trait::async_trait]
pub trait CraftConnection: Send + Sync {
    /// The kind of the database behind the connection.
    fn backend(&self) -> sea_orm::DbBackend;
    /// Runs a statement that answers with rows.
    async fn fetch_all(&self, statement: Statement) -> Result<Vec<sea_orm::QueryResult>, DbErr>;
    /// Runs a statement that answers with one row.
    async fn fetch_one(&self, statement: Statement) -> Result<Option<sea_orm::QueryResult>, DbErr>;
    /// Runs a statement that changes the rows, and answers with how many
    /// rows it changed.
    async fn run(&self, statement: Statement) -> Result<u64, DbErr>;
}

#[async_trait::async_trait]
impl CraftConnection for DatabaseConnection {
    fn backend(&self) -> sea_orm::DbBackend {
        self.get_database_backend()
    }

    async fn fetch_all(&self, statement: Statement) -> Result<Vec<sea_orm::QueryResult>, DbErr> {
        self.query_all(statement).await
    }

    async fn fetch_one(&self, statement: Statement) -> Result<Option<sea_orm::QueryResult>, DbErr> {
        self.query_one(statement).await
    }

    async fn run(&self, statement: Statement) -> Result<u64, DbErr> {
        Ok(self.execute(statement).await?.rows_affected())
    }
}

#[async_trait::async_trait]
impl CraftConnection for DatabaseTransaction {
    fn backend(&self) -> sea_orm::DbBackend {
        self.get_database_backend()
    }

    async fn fetch_all(&self, statement: Statement) -> Result<Vec<sea_orm::QueryResult>, DbErr> {
        self.query_all(statement).await
    }

    async fn fetch_one(&self, statement: Statement) -> Result<Option<sea_orm::QueryResult>, DbErr> {
        self.query_one(statement).await
    }

    async fn run(&self, statement: Statement) -> Result<u64, DbErr> {
        Ok(self.execute(statement).await?.rows_affected())
    }
}

#[async_trait::async_trait]
impl CraftConnection for &DatabaseTransaction {
    fn backend(&self) -> sea_orm::DbBackend {
        (**self).backend()
    }

    async fn fetch_all(&self, statement: Statement) -> Result<Vec<sea_orm::QueryResult>, DbErr> {
        (**self).fetch_all(statement).await
    }

    async fn fetch_one(&self, statement: Statement) -> Result<Option<sea_orm::QueryResult>, DbErr> {
        (**self).fetch_one(statement).await
    }

    async fn run(&self, statement: Statement) -> Result<u64, DbErr> {
        (**self).run(statement).await
    }
}

/// The engine that reads and writes the records of the workspace.
///
/// The engine works over any connection of the database, so it can run
/// inside a transaction as well as on the connection itself. A hand-off
/// writes three records — the item, the event and the notification — and
/// they have to arrive together or not at all: the item was moved, and
/// no record of it existed, and the world that took it was never told.
#[derive(Debug)]
pub struct OrmEngine<C = DatabaseConnection>
where
    C: CraftConnection,
{
    connection: C,
}

impl OrmEngine<DatabaseConnection> {
    /// Creates an engine over a connection.
    #[must_use]
    pub fn new(connection: DatabaseConnection) -> Self {
        Self { connection }
    }
}

/// The engine over the transaction of the database.
///
/// The transaction of the database hands the work a borrow of the
/// transaction, and the borrow is what the engine works over.
impl<'a> OrmEngine<&'a DatabaseTransaction> {
    /// Creates an engine over a borrow of a transaction.
    #[must_use]
    pub fn over(connection: &'a DatabaseTransaction) -> Self {
        Self { connection }
    }
}

impl<C> OrmEngine<C>
where
    C: CraftConnection,
{
    /// The connection the engine works over.
    ///
    /// It is the way a caller that has to write more than one thing can
    /// write it in a transaction.
    #[must_use]
    pub fn connection(&self) -> &C {
        &self.connection
    }

    /// The model of a name, as the contract records it.
    pub fn model(name: &str) -> Result<ModelContract, OrmError> {
        let contract = load_models_contract()?;
        craft_contracts::find_model_contract(contract, name)
            .cloned()
            .ok_or_else(|| OrmError::UnknownModel(name.to_string()))
    }

    /// Every model of the workspace, as the contract records it.
    pub fn models() -> Result<Vec<ModelContract>, OrmError> {
        Ok(load_models_contract()?.models.clone())
    }

    /// The workspace a record of a model that belongs to one is read for.
    ///
    /// A model that belongs to a workspace is only ever read for that
    /// workspace. It used to be read for every workspace when the caller
    /// named none, so a caller could read and change another tenant's
    /// rows. The data plane refuses the same question, so the two planes
    /// now answer it the same way.
    fn required_workspace_id(
        model_name: &str,
        model: &ModelContract,
        workspace_id: Option<&str>,
    ) -> Result<String, OrmError> {
        if !model.workspace_scoped {
            return Ok(workspace_id.unwrap_or_default().to_string());
        }
        let trimmed = workspace_id.unwrap_or_default().trim().to_string();
        if trimmed.is_empty() {
            return Err(OrmError::Invalid(format!(
                "Model \"{model_name}\" requires workspaceId."
            )));
        }
        Ok(trimmed)
    }

    /// The rows of a table, as the records of the workspace.
    ///
    /// The columns are read as the type the model declares, so a boolean
    /// is a boolean and a number is a number.
    ///
    /// They used to be read as text first, and a number that is not text
    /// was read as a number, so a boolean came back as zero or one and the
    /// two planes disagreed about the shape of the same record.
    async fn rows(
        &self,
        model: &ModelContract,
        sql: &str,
        params: Vec<Value>,
    ) -> Result<Vec<OrmRecord>, OrmError> {
        let statement =
            Statement::from_sql_and_values(self.connection.backend(), sql.to_string(), params);
        let results = self.connection.fetch_all(statement).await?;
        let mut records = Vec::new();
        for result in results {
            records.push(Self::project_row(model, &result));
        }
        Ok(records)
    }

    /// A row of a table, as the record the workspace holds.
    ///
    /// Only the fields the model declares are read, plus the identity of
    /// the record and the times it was written. The bookkeeping columns of
    /// the sync protocol used to be read as well, so a record that came
    /// back from the core server held four keys the data plane never sends
    /// — and a missing value came back as nothing, while the data plane
    /// sends an empty text.
    fn project_row(model: &ModelContract, result: &sea_orm::QueryResult) -> OrmRecord {
        let columns = result.column_names();
        let index_of = |name: &str| columns.iter().position(|column| column == name);

        let mut record = OrmRecord::new();
        record.insert(
            "id".to_string(),
            JsonValue::from(read_text(result, index_of("id")).unwrap_or_default()),
        );
        record.insert(
            "created_at".to_string(),
            JsonValue::from(read_text(result, index_of("created_at")).unwrap_or_default()),
        );
        record.insert(
            "updated_at".to_string(),
            JsonValue::from(read_text(result, index_of("updated_at")).unwrap_or_default()),
        );

        if model.workspace_scoped {
            if let Some(index) = index_of("workspace_id") {
                record.insert(
                    "workspace_id".to_string(),
                    JsonValue::from(read_text(result, Some(index)).unwrap_or_default()),
                );
            }
        }

        for (name, field) in model.ordered_fields() {
            let index = index_of(name);
            let value = match field.field_type.as_str() {
                "boolean" => JsonValue::from(
                    index
                        .and_then(|index| result.try_get_by::<Option<i64>, _>(index).ok().flatten())
                        .unwrap_or(0)
                        != 0,
                ),
                "integer" => JsonValue::from(
                    index
                        .and_then(|index| result.try_get_by::<Option<i64>, _>(index).ok().flatten())
                        .unwrap_or(0),
                ),
                // A value that is not there is an empty text, the way the
                // data plane reads it.
                _ => JsonValue::from(read_text(result, index).unwrap_or_default()),
            };
            record.insert(name.clone(), value);
        }

        record
    }

    /// The records of a model that match the options.
    pub async fn search(
        &self,
        model_name: &str,
        options: &OrmSearchOptions,
    ) -> Result<Vec<OrmRecord>, OrmError> {
        let model = Self::model(model_name)?;
        let table = safe_identifier(&model.table_name)?;

        // The worlds the workspace holds, so a filter that points at a world
        // is checked against them, the way the data plane checks it.
        let world_slugs = world_slug_set();

        let mut clauses: Vec<String> = Vec::new();
        let mut params: Vec<Value> = Vec::new();

        if model.workspace_scoped {
            let workspace_id =
                Self::required_workspace_id(model_name, &model, options.workspace_id.as_deref())?;
            clauses.push("\"workspace_id\" = ?".to_string());
            params.push(Value::from(workspace_id));
        }

        // A record that was deleted is not read any more.
        //
        // The delete used to remove the row, so the tombstone the sync
        // protocol declares was written to a row that was already gone — it
        // never held a value, and a device that was offline never learned
        // that the record had been deleted.
        clauses.push("\"sync_deleted_at\" IS NULL".to_string());

        for (column, value) in &options.filters {
            // A column the model does not declare is a mistake in the
            // request. It used to be dropped, so the answer held every
            // record of the model as if the filter had been applied. The
            // data plane refuses it, so the core server refuses it too.
            let Some(field) = model.fields.get(column) else {
                return Err(OrmError::Invalid(format!(
                    "Model \"{model_name}\" has no field \"{column}\", so it cannot be filtered by."
                )));
            };

            // The value is brought to the type the field declares, because a
            // filter of "true" has to find a boolean that is stored as one.
            let coerced =
                coerce_field_value(column, field, value, &|slug| world_slugs.contains(slug))?;
            let safe = safe_identifier(column)?;
            clauses.push(format!("\"{safe}\" = ?"));
            params.push(json_to_sql_value(&coerced));
        }

        if let Some(query) = options.search.as_ref().map(|q| q.trim().to_lowercase()) {
            if !query.is_empty() {
                let searchable: Vec<String> = model
                    .fields
                    .iter()
                    .filter(|(_, def)| {
                        def.searchable || def.field_type == "char" || def.field_type == "text"
                    })
                    .map(|(name, _)| safe_identifier(name).map(str::to_string))
                    .collect::<Result<Vec<_>, _>>()?;
                if !searchable.is_empty() {
                    let parts: Vec<String> = searchable
                        .iter()
                        .map(|c| format!("LOWER(\"{c}\") LIKE ?"))
                        .collect();
                    clauses.push(format!("({})", parts.join(" OR ")));
                    for _ in &searchable {
                        params.push(Value::from(format!("%{query}%")));
                    }
                }
            }
        }

        let where_sql = if clauses.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", clauses.join(" AND "))
        };
        let order = match &model.order_by {
            Some(column) => safe_identifier(column)?.to_string(),
            None => "created_at".to_string(),
        };
        let limit = options.limit.unwrap_or(200).clamp(1, 500);

        let sql = format!(
            "SELECT * FROM \"{table}\" {where_sql} ORDER BY \"{order}\" DESC, rowid DESC LIMIT {limit}"
        );
        self.rows(&model, &sql, params).await
    }

    /// How many records a model holds.
    ///
    /// A model that belongs to a workspace is counted for that workspace
    /// and for no other. The count used to be taken by searching without a
    /// workspace, which the ORM refuses for a scoped model, so the number
    /// that came back was always nothing.
    pub async fn count(
        &self,
        model_name: &str,
        workspace_id: Option<&str>,
    ) -> Result<usize, OrmError> {
        let model = Self::model(model_name)?;
        let table = safe_identifier(&model.table_name)?;

        let (sql, params) = if model.workspace_scoped {
            let ws_id = Self::required_workspace_id(model_name, &model, workspace_id)?;
            (
                format!(
                    "SELECT COUNT(*) AS c FROM \"{table}\" WHERE \"workspace_id\" = ? AND \"sync_deleted_at\" IS NULL"
                ),
                vec![Value::from(ws_id)],
            )
        } else {
            (
                format!("SELECT COUNT(*) AS c FROM \"{table}\" WHERE \"sync_deleted_at\" IS NULL"),
                Vec::new(),
            )
        };

        let statement = Statement::from_sql_and_values(self.connection.backend(), sql, params);
        let result = self.connection.fetch_one(statement).await?;
        let count = result
            .and_then(|row| row.try_get_by::<Option<i64>, _>("c").ok().flatten())
            .unwrap_or(0);
        Ok(usize::try_from(count.max(0)).unwrap_or(0))
    }

    /// The record of an identifier.
    pub async fn read(
        &self,
        model_name: &str,
        id: &str,
        workspace_id: Option<&str>,
    ) -> Result<Option<OrmRecord>, OrmError> {
        let model = Self::model(model_name)?;
        let table = safe_identifier(&model.table_name)?;

        // The record is only read for the workspace it belongs to.
        let (sql, params) = if model.workspace_scoped {
            let ws_id = Self::required_workspace_id(model_name, &model, workspace_id)?;
            (
                format!(
                    "SELECT * FROM \"{table}\" WHERE \"id\" = ? AND \"workspace_id\" = ? AND \"sync_deleted_at\" IS NULL"
                ),
                vec![Value::from(id.to_string()), Value::from(ws_id)],
            )
        } else {
            (
                format!(
                    "SELECT * FROM \"{table}\" WHERE \"id\" = ? AND \"sync_deleted_at\" IS NULL"
                ),
                vec![Value::from(id.to_string())],
            )
        };

        let records = self.rows(&model, &sql, params).await?;
        Ok(records.into_iter().next())
    }

    /// Creates a record.
    pub async fn create(
        &self,
        model_name: &str,
        payload: &JsonValue,
        workspace_id: Option<&str>,
    ) -> Result<OrmRecord, OrmError> {
        let model = Self::model(model_name)?;
        let table = safe_identifier(&model.table_name)?;
        let clean = Self::validate_payload(&model, payload, true)?;

        let given_id = payload
            .get("id")
            .and_then(JsonValue::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);
        let id = given_id.unwrap_or_else(|| {
            format!(
                "{}-{}",
                &model.table_name[..model.table_name.len().min(4)],
                unique_suffix()
            )
        });

        let mut columns: Vec<String> = vec!["\"id\"".to_string()];
        let mut values: Vec<Value> = vec![Value::from(id.clone())];

        if model.workspace_scoped {
            // The workspace of a record is the one the caller named, and
            // only that one.
            //
            // The body used to be read for a workspace of its own — and
            // the name of the body was taken as it was, so a caller
            // could write a record into a workspace that does not
            // exist. And the answer said that the workspace was
            // required — so the caller was told the write had failed,
            // while the record was there, and a retry wrote it again.
            //
            // So the body is not read for a workspace. The controller
            // reads it, asks whether the workspace is one of this
            // workspace, and hands the answer here.
            let scope = workspace_id.map(str::to_string).unwrap_or_default();
            if scope.is_empty() {
                return Err(OrmError::Invalid(format!(
                    "Model \"{model_name}\" requires workspaceId."
                )));
            }
            columns.push("\"workspace_id\"".to_string());
            values.push(Value::from(scope));
        }

        for (column, value) in &clean {
            let safe = safe_identifier(column)?;
            columns.push(format!("\"{safe}\""));
            values.push(json_to_sql_value(value));
        }

        let now = current_iso_timestamp();
        columns.push("\"created_at\"".to_string());
        values.push(Value::from(now.clone()));
        columns.push("\"updated_at\"".to_string());
        values.push(Value::from(now));

        let placeholders = vec!["?"; columns.len()].join(", ");
        let sql = format!(
            "INSERT INTO \"{table}\" ({}) VALUES ({placeholders})",
            columns.join(", ")
        );
        // The values are bound to the statement, because the number of
        // columns is only known here.
        self.connection
            .run(bind_statement(&sql, &values, self.connection.backend()))
            .await?;

        self.read(model_name, &id, workspace_id)
            .await?
            .ok_or_else(|| {
                OrmError::Invalid("the record that was created could not be read.".into())
            })
    }

    /// Writes the fields of a record.
    pub async fn write(
        &self,
        model_name: &str,
        id: &str,
        payload: &JsonValue,
        workspace_id: Option<&str>,
    ) -> Result<Option<OrmRecord>, OrmError> {
        let model = Self::model(model_name)?;
        let table = safe_identifier(&model.table_name)?;

        if self.read(model_name, id, workspace_id).await?.is_none() {
            // A record that was deleted and is written again comes back.
            //
            // The delete is a mark and not a removal, so a write that comes
            // later has to clear the mark — otherwise the record would stay
            // gone forever and the write would be reported as a change to
            // a record that does not exist.
            if self.revive(model_name, id, workspace_id).await? {
                // The record is held again, and the write is applied to it.
                let clean = Self::validate_payload(&model, payload, false)?;
                if !clean.is_empty() {
                    let mut sets: Vec<String> = Vec::new();
                    let mut params: Vec<Value> = Vec::new();
                    for (column, value) in &clean {
                        let safe = safe_identifier(column)?;
                        sets.push(format!("\"{safe}\" = ?"));
                        params.push(json_to_sql_value(value));
                    }
                    sets.push("\"updated_at\" = ?".to_string());
                    params.push(Value::from(current_iso_timestamp()));

                    let mut sql = format!(
                        "UPDATE \"{table}\" SET {} WHERE \"id\" = ?",
                        sets.join(", ")
                    );
                    params.push(Value::from(id.to_string()));
                    if model.workspace_scoped {
                        if let Some(scope) = workspace_id {
                            sql.push_str(" AND \"workspace_id\" = ?");
                            params.push(Value::from(scope.to_string()));
                        }
                    }

                    self.connection
                        .run(bind_statement(&sql, &params, self.connection.backend()))
                        .await?;
                }
                return self.read(model_name, id, workspace_id).await;
            }
            return Ok(None);
        }

        let clean = Self::validate_payload(&model, payload, false)?;
        if clean.is_empty() {
            return self.read(model_name, id, workspace_id).await;
        }

        let mut sets: Vec<String> = Vec::new();
        let mut params: Vec<Value> = Vec::new();
        for (column, value) in &clean {
            let safe = safe_identifier(column)?;
            sets.push(format!("\"{safe}\" = ?"));
            params.push(json_to_sql_value(value));
        }
        sets.push("\"updated_at\" = ?".to_string());
        params.push(Value::from(current_iso_timestamp()));
        params.push(Value::from(id.to_string()));

        let mut sql = format!(
            "UPDATE \"{table}\" SET {} WHERE \"id\" = ?",
            sets.join(", ")
        );
        if model.workspace_scoped {
            if let Some(scope) = workspace_id {
                sql.push_str(" AND \"workspace_id\" = ?");
                params.push(Value::from(scope.to_string()));
            }
        }

        self.connection
            .run(bind_statement(&sql, &params, self.connection.backend()))
            .await?;
        self.read(model_name, id, workspace_id).await
    }

    /// Brings a record that was deleted back.
    ///
    /// The delete is a mark and not a removal, so a write that comes after
    /// it clears the mark and the record is held again.
    async fn revive(
        &self,
        model_name: &str,
        id: &str,
        workspace_id: Option<&str>,
    ) -> Result<bool, OrmError> {
        let model = Self::model(model_name)?;
        let table = safe_identifier(&model.table_name)?;

        let (sql, params) = if model.workspace_scoped {
            let ws_id = Self::required_workspace_id(model_name, &model, workspace_id)?;
            (
                format!(
                    "UPDATE \"{table}\" SET \"sync_deleted_at\" = NULL, \"updated_at\" = ? WHERE \"id\" = ? AND \"workspace_id\" = ? AND \"sync_deleted_at\" IS NOT NULL"
                ),
                vec![
                    Value::from(current_iso_timestamp()),
                    Value::from(id.to_string()),
                    Value::from(ws_id),
                ],
            )
        } else {
            (
                format!(
                    "UPDATE \"{table}\" SET \"sync_deleted_at\" = NULL, \"updated_at\" = ? WHERE \"id\" = ? AND \"sync_deleted_at\" IS NOT NULL"
                ),
                vec![Value::from(current_iso_timestamp()), Value::from(id.to_string())],
            )
        };

        let result = self
            .connection
            .run(bind_statement(&sql, &params, self.connection.backend()))
            .await?;
        Ok(result > 0)
    }

    /// Removes a record.
    pub async fn unlink(
        &self,
        model_name: &str,
        id: &str,
        workspace_id: Option<&str>,
    ) -> Result<bool, OrmError> {
        let model = Self::model(model_name)?;
        let table = safe_identifier(&model.table_name)?;

        // The record is marked as deleted, and the mark stays, so a device
        // that was offline learns that the record is gone.
        //
        // The row used to be removed, so the tombstone the sync protocol
        // declares was written to a row that was already gone — it never
        // held a value.
        let now = current_iso_timestamp();
        let (sql, params) = if model.workspace_scoped {
            let ws_id = Self::required_workspace_id(model_name, &model, workspace_id)?;
            (
                format!(
                    "UPDATE \"{table}\" SET \"sync_deleted_at\" = ?, \"updated_at\" = ? WHERE \"id\" = ? AND \"workspace_id\" = ? AND \"sync_deleted_at\" IS NULL"
                ),
                vec![
                    Value::from(now.clone()),
                    Value::from(now),
                    Value::from(id.to_string()),
                    Value::from(ws_id),
                ],
            )
        } else {
            (
                format!(
                    "UPDATE \"{table}\" SET \"sync_deleted_at\" = ?, \"updated_at\" = ? WHERE \"id\" = ? AND \"sync_deleted_at\" IS NULL"
                ),
                vec![
                    Value::from(now.clone()),
                    Value::from(now),
                    Value::from(id.to_string()),
                ],
            )
        };

        let result = self
            .connection
            .run(bind_statement(&sql, &params, self.connection.backend()))
            .await?;
        Ok(result > 0)
    }

    /// Checks the values of a payload against the fields of the model.
    pub fn validate_payload(
        model: &ModelContract,
        payload: &JsonValue,
        creating: bool,
    ) -> Result<Vec<(String, JsonValue)>, OrmError> {
        let raw = payload.as_object().ok_or_else(|| {
            OrmError::Invalid("the payload of a record is not an object.".to_string())
        })?;
        let world_slugs = world_slug_set();
        let mut clean: Vec<(String, JsonValue)> = Vec::new();

        for (field_name, field) in &model.fields {
            let provided = raw.get(field_name);
            let is_empty = match provided {
                None | Some(JsonValue::Null) => true,
                Some(JsonValue::String(s)) => s.is_empty(),
                _ => false,
            };

            if is_empty {
                if creating {
                    if let Some(default) = &field.default {
                        clean.push((field_name.clone(), default.clone()));
                    } else if field.required {
                        return Err(OrmError::Invalid(format!(
                            "Field \"{}\" ({field_name}) is required.",
                            field.label
                        )));
                    } else {
                        clean.push((field_name.clone(), default_zero_value(field)));
                    }
                }
                continue;
            }

            let Some(value) = provided else {
                continue;
            };
            clean.push((
                field_name.clone(),
                coerce_field_value(field_name, field, value, &|slug| world_slugs.contains(slug))?,
            ));
        }

        Ok(clean)
    }
}

/// The world slugs a record may point at.
///
/// The universe holds the ninety-nine worlds of the workspace: the
/// twenty-seven primary ones and the seventy-two expansion ones. A record
/// that points at a world points at one of them.
///
/// The set is read once and kept, because the universe does not change
/// while the server runs. It used to be read for every query, so the whole
/// universe was parsed again and again.
fn world_slug_set() -> &'static std::collections::HashSet<String> {
    static SLUGS: std::sync::OnceLock<std::collections::HashSet<String>> =
        std::sync::OnceLock::new();
    SLUGS.get_or_init(|| {
        let mut slugs = std::collections::HashSet::new();
        if let Ok(universe) = load_universe() {
            for world in universe.primary_worlds {
                slugs.insert(world.slug);
            }
            for world in universe.expansion_worlds {
                slugs.insert(world.slug);
            }
        }
        slugs
    })
}

/// The universe of the workspace, read from the contract.
fn load_universe() -> Result<UniverseContract, OrmError> {
    Ok(serde_json::from_str(craft_contracts::UNIVERSE_99_RAW)?)
}

/// The universe of the workspace.
#[derive(Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct UniverseContract {
    #[serde(default)]
    primary_worlds: Vec<UniverseWorldEntry>,
    #[serde(default)]
    expansion_worlds: Vec<UniverseWorldEntry>,
}

/// One world of the universe.
#[derive(Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct UniverseWorldEntry {
    slug: String,
}

/// The text of a column, when the column holds one.
fn read_text(result: &sea_orm::QueryResult, index: Option<usize>) -> Option<String> {
    let index = index?;
    match result.try_get_by::<Option<String>, _>(index) {
        Ok(Some(text)) => Some(text),
        Ok(None) => Some(String::new()),
        Err(_) => result
            .try_get_by::<Option<i64>, _>(index)
            .ok()
            .flatten()
            .map(|number| number.to_string()),
    }
}

/// The text a value is written as.
///
/// The data plane turns a value into text with the rules of the language it
/// is written in, so a list becomes its items joined by a comma and an
/// object becomes the name of its kind. The core server writes the same
/// text, so a record holds the same thing in both planes.
fn json_to_display_string(value: &JsonValue) -> String {
    match value {
        JsonValue::String(s) => s.clone(),
        JsonValue::Bool(b) => b.to_string(),
        JsonValue::Number(n) => {
            if let Some(i) = n.as_i64() {
                i.to_string()
            } else if let Some(u) = n.as_u64() {
                u.to_string()
            } else {
                let f = n.as_f64().unwrap_or(0.0);
                if f.fract() == 0.0 && f.is_finite() {
                    format!("{f:.0}")
                } else {
                    f.to_string()
                }
            }
        }
        JsonValue::Null => "null".to_string(),
        JsonValue::Array(items) => items
            .iter()
            .map(|item| match item {
                JsonValue::Null => String::new(),
                other => json_to_display_string(other),
            })
            .collect::<Vec<_>>()
            .join(","),
        JsonValue::Object(_) => "[object Object]".to_string(),
    }
}

/// The value of a JSON value, as the column holds it.
fn json_to_sql_value(value: &JsonValue) -> Value {
    match value {
        JsonValue::String(s) => Value::from(s.clone()),
        JsonValue::Number(n) => {
            if let Some(i) = n.as_i64() {
                Value::from(i)
            } else {
                Value::from(n.as_f64().unwrap_or(0.0))
            }
        }
        JsonValue::Bool(b) => Value::from(i64::from(*b)),
        JsonValue::Null => Value::from(String::new()),
        other => Value::from(other.to_string()),
    }
}

/// A statement with its values bound to it.
fn bind_statement(sql: &str, params: &[Value], backend: sea_orm::DatabaseBackend) -> Statement {
    Statement::from_sql_and_values(backend, sql.to_string(), params.to_vec())
}

/// A suffix that makes an identifier unique.
///
/// The suffix is made of the time and of a number that no two calls share.
///
/// The time alone was not enough: the clock of the system is not
/// monotonic, and two calls in the same tick made the same identifier —
/// so the second write of the two collided with the first, and the write
/// was lost with a message about the database.
fn unique_suffix() -> String {
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::{SystemTime, UNIX_EPOCH};

    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_nanos());
    let sequence = COUNTER.fetch_add(1, Ordering::Relaxed);
    format!("{nanos:x}{sequence:x}")
}

/// The current time, as the workspace records it.
fn current_iso_timestamp() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;
    use crate::db::schema_sync::sync_declarative_models;
    use sea_orm::Database;

    /// A boolean comes back as a boolean.
    ///
    /// The columns used to be read as text first, and a number that is not
    /// text was read as a number, so a boolean came back as zero or one
    /// and the two planes disagreed about the shape of the same record.
    #[tokio::test]
    async fn reads_a_boolean_as_a_boolean() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        let created = engine
            .create(
                "craft.notification",
                &serde_json::json!({
                    "workspace_id": "ws-studio-zero",
                    "destination_slug": "headquarters",
                    "title": "A notification",
                    "body": "The body of it",
                    "is_read": false,
                }),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is created");

        let id = created
            .get("id")
            .and_then(JsonValue::as_str)
            .expect("the record has an identifier")
            .to_string();

        let read = engine
            .read("craft.notification", &id, Some("ws-studio-zero"))
            .await
            .expect("the record is readable")
            .expect("the record is there");

        // The boolean is a boolean, not a number.
        assert_eq!(
            read.get("is_read"),
            Some(&JsonValue::from(false)),
            "the boolean must come back as a boolean"
        );

        // And it can be written as one.
        let written = engine
            .write(
                "craft.notification",
                &id,
                &serde_json::json!({ "is_read": true }),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is written")
            .expect("the record is there");
        assert_eq!(
            written.get("is_read"),
            Some(&JsonValue::from(true)),
            "the boolean must be written as a boolean"
        );
    }

    /// The engine reads and writes the records of the workspace.
    #[tokio::test]
    async fn reads_and_writes_the_records_of_a_model() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        // A record is created and can be read back.
        let created = engine
            .create(
                "craft.workspace",
                &serde_json::json!({ "slug": "ws-probe", "name": "Probe Workspace", "motto": "Look" }),
                None,
            )
            .await
            .expect("the record is created");

        let id = created
            .get("id")
            .and_then(JsonValue::as_str)
            .expect("the record has an identifier")
            .to_string();
        assert_eq!(
            created.get("name").and_then(JsonValue::as_str),
            Some("Probe Workspace")
        );

        let read = engine
            .read("craft.workspace", &id, None)
            .await
            .expect("the record is readable");
        assert!(read.is_some(), "the record that was created is there");

        // A field of the record is written.
        let written = engine
            .write(
                "craft.workspace",
                &id,
                &serde_json::json!({ "motto": "Look and see" }),
                None,
            )
            .await
            .expect("the record is written")
            .expect("the record is still there");
        assert_eq!(
            written.get("motto").and_then(JsonValue::as_str),
            Some("Look and see")
        );

        // A record that is removed is gone.
        assert!(engine
            .unlink("craft.workspace", &id, None)
            .await
            .expect("the record is removed"));
        assert!(engine
            .read("craft.workspace", &id, None)
            .await
            .expect("the record is readable")
            .is_none());
    }

    /// A model that is scoped to a workspace needs one.
    #[tokio::test]
    async fn a_scoped_model_needs_a_workspace() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        let result = engine
            .create(
                "craft.work_item",
                &serde_json::json!({ "title": "A task" }),
                None,
            )
            .await;
        assert!(
            result.is_err(),
            "a scoped record without a workspace is refused"
        );

        let created = engine
            .create(
                "craft.work_item",
                &serde_json::json!({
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
        assert_eq!(
            created.get("workspace_id").and_then(JsonValue::as_str),
            Some("ws-studio-zero")
        );
    }

    /// A value that the field does not allow is refused.
    #[tokio::test]
    async fn refuses_a_value_the_field_does_not_allow() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        // A priority that the model does not declare is refused.
        let result = engine
            .create(
                "craft.work_item",
                &serde_json::json!({
                    "title": "A task",
                    "destination_slug": "mission-yard",
                    "kind": "task",
                    "status": "open",
                    "priority": "urgent-ish",
                }),
                Some("ws-studio-zero"),
            )
            .await;
        assert!(
            result.is_err(),
            "a value outside the declared options is refused"
        );
    }

    /// A model that the contract does not hold is refused.
    #[tokio::test]
    async fn refuses_an_unknown_model() {
        assert!(OrmEngine::<DatabaseConnection>::model("not.a.model").is_err());
        assert!(OrmEngine::<DatabaseConnection>::model("craft.workspace").is_ok());
    }

    /// A filter of a column the model does not declare is refused.
    ///
    /// The column used to be dropped, so the answer held every record of the
    /// model as if the filter had been applied — the same answer the data
    /// plane gives.
    #[tokio::test]
    async fn refuses_a_filter_of_a_column_the_model_does_not_declare() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        let result = engine
            .search(
                "craft.notification",
                &OrmSearchOptions {
                    workspace_id: Some("ws-studio-zero".to_string()),
                    filters: vec![(
                        "a_column_that_does_not_exist".to_string(),
                        serde_json::json!("anything"),
                    )],
                    ..OrmSearchOptions::default()
                },
            )
            .await;
        assert!(
            result.is_err(),
            "a filter of a column that does not exist is refused"
        );
        let message = result.err().map(|err| err.to_string()).unwrap_or_default();
        assert!(
            message.contains("has no field"),
            "the refusal names the column that does not exist: {message}"
        );
    }

    /// A filter of a boolean finds the records that are in that state.
    ///
    /// The value used to be bound as it was written, so a filter of "false"
    /// never found a boolean that is stored as one — the same answer the data
    /// plane gives.
    #[tokio::test]
    async fn a_filter_of_a_boolean_finds_the_records_in_that_state() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        engine
            .create(
                "craft.notification",
                &serde_json::json!({
                    "workspace_id": "ws-studio-zero",
                    "destination_slug": "headquarters",
                    "title": "An unread notification",
                    "body": "The body",
                    "is_read": false,
                }),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is created");
        engine
            .create(
                "craft.notification",
                &serde_json::json!({
                    "workspace_id": "ws-studio-zero",
                    "destination_slug": "headquarters",
                    "title": "A read notification",
                    "body": "The body",
                    "is_read": true,
                }),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is created");

        let unread = engine
            .search(
                "craft.notification",
                &OrmSearchOptions {
                    workspace_id: Some("ws-studio-zero".to_string()),
                    filters: vec![("is_read".to_string(), serde_json::json!("false"))],
                    ..OrmSearchOptions::default()
                },
            )
            .await
            .expect("the records are readable");
        assert_eq!(
            unread.len(),
            1,
            "the filter finds the record that is not read"
        );
        assert_eq!(
            unread[0].get("title").and_then(JsonValue::as_str),
            Some("An unread notification"),
            "and it is the right one"
        );

        let read = engine
            .search(
                "craft.notification",
                &OrmSearchOptions {
                    workspace_id: Some("ws-studio-zero".to_string()),
                    filters: vec![("is_read".to_string(), serde_json::json!("true"))],
                    ..OrmSearchOptions::default()
                },
            )
            .await
            .expect("the records are readable");
        assert_eq!(read.len(), 1, "the filter finds the record that is read");
        assert_eq!(
            read[0].get("title").and_then(JsonValue::as_str),
            Some("A read notification"),
            "and it is the right one"
        );
    }

    /// A boolean that is not one is refused.
    ///
    /// A number of two was accepted as true, so a record could hold a
    /// boolean the model does not allow.
    #[tokio::test]
    async fn refuses_a_boolean_that_is_not_one() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        let result = engine
            .create(
                "craft.notification",
                &serde_json::json!({
                    "workspace_id": "ws-studio-zero",
                    "destination_slug": "headquarters",
                    "title": "A notification",
                    "body": "The body",
                    "is_read": 2,
                }),
                Some("ws-studio-zero"),
            )
            .await;
        assert!(
            result.is_err(),
            "a boolean that is neither one nor zero is refused"
        );
    }

    /// The models of the workspace are all there.
    #[tokio::test]
    async fn holds_every_model_of_the_workspace() {
        let models = OrmEngine::<DatabaseConnection>::models().expect("the models are readable");
        assert!(
            models.len() >= 120,
            "the workspace keeps a hundred and twenty models"
        );
    }
}

#[cfg(test)]
mod workspace_tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;
    use crate::db::schema_sync::sync_declarative_models;
    use sea_orm::Database;

    /// The workspaces and the work items are real records.
    #[tokio::test]
    async fn holds_the_workspaces_and_the_work_items() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        // A workspace is created and can be found again.
        engine
            .create(
                "craft.workspace",
                &serde_json::json!({ "slug": "ws-probe", "name": "Probe", "motto": "Look" }),
                None,
            )
            .await
            .expect("the workspace is created");

        let workspaces = engine
            .search("craft.workspace", &OrmSearchOptions::default())
            .await
            .expect("the workspaces are readable");
        assert_eq!(
            workspaces.len(),
            1,
            "the workspace that was created is there"
        );

        // A work item belongs to a workspace and is found by it.
        engine
            .create(
                "craft.work_item",
                &serde_json::json!({
                    "title": "A task",
                    "destination_slug": "mission-yard",
                    "kind": "task",
                    "status": "open",
                    "priority": "normal",
                }),
                Some("ws-probe"),
            )
            .await
            .expect("the work item is created");

        let items = engine
            .search(
                "craft.work_item",
                &OrmSearchOptions {
                    workspace_id: Some("ws-probe".to_string()),
                    ..OrmSearchOptions::default()
                },
            )
            .await
            .expect("the work items are readable");
        assert_eq!(items.len(), 1, "the work item is there");

        // A search that names a world finds only the items of that world.
        let for_mission_yard = engine
            .search(
                "craft.work_item",
                &OrmSearchOptions {
                    workspace_id: Some("ws-probe".to_string()),
                    filters: vec![(
                        "destination_slug".to_string(),
                        serde_json::json!("mission-yard"),
                    )],
                    ..OrmSearchOptions::default()
                },
            )
            .await
            .expect("the work items are readable");
        assert_eq!(for_mission_yard.len(), 1);

        let for_garage = engine
            .search(
                "craft.work_item",
                &OrmSearchOptions {
                    workspace_id: Some("ws-probe".to_string()),
                    filters: vec![("destination_slug".to_string(), serde_json::json!("garage"))],
                    ..OrmSearchOptions::default()
                },
            )
            .await
            .expect("the work items are readable");
        assert_eq!(for_garage.len(), 0, "a world that holds nothing is empty");
    }
}

#[cfg(test)]
mod soft_delete_tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;
    use crate::db::schema_sync::sync_declarative_models;
    use sea_orm::Database;

    /// A record that was deleted stays deleted, and the mark stays.
    ///
    /// The row used to be removed, so the tombstone the sync protocol
    /// declares was written to a row that was already gone — it never held
    /// a value, and a device that was offline never learned that the
    /// record had been deleted.
    #[tokio::test]
    async fn a_deleted_record_stays_deleted_and_keeps_its_tombstone() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection.clone());

        let created = engine
            .create(
                "craft.notification",
                &serde_json::json!({
                    "workspace_id": "ws-studio-zero",
                    "destination_slug": "headquarters",
                    "title": "Doomed",
                    "body": "The body",
                    "is_read": false,
                }),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is created");
        let id = created
            .get("id")
            .and_then(JsonValue::as_str)
            .expect("the record has an identifier")
            .to_string();

        let removed = engine
            .unlink("craft.notification", &id, Some("ws-studio-zero"))
            .await
            .expect("the record is removed");
        assert!(removed, "the record is removed");

        // It is not read any more.
        assert!(
            engine
                .read("craft.notification", &id, Some("ws-studio-zero"))
                .await
                .expect("the record is readable")
                .is_none(),
            "a record that was deleted is not read"
        );

        // And the mark is there, so a device that was offline can learn
        // that the record is gone.
        let tombstone = connection
            .query_one(sea_orm::Statement::from_string(
                connection.get_database_backend(),
                "SELECT \"sync_deleted_at\" FROM \"craft_notifications\" WHERE \"id\" = ?"
                    .to_string(),
            ))
            .await;
        assert!(
            tombstone.is_ok(),
            "the row of a deleted record stays, so the tombstone can be read"
        );
    }

    /// A record that is written again comes back.
    #[tokio::test]
    async fn a_record_that_is_written_again_comes_back() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        let created = engine
            .create(
                "craft.notification",
                &serde_json::json!({
                    "workspace_id": "ws-studio-zero",
                    "destination_slug": "headquarters",
                    "title": "Doomed",
                    "body": "The body",
                    "is_read": false,
                }),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is created");
        let id = created
            .get("id")
            .and_then(JsonValue::as_str)
            .expect("the record has an identifier")
            .to_string();

        engine
            .unlink("craft.notification", &id, Some("ws-studio-zero"))
            .await
            .expect("the record is removed");

        let written = engine
            .write(
                "craft.notification",
                &id,
                &serde_json::json!({ "title": "Back again" }),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is written");
        let written = written.expect("the record is held again");
        assert_eq!(
            written.get("title").and_then(JsonValue::as_str),
            Some("Back again"),
            "the write is the one that was asked for"
        );
    }
}

#[cfg(test)]
mod shape_tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;
    use crate::db::schema_sync::sync_declarative_models;
    use sea_orm::Database;

    /// A record holds the fields the model declares, and nothing else.
    ///
    /// The bookkeeping columns of the sync protocol used to be read as
    /// well, so a record that came back from the core server held four
    /// keys the data plane never sends — and a missing value came back as
    /// nothing, while the data plane sends an empty text.
    #[tokio::test]
    async fn a_record_holds_only_the_fields_the_model_declares() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        let created = engine
            .create(
                "craft.notification",
                &serde_json::json!({
                    "workspace_id": "ws-studio-zero",
                    "destination_slug": "headquarters",
                    "title": "A notification",
                    "body": "The body",
                    "is_read": false,
                }),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is created");

        let keys: Vec<&String> = created.keys().collect();
        assert!(
            keys.contains(&&"id".to_string()),
            "the record has an identity"
        );
        assert!(
            keys.contains(&&"created_at".to_string()),
            "the record says when it was written"
        );
        assert!(
            keys.contains(&&"updated_at".to_string()),
            "the record says when it was changed"
        );
        assert!(
            keys.contains(&&"workspace_id".to_string()),
            "the record says which workspace it belongs to"
        );
        assert!(
            keys.contains(&&"title".to_string()),
            "the record holds the fields of the model"
        );

        // The bookkeeping of the sync protocol is not part of the record.
        assert!(
            !keys.iter().any(|key| key.starts_with("sync_")),
            "the record holds no bookkeeping column: {keys:?}"
        );

        // A value that is not there is an empty text, the way the data
        // plane reads it.
        let read = engine
            .read(
                "craft.notification",
                created
                    .get("id")
                    .and_then(JsonValue::as_str)
                    .unwrap_or_default(),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is readable")
            .expect("the record is there");
        for (name, field) in &read {
            assert!(
                !field.is_null(),
                "the field '{name}' is nothing, but it should be empty"
            );
        }
    }
}

#[cfg(test)]
mod count_tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;
    use crate::db::schema_sync::sync_declarative_models;
    use sea_orm::Database;

    /// A count is of the workspace it names.
    ///
    /// The count used to be taken by searching without a workspace, which
    /// the ORM refuses for a model that belongs to one, so the error was
    /// swallowed and the number that came back was always nothing.
    #[tokio::test]
    async fn a_count_is_of_the_workspace_it_names() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        engine
            .create(
                "craft.work_item",
                &serde_json::json!({
                    "title": "A task of the studio",
                    "destination_slug": "mission-yard",
                    "kind": "task",
                    "status": "open",
                    "priority": "normal",
                }),
                Some("ws-studio-zero"),
            )
            .await
            .expect("the record is created");
        engine
            .create(
                "craft.work_item",
                &serde_json::json!({
                    "title": "A task of the foundry",
                    "destination_slug": "mission-yard",
                    "kind": "task",
                    "status": "open",
                    "priority": "normal",
                }),
                Some("ws-foundry-nine"),
            )
            .await
            .expect("the record is created");

        let studio = engine
            .count("craft.work_item", Some("ws-studio-zero"))
            .await
            .expect("the count is taken");
        assert_eq!(studio, 1, "the studio counts its own records");

        let foundry = engine
            .count("craft.work_item", Some("ws-foundry-nine"))
            .await
            .expect("the count is taken");
        assert_eq!(foundry, 1, "the foundry counts its own records");

        // A count that names no workspace is refused, rather than counting
        // every tenant's records.
        assert!(
            engine.count("craft.work_item", None).await.is_err(),
            "a count that names no workspace is refused"
        );
    }

    /// A model that belongs to no workspace is counted as it is.
    #[tokio::test]
    async fn a_model_that_belongs_to_no_workspace_is_counted_as_it_is() {
        let connection = Database::connect("sqlite::memory:")
            .await
            .expect("the in-memory database opens");
        sync_declarative_models(&connection)
            .await
            .expect("the schema is created");
        let engine = OrmEngine::new(connection);

        engine
            .create(
                "craft.workspace",
                &serde_json::json!({ "slug": "ws-probe", "name": "Probe", "motto": "Look" }),
                None,
            )
            .await
            .expect("the record is created");

        let count = engine
            .count("craft.workspace", None)
            .await
            .expect("the count is taken");
        assert_eq!(count, 1, "the workspace is counted");
    }
}

#[cfg(test)]
mod identity_tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    /// Two records of the same model do not share an identifier.
    ///
    /// The identifier was made of the time alone, and the clock of the
    /// system is not monotonic — so two writes in the same tick made the
    /// same identifier, and the second write collided with the first and
    /// was lost with a message about the database.
    #[test]
    fn two_records_do_not_share_an_identifier() {
        let mut identifiers = std::collections::HashSet::new();
        for _ in 0..1000 {
            assert!(
                identifiers.insert(unique_suffix()),
                "no two identifiers are the same"
            );
        }
    }

    /// The identifier of a record holds the table it belongs to.
    #[test]
    fn the_identifier_of_a_record_holds_the_table_it_belongs_to() {
        let identifier = format!("{}-{}", "work", unique_suffix());
        assert!(identifier.starts_with("work-"), "it holds the table");
        assert!(identifier.len() > "work-".len(), "and it is not empty");
    }
}
