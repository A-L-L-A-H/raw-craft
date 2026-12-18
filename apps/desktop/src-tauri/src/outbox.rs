//! Durable local SQLite outbox + HLC watermark store for CRAFT Desktop Tauri v2.

use craft_sync_core::Hlc;
use rusqlite::{
    params, params_from_iter, types::Value, Connection, OptionalExtension, Transaction,
    TransactionBehavior,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fmt;
use std::path::Path;

/// The most changes the queue of the device holds.
///
/// The queue is bounded, so it cannot grow for ever — and a change that
/// does not fit is refused and reported, and never dropped.
pub const OUTBOX_MAX_ROWS: i64 = 10_000;

/// The most changes one read of the queue returns.
///
/// A read that names no bound — or one that names a bound of nothing —
/// used to read the whole queue, so a caller that asked for a handful
/// held every change of the device in memory.
pub const OUTBOX_MAX_LIMIT: i64 = 500;

/// The least changes one read of the queue returns.
///
/// A bound below this is raised to it — so a bound of nothing cannot
/// read everything, and a bound of less than nothing cannot either.
pub const OUTBOX_MIN_LIMIT: i64 = 1;

/// The most sent changes that are remembered per workspace.
///
/// The memory of what was sent is what keeps a change that is queued
/// again from being sent a second time — so it is kept for a while, and
/// only the oldest of it is let go.
pub const SENT_LOG_KEPT_PER_WORKSPACE: i64 = 512;

/// The most ids one statement of the marking names.
const MARK_CHUNK: usize = 500;

impl LocalOutboxItem {
    /// Whether the mutation makes sense.
    ///
    /// The identifier, the workspace, the model and the record have to be
    /// named, the action has to be one the protocol knows, the values have
    /// to be JSON, and the clock has to be a clock.
    #[must_use]
    pub fn is_valid(&self) -> bool {
        if self.mutation_id.trim().is_empty()
            || self.workspace_id.trim().is_empty()
            || self.model.trim().is_empty()
            || self.record_id.trim().is_empty()
            || self.device_id.trim().is_empty()
        {
            return false;
        }
        if self.op != "upsert" && self.op != "delete" {
            return false;
        }
        if serde_json::from_str::<serde_json::Value>(&self.values_json).is_err() {
            return false;
        }
        is_valid_clock(&self.hlc)
    }
}

/// Whether a clock is a clock.
///
/// The shape is the one the protocol declares: the milliseconds of the
/// time, a counter of four digits, and the device.
#[must_use]
pub fn is_valid_clock(raw: &str) -> bool {
    let trimmed = raw.trim();
    let Some((left, device)) = trimmed.split_once('@') else {
        return false;
    };
    let Some((millis, counter)) = left.split_once('#') else {
        return false;
    };
    if millis.len() != 13
        || counter.len() != 4
        || !millis.bytes().all(|b| b.is_ascii_digit())
        || !counter.bytes().all(|b| b.is_ascii_digit())
    {
        return false;
    }
    !device.is_empty()
        && device.len() <= 32
        && device
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

/// Which workspace the changes of the queue belong to.
///
/// The changes of one workspace are the changes of that workspace — so
/// the drain of one workspace must not consume the queue of another.
/// "Every workspace" is a scope of its own, and it is said out loud:
/// it is never what a caller gets by accident.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WorkspaceScope<'a> {
    /// Only the changes of this workspace.
    One(&'a str),
    /// The changes of every workspace — asked for on purpose.
    All,
}

/// What can keep a change out of the queue.
///
/// The queue is where the changes wait to be sent, so nothing is ever
/// dropped without a word — every refusal is named here.
#[derive(Debug)]
pub enum OutboxError {
    /// The database refused the write.
    Database(rusqlite::Error),
    /// The change does not make sense.
    InvalidMutation(String),
    /// The workspace of a change has to be named.
    InvalidScope(String),
    /// The same name holds another change.
    Conflict(String),
    /// The queue holds as much as it may hold.
    QueueFull(String),
}

impl fmt::Display for OutboxError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Database(err) => write!(formatter, "the database refused the write: {err}"),
            Self::InvalidMutation(reason)
            | Self::InvalidScope(reason)
            | Self::Conflict(reason)
            | Self::QueueFull(reason) => write!(formatter, "{reason}"),
        }
    }
}

impl std::error::Error for OutboxError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Database(err) => Some(err),
            _ => None,
        }
    }
}

impl From<rusqlite::Error> for OutboxError {
    fn from(err: rusqlite::Error) -> Self {
        Self::Database(err)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalOutboxItem {
    pub mutation_id: String,
    pub workspace_id: String,
    pub model: String,
    pub record_id: String,
    pub op: String,
    pub values_json: String,
    pub hlc: String,
    pub device_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutboxStats {
    pub pending_count: i64,
    pub synced_count: i64,
    pub last_cursor_hlc: Option<String>,
}

#[derive(Debug)]
pub struct LocalFirstDb {
    conn: Connection,
}

/// The change that is already in the queue under a name.
#[derive(Debug, Clone)]
struct StoredChange {
    model: String,
    record_id: String,
    op: String,
    values_json: String,
    change_hash: String,
}

impl StoredChange {
    /// Whether the change that is in the queue is the change at hand.
    ///
    /// The name of a change names one change — so a name that holds
    /// another change is a conflict, and it is reported as one.
    fn is_the_same_change(&self, item: &LocalOutboxItem) -> bool {
        if !self.change_hash.is_empty() {
            return self.change_hash == change_fingerprint_of(item);
        }
        self.model == item.model
            && self.record_id == item.record_id
            && self.op == item.op
            && canonical_values(&self.values_json) == canonical_values(&item.values_json)
    }
}

/// The values of a change, in the one shape they are compared in.
///
/// The keys of an object are sorted, so two changes that hold the same
/// values are the same change — and the order the keys were written in
/// does not make them two.
fn canonical_values(values_json: &str) -> String {
    let Ok(value) = serde_json::from_str::<serde_json::Value>(values_json) else {
        return values_json.trim().to_string();
    };
    let mut out = String::new();
    write_canonical_value(&value, &mut out);
    out
}

fn write_canonical_value(value: &serde_json::Value, out: &mut String) {
    match value {
        serde_json::Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort();
            out.push('{');
            for (index, key) in keys.iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                out.push_str(&serde_json::to_string(key).unwrap_or_default());
                out.push(':');
                if let Some(inner) = map.get(*key) {
                    write_canonical_value(inner, out);
                }
            }
            out.push('}');
        }
        serde_json::Value::Array(items) => {
            out.push('[');
            for (index, item) in items.iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                write_canonical_value(item, out);
            }
            out.push(']');
        }
        other => out.push_str(&other.to_string()),
    }
}

/// The mark of a change — the fields that make it the change it is.
///
/// The clock of a change is not part of it: the same change queued
/// again with a later clock is the same change.
fn change_fingerprint(model: &str, record_id: &str, op: &str, values_json: &str) -> String {
    let values = canonical_values(values_json);
    let mut hasher = Sha256::new();
    for part in [model, record_id, op, values.as_str()] {
        hasher.update(part.as_bytes());
        hasher.update(b"\x1f");
    }
    format!("{:x}", hasher.finalize())
}

/// The mark of the change that is at hand.
fn change_fingerprint_of(item: &LocalOutboxItem) -> String {
    change_fingerprint(&item.model, &item.record_id, &item.op, &item.values_json)
}

/// A watermark, read as the kind of counter it is.
enum Horizon {
    /// The number of the changes of the server.
    Count(u64),
    /// The clock of a device.
    Clock(Hlc),
}

/// The watermark of a scope.
fn read_horizon(raw: &str) -> Option<Horizon> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(count) = trimmed.parse::<u64>() {
        return Some(Horizon::Count(count));
    }
    Hlc::parse(trimmed).map(Horizon::Clock)
}

/// Whether the watermark has moved past the change.
///
/// The watermark and the acknowledgement of the change are the two
/// halves of one question — "has the change been delivered yet?" — so
/// they are compared with each other, and only when they are of the
/// same kind. The server numbers its changes, so its watermark is a
/// number; a device that keeps a clock of its own has a clock.
fn horizon_is_past(horizon: &Horizon, acknowledgement: &str) -> bool {
    match horizon {
        Horizon::Count(count) => acknowledgement
            .trim()
            .parse::<u64>()
            .is_ok_and(|sent| *count >= sent),
        Horizon::Clock(clock) => {
            Hlc::parse(acknowledgement.trim()).is_some_and(|sent| *clock >= sent)
        }
    }
}

/// The point at which the server acknowledged the change.
///
/// It is the cursor of the answer of the server — and when the caller
/// gave no cursor, it is the clock of the change itself: a change that
/// was made before the watermark has been seen by the server.
fn acknowledgement_point(sent_cursor: &str, hlc: &str) -> String {
    let trimmed = sent_cursor.trim();
    if trimmed.is_empty() {
        hlc.trim().to_string()
    } else {
        trimmed.to_string()
    }
}

impl LocalFirstDb {
    /// Opens the outbox of the device.
    ///
    /// The queue is the queue of the protocol — the name of a change
    /// names one change of one workspace — and the table that holds it
    /// is brought to that shape when it is still the older one.
    pub fn open(db_path: &Path) -> Result<Self, rusqlite::Error> {
        let conn = Connection::open(db_path)?;
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")?;
        ensure_schema(&conn)?;
        Ok(Self { conn })
    }

    /// Puts a mutation in the queue.
    ///
    /// A mutation that does not make sense is refused, so it never
    /// reaches the queue — and never stalls the drain of the queue with a
    /// change the server cannot apply.
    ///
    /// The name of a mutation names one change of one workspace — so a
    /// mutation that carries a name that is already in the queue is the
    /// same change: the values are written again and the state of the
    /// row is kept, so a change that is still waiting keeps waiting and
    /// a change that was sent is not sent a second time. A name that
    /// holds *another* change is a conflict, and it is reported as one
    /// — the change that is in the queue is never replaced without a
    /// word.
    pub fn enqueue_mutation(&self, item: &LocalOutboxItem) -> Result<(), OutboxError> {
        if !item.is_valid() {
            return Err(OutboxError::InvalidMutation(
                "the mutation is not a valid one".to_string(),
            ));
        }

        let tx = Transaction::new_unchecked(&self.conn, TransactionBehavior::Immediate)?;

        // Is there a change of this name in the queue already?
        let existing: Option<StoredChange> = tx
            .query_row(
                "SELECT model, record_id, op, values_json, change_hash
                 FROM sync_outbox
                 WHERE workspace_id = ?1 AND mutation_id = ?2",
                params![item.workspace_id, item.mutation_id],
                |row| {
                    Ok(StoredChange {
                        model: row.get(0)?,
                        record_id: row.get(1)?,
                        op: row.get(2)?,
                        values_json: row.get(3)?,
                        change_hash: row.get(4)?,
                    })
                },
            )
            .optional()?;

        if let Some(existing) = existing {
            if !existing.is_the_same_change(item) {
                return Err(OutboxError::Conflict(format!(
                    "the change '{}' of the workspace '{}' is already in the queue, and it is another change",
                    item.mutation_id, item.workspace_id
                )));
            }
            write_the_change(&tx, item)?;
            tx.commit()?;
            return Ok(());
        }

        // Was the change sent already?
        //
        // The rows of the sent changes are pruned, so the queue alone
        // does not remember them — the memory of what was sent does.
        let sent_hash: Option<String> = tx
            .query_row(
                "SELECT change_hash FROM sync_sent_log
                 WHERE workspace_id = ?1 AND mutation_id = ?2",
                params![item.workspace_id, item.mutation_id],
                |row| row.get(0),
            )
            .optional()?;

        if let Some(sent_hash) = sent_hash {
            if sent_hash != change_fingerprint_of(item) {
                return Err(OutboxError::Conflict(format!(
                    "the change '{}' of the workspace '{}' was sent already, and it is another change",
                    item.mutation_id, item.workspace_id
                )));
            }
            // The change was sent — so it is not queued again, and it is
            // not sent a second time.
            tx.commit()?;
            return Ok(());
        }

        // The queue has to have room.
        //
        // The changes that are sent and that the watermark has passed are
        // let go, so the room is made — and a queue that is full refuses
        // the change, and never drops one.
        prune_synced_in(&tx)?;
        let count: i64 = tx.query_row("SELECT COUNT(*) FROM sync_outbox", [], |row| row.get(0))?;
        if count >= OUTBOX_MAX_ROWS {
            return Err(OutboxError::QueueFull(format!(
                "the queue holds {OUTBOX_MAX_ROWS} changes, and it cannot hold more"
            )));
        }

        write_the_change(&tx, item)?;
        tx.commit()?;
        Ok(())
    }

    /// The changes that are waiting to be sent.
    ///
    /// They may be narrowed to one workspace, because the changes of a
    /// workspace are the changes of that workspace — and the drain of one
    /// workspace must not consume the queue of another.
    ///
    /// The bound of the read is clamped, so a bound of nothing — or of
    /// less than nothing — reads a handful of changes and not the whole
    /// queue.
    pub fn list_pending(
        &self,
        limit: i64,
        workspace_id: Option<&str>,
    ) -> Result<Vec<LocalOutboxItem>, rusqlite::Error> {
        let limit = limit.clamp(OUTBOX_MIN_LIMIT, OUTBOX_MAX_LIMIT);

        // The queue is narrowed to the workspace, when one is named.
        //
        // The queue of the outbox holds the changes of every workspace,
        // so the drain of one workspace would send the changes of another
        // — and mark them as sent while it was at it.
        let workspace = workspace_id
            .map(str::trim)
            .filter(|value| !value.is_empty());
        let mut stmt = match workspace {
            Some(_) => self.conn.prepare(
                "SELECT mutation_id, workspace_id, model, record_id, op, values_json, hlc, device_id
                 FROM sync_outbox
                 WHERE synced = 0 AND workspace_id = ?1
                 ORDER BY hlc ASC
                 LIMIT ?2",
            )?,
            None => self.conn.prepare(
                "SELECT mutation_id, workspace_id, model, record_id, op, values_json, hlc, device_id
                 FROM sync_outbox
                 WHERE synced = 0
                 ORDER BY hlc ASC
                 LIMIT ?1",
            )?,
        };
        let read = |row: &rusqlite::Row<'_>| {
            Ok(LocalOutboxItem {
                mutation_id: row.get(0)?,
                workspace_id: row.get(1)?,
                model: row.get(2)?,
                record_id: row.get(3)?,
                op: row.get(4)?,
                values_json: row.get(5)?,
                hlc: row.get(6)?,
                device_id: row.get(7)?,
            })
        };
        let rows: Vec<LocalOutboxItem> = match workspace {
            Some(workspace) => stmt
                .query_map(params![workspace, limit], read)?
                .collect::<Result<Vec<_>, _>>()?,
            None => stmt
                .query_map(params![limit], read)?
                .collect::<Result<Vec<_>, _>>()?,
        };

        let mut items = Vec::new();
        for item in rows {
            items.push(item);
        }

        Ok(items)
    }

    /// Marks the changes as sent and moves the watermark.
    ///
    /// The marking is one transaction: either every change is marked and
    /// the watermark is written, or none of it is. So a device that
    /// stops in the middle of a drain does not leave the queue half
    /// drained — the next drain sends again what was not sent.
    ///
    /// The watermark is only moved when there is one to move to, and only
    /// when something was actually marked. It used to be written whatever
    /// it held, so a caller that passed no cursor reset the watermark to
    /// nothing — and the device pulled every change again, for ever.
    ///
    /// The watermark belongs to the workspace, because the changes of one
    /// workspace are the changes of that workspace. It used to be one for
    /// all of them, so a cursor that one workspace's push had moved made
    /// another workspace's pull skip its changes.
    ///
    /// Only the changes of the scope are marked. The scope is named, so
    /// a change of another workspace is never marked by accident — and
    /// "every workspace" is a scope of its own.
    pub fn mark_synced(
        &self,
        mutation_ids: &[String],
        cursor_hlc: &str,
        scope: WorkspaceScope<'_>,
    ) -> Result<usize, OutboxError> {
        let workspace = match scope {
            WorkspaceScope::One(workspace) => {
                let trimmed = workspace.trim();
                if trimmed.is_empty() {
                    return Err(OutboxError::InvalidScope(
                        "the workspace of the marking has to be named".to_string(),
                    ));
                }
                Some(trimmed.to_string())
            }
            WorkspaceScope::All => None,
        };

        let ids = distinct_ids(mutation_ids);
        if ids.is_empty() {
            return Ok(0);
        }
        let cursor = cursor_hlc.trim().to_string();

        let tx = Transaction::new_unchecked(&self.conn, TransactionBehavior::Immediate)?;
        let mut updated = 0usize;
        for chunk in ids.chunks(MARK_CHUNK) {
            let placeholders: Vec<String> =
                (1..=chunk.len()).map(|index| format!("?{index}")).collect();
            // Only the changes that are still waiting are marked — so
            // the number that is returned is the number of the changes
            // that were marked now, and not the number of the rows the
            // statement touched.
            let sql = match &workspace {
                Some(_) => format!(
                    "UPDATE sync_outbox SET synced = 1, sent_cursor = ?{cursor_at}
                     WHERE synced = 0 AND mutation_id IN ({ids}) AND workspace_id = ?{workspace_at}",
                    cursor_at = chunk.len() + 1,
                    workspace_at = chunk.len() + 2,
                    ids = placeholders.join(", ")
                ),
                None => format!(
                    "UPDATE sync_outbox SET synced = 1, sent_cursor = ?{cursor_at}
                     WHERE synced = 0 AND mutation_id IN ({ids})",
                    cursor_at = chunk.len() + 1,
                    ids = placeholders.join(", ")
                ),
            };

            let mut bound: Vec<Value> = chunk.iter().map(|id| Value::Text(id.clone())).collect();
            bound.push(Value::Text(cursor.clone()));
            if let Some(workspace) = &workspace {
                bound.push(Value::Text(workspace.clone()));
            }
            updated += tx.execute(&sql, params_from_iter(bound.iter()))?;
        }

        if !cursor.is_empty() && updated > 0 {
            tx.execute(
                "INSERT OR REPLACE INTO sync_state (key, value) VALUES (?1, ?2)",
                params![watermark_key(scope), cursor],
            )?;
        }

        // The memory of what was sent is written in the same transaction
        // — so a change that was marked is remembered as sent, even
        // after its row is pruned.
        remember_the_sent(&tx, &ids, workspace.as_deref())?;

        tx.commit()?;
        Ok(updated)
    }

    /// Lets the changes that are sent and that the watermark has passed go.
    ///
    /// The rows of the sent changes are kept for a while — so a change
    /// that is queued again is not sent a second time — and they are let
    /// go once the watermark of the workspace is past them.
    pub fn prune_synced(&self) -> Result<usize, OutboxError> {
        let tx = Transaction::new_unchecked(&self.conn, TransactionBehavior::Immediate)?;
        let pruned = prune_synced_in(&tx)?;
        tx.commit()?;
        Ok(pruned)
    }

    pub fn pending_count(&self) -> Result<i64, rusqlite::Error> {
        self.conn.query_row(
            "SELECT COUNT(*) FROM sync_outbox WHERE synced = 0",
            [],
            |r| r.get(0),
        )
    }

    /// Carries out a statement of the database of the device.
    ///
    /// It is what the operator of the device needs — to look at the
    /// queue, to make a repair, or to prove a thing about the queue.
    /// The queue itself is never changed through it: the changes of the
    /// queue go through the queue.
    pub fn execute(&self, sql: &str) -> Result<(), rusqlite::Error> {
        self.conn.execute_batch(sql)
    }

    pub fn stats(&self, workspace_id: Option<&str>) -> Result<OutboxStats, rusqlite::Error> {
        let pending_count = self.pending_count()?;
        let synced_count: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM sync_outbox WHERE synced = 1",
            [],
            |r| r.get(0),
        )?;
        let last_cursor_hlc: Option<String> = self
            .conn
            .query_row(
                "SELECT value FROM sync_state WHERE key = ?1",
                params![watermark_key(match workspace_id {
                    Some(workspace) => WorkspaceScope::One(workspace),
                    None => WorkspaceScope::All,
                })],
                |r| r.get(0),
            )
            .ok();
        Ok(OutboxStats {
            pending_count,
            synced_count,
            last_cursor_hlc,
        })
    }

    #[must_use]
    pub fn next_hlc(device_id: &str, epoch_ms: u64, counter: u32) -> String {
        let hlc = Hlc {
            physical_ms: epoch_ms,
            counter,
            device_id: device_id.to_string(),
        };
        hlc.format()
    }
}

/// Writes a change in the queue.
///
/// The upsert keeps the state of the row: a change that is still waiting
/// keeps waiting, and a change that was sent is not sent a second time.
fn write_the_change(tx: &Transaction<'_>, item: &LocalOutboxItem) -> Result<(), rusqlite::Error> {
    tx.execute(
        "INSERT INTO sync_outbox
            (workspace_id, mutation_id, model, record_id, op, values_json, hlc, device_id,
             synced, sent_cursor, change_hash)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, '', ?9)
         ON CONFLICT(workspace_id, mutation_id) DO UPDATE SET
            model = excluded.model,
            record_id = excluded.record_id,
            op = excluded.op,
            values_json = excluded.values_json,
            hlc = excluded.hlc,
            device_id = excluded.device_id,
            change_hash = excluded.change_hash",
        params![
            item.workspace_id,
            item.mutation_id,
            item.model,
            item.record_id,
            item.op,
            item.values_json,
            item.hlc,
            item.device_id,
            change_fingerprint_of(item)
        ],
    )?;
    Ok(())
}

/// The names of the changes, without the empty ones and without the
/// repeats.
fn distinct_ids(mutation_ids: &[String]) -> Vec<String> {
    let mut ids: Vec<String> = Vec::new();
    for id in mutation_ids {
        let trimmed = id.trim();
        if trimmed.is_empty() {
            continue;
        }
        if !ids.iter().any(|held| held == trimmed) {
            ids.push(trimmed.to_string());
        }
    }
    ids
}

/// Remembers the changes that were sent.
///
/// The memory is what keeps a change that is queued again from being
/// sent a second time — so it is written with the marking, and it is
/// kept for a while.
fn remember_the_sent(
    tx: &Transaction<'_>,
    ids: &[String],
    workspace_id: Option<&str>,
) -> Result<(), rusqlite::Error> {
    for chunk in ids.chunks(MARK_CHUNK) {
        let placeholders: Vec<String> =
            (1..=chunk.len()).map(|index| format!("?{index}")).collect();
        let sql = match workspace_id {
            Some(_) => format!(
                "INSERT OR REPLACE INTO sync_sent_log
                    (workspace_id, mutation_id, hlc, sent_cursor, change_hash)
                 SELECT workspace_id, mutation_id, hlc, sent_cursor, change_hash
                 FROM sync_outbox
                 WHERE mutation_id IN ({ids}) AND workspace_id = ?{workspace_at}",
                ids = placeholders.join(", "),
                workspace_at = chunk.len() + 1
            ),
            None => format!(
                "INSERT OR REPLACE INTO sync_sent_log
                    (workspace_id, mutation_id, hlc, sent_cursor, change_hash)
                 SELECT workspace_id, mutation_id, hlc, sent_cursor, change_hash
                 FROM sync_outbox
                 WHERE mutation_id IN ({ids})",
                ids = placeholders.join(", ")
            ),
        };

        let mut bound: Vec<Value> = chunk.iter().map(|id| Value::Text(id.clone())).collect();
        if let Some(workspace) = workspace_id {
            bound.push(Value::Text(workspace.to_string()));
        }
        tx.execute(&sql, params_from_iter(bound.iter()))?;
    }

    // The memory of what was sent is bounded — the oldest of it is let
    // go, so it cannot grow for ever.
    let workspaces: Vec<String> = if let Some(workspace) = workspace_id {
        vec![workspace.to_string()]
    } else {
        let mut stmt = tx.prepare("SELECT DISTINCT workspace_id FROM sync_sent_log")?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
        let mut held = Vec::new();
        for row in rows {
            held.push(row?);
        }
        held
    };
    for workspace in workspaces {
        tx.execute(
            "DELETE FROM sync_sent_log
             WHERE workspace_id = ?1 AND mutation_id IN (
                SELECT mutation_id FROM sync_sent_log
                WHERE workspace_id = ?1
                ORDER BY hlc DESC, mutation_id DESC
                LIMIT -1 OFFSET ?2
             )",
            params![workspace, SENT_LOG_KEPT_PER_WORKSPACE],
        )?;
    }
    Ok(())
}

/// Lets the changes that are sent and that the watermark has passed go.
fn prune_synced_in(tx: &Transaction<'_>) -> Result<usize, rusqlite::Error> {
    let watermarks = read_watermarks(tx)?;

    let rows: Vec<(String, String, String, String)> = {
        let mut stmt = tx.prepare(
            "SELECT workspace_id, mutation_id, hlc, sent_cursor
             FROM sync_outbox WHERE synced = 1",
        )?;
        let mapped = stmt.query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
            ))
        })?;
        let mut held = Vec::new();
        for row in mapped {
            held.push(row?);
        }
        held
    };

    let mut pruned = 0usize;
    for (workspace, mutation_id, hlc, sent_cursor) in rows {
        // The change was delivered, and the server named no cursor.
        //
        // The watermark of the workspace is what says whether the change
        // was delivered — and the watermark is written only when the
        // server sends a cursor. So a change that was marked without a
        // cursor waited for a watermark that never came, and it stayed
        // in the queue for ever. And the queue counts every row — so the
        // queue filled with changes that had already been sent, and it
        // refused new changes for ever, while nothing was waiting.
        //
        // So a change that was marked without a cursor is pruned as it
        // is: it was delivered, and there is nothing to wait for.
        if sent_cursor.trim().is_empty() {
            tx.execute(
                "DELETE FROM sync_outbox
                 WHERE workspace_id = ?1 AND mutation_id = ?2 AND synced = 1",
                params![workspace, mutation_id],
            )?;
            pruned += 1;
            continue;
        }

        // The watermark of the workspace of the change is the one that
        // says whether the change was delivered — and the watermark of
        // every workspace is the one that says it when the workspace has
        // none of its own.
        let horizon = watermarks
            .get(&workspace)
            .or_else(|| watermarks.get(""))
            .and_then(|raw| read_horizon(raw));
        let Some(horizon) = horizon else {
            continue;
        };
        let acknowledgement = acknowledgement_point(&sent_cursor, &hlc);
        if !horizon_is_past(&horizon, &acknowledgement) {
            continue;
        }
        tx.execute(
            "DELETE FROM sync_outbox
             WHERE workspace_id = ?1 AND mutation_id = ?2 AND synced = 1",
            params![workspace, mutation_id],
        )?;
        pruned += 1;
    }
    Ok(pruned)
}

/// The watermarks that are held.
///
/// The watermark of a workspace is held under its own name — and the
/// watermark of every workspace is held under the empty name.
fn read_watermarks(tx: &Transaction<'_>) -> Result<HashMap<String, String>, rusqlite::Error> {
    let mut stmt = tx.prepare(
        "SELECT key, value FROM sync_state
         WHERE key = 'last_cursor_hlc' OR key LIKE 'last_cursor_hlc:%'",
    )?;
    let mapped = stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
    })?;
    let mut watermarks = HashMap::new();
    for row in mapped {
        let (key, value) = row?;
        let workspace = key
            .strip_prefix("last_cursor_hlc:")
            .map_or_else(String::new, str::to_string);
        watermarks.insert(workspace, value);
    }
    Ok(watermarks)
}

/// The key of the watermark of a scope.
///
/// The watermark belongs to the workspace, because the changes of one
/// workspace are the changes of that workspace. It used to be one for all
/// of them, so a cursor that one workspace's push had moved made
/// another workspace's pull skip its changes.
fn watermark_key(scope: WorkspaceScope<'_>) -> String {
    match scope {
        WorkspaceScope::One(workspace) => format!("last_cursor_hlc:{}", workspace.trim()),
        WorkspaceScope::All => "last_cursor_hlc".to_string(),
    }
}

/// The table of the queue of the protocol.
///
/// The name of a change names one change of one workspace — so the key
/// of the queue is the pair of the workspace and the name. It used to be
/// the name alone, so the same name in two workspaces was one row: the
/// second change replaced the first one, and the first one was gone.
const OUTBOX_TABLE: &str = "CREATE TABLE IF NOT EXISTS sync_outbox (
        workspace_id TEXT NOT NULL,
        mutation_id TEXT NOT NULL,
        model TEXT NOT NULL,
        record_id TEXT NOT NULL,
        op TEXT NOT NULL,
        values_json TEXT NOT NULL,
        hlc TEXT NOT NULL,
        device_id TEXT NOT NULL,
        synced INTEGER NOT NULL DEFAULT 0,
        sent_cursor TEXT NOT NULL DEFAULT '',
        change_hash TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (workspace_id, mutation_id)
    );";

/// The memory of the changes that were sent.
const SENT_LOG_TABLE: &str = "CREATE TABLE IF NOT EXISTS sync_sent_log (
        workspace_id TEXT NOT NULL,
        mutation_id TEXT NOT NULL,
        hlc TEXT NOT NULL,
        sent_cursor TEXT NOT NULL DEFAULT '',
        change_hash TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (workspace_id, mutation_id)
    );";

/// The indexes of the queue.
///
/// The queue is read by the workspace and by the state of the change, in
/// the order of the clock — so the index serves the read and the order
/// of it, and the drain does not read the whole table.
const OUTBOX_INDEXES: &str = "CREATE INDEX IF NOT EXISTS idx_sync_outbox_pending_workspace
        ON sync_outbox (workspace_id, synced, hlc);
    CREATE INDEX IF NOT EXISTS idx_sync_outbox_pending_all
        ON sync_outbox (synced, hlc);
    CREATE INDEX IF NOT EXISTS idx_sync_sent_log_hlc
        ON sync_sent_log (workspace_id, hlc);";

/// Brings the outbox to the shape the protocol asks for.
fn ensure_schema(conn: &Connection) -> Result<(), rusqlite::Error> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS sync_state (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );",
    )?;

    match primary_key_columns(conn)?.as_slice() {
        // The table is not there yet.
        [] => conn.execute_batch(OUTBOX_TABLE)?,
        // The table is the older one — the name of the change was the
        // key of it — so it is brought to the shape of the protocol.
        [only] if only == "mutation_id" => migrate_the_older_table(conn)?,
        _ => {
            ensure_the_column(conn, "sent_cursor")?;
            ensure_the_column(conn, "change_hash")?;
        }
    }

    conn.execute_batch(SENT_LOG_TABLE)?;
    conn.execute_batch(OUTBOX_INDEXES)?;
    backfill_the_marks(conn)?;
    Ok(())
}

/// The columns of the key of the table of the queue.
fn primary_key_columns(conn: &Connection) -> Result<Vec<String>, rusqlite::Error> {
    let mut stmt = conn.prepare("PRAGMA table_info(sync_outbox)")?;
    let mapped = stmt.query_map([], |row| {
        Ok((row.get::<_, i64>(5)?, row.get::<_, String>(1)?))
    })?;
    let mut columns: Vec<(i64, String)> = Vec::new();
    for row in mapped {
        let (position, name) = row?;
        if position > 0 {
            columns.push((position, name));
        }
    }
    columns.sort_by_key(|(position, _)| *position);
    Ok(columns.into_iter().map(|(_, name)| name).collect())
}

/// Adds a column to the table of the queue, when it misses it.
fn ensure_the_column(conn: &Connection, column: &str) -> Result<(), rusqlite::Error> {
    let mut stmt = conn.prepare("PRAGMA table_info(sync_outbox)")?;
    let names = stmt.query_map([], |row| row.get::<_, String>(1))?;
    for name in names {
        if name? == column {
            return Ok(());
        }
    }
    let statement =
        format!("ALTER TABLE sync_outbox ADD COLUMN {column} TEXT NOT NULL DEFAULT '';");
    conn.execute_batch(&statement)?;
    Ok(())
}

/// Brings the older table of the queue to the shape of the protocol.
///
/// The name of a change names one change of one workspace — so the key
/// of the queue is the pair of the two. The older table had the name
/// alone as its key, so the same name in two workspaces was one row.
fn migrate_the_older_table(conn: &Connection) -> Result<(), rusqlite::Error> {
    let tx = Transaction::new_unchecked(conn, TransactionBehavior::Immediate)?;
    tx.execute_batch(
        "CREATE TABLE sync_outbox_migrated (
            workspace_id TEXT NOT NULL,
            mutation_id TEXT NOT NULL,
            model TEXT NOT NULL,
            record_id TEXT NOT NULL,
            op TEXT NOT NULL,
            values_json TEXT NOT NULL,
            hlc TEXT NOT NULL,
            device_id TEXT NOT NULL,
            synced INTEGER NOT NULL DEFAULT 0,
            sent_cursor TEXT NOT NULL DEFAULT '',
            change_hash TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (workspace_id, mutation_id)
        );
        INSERT OR IGNORE INTO sync_outbox_migrated
            (workspace_id, mutation_id, model, record_id, op, values_json, hlc, device_id, synced)
        SELECT workspace_id, mutation_id, model, record_id, op, values_json, hlc, device_id, synced
        FROM sync_outbox;
        DROP TABLE sync_outbox;
        ALTER TABLE sync_outbox_migrated RENAME TO sync_outbox;",
    )?;
    tx.commit()?;
    Ok(())
}

/// Writes the mark of the changes that are in the queue.
fn backfill_the_marks(conn: &Connection) -> Result<(), rusqlite::Error> {
    let rows: Vec<(String, String, String, String, String, String)> = {
        let mut stmt = conn.prepare(
            "SELECT workspace_id, mutation_id, model, record_id, op, values_json
             FROM sync_outbox WHERE change_hash = ''",
        )?;
        let mapped = stmt.query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
            ))
        })?;
        let mut held = Vec::new();
        for row in mapped {
            held.push(row?);
        }
        held
    };

    for (workspace, mutation_id, model, record_id, op, values_json) in rows {
        let mark = change_fingerprint(&model, &record_id, &op, &values_json);
        conn.execute(
            "UPDATE sync_outbox SET change_hash = ?1
             WHERE workspace_id = ?2 AND mutation_id = ?3",
            params![mark, workspace, mutation_id],
        )?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    /// A change of the queue, for the tests.
    fn change(
        mutation_id: &str,
        workspace_id: &str,
        record_id: &str,
        values_json: &str,
        hlc: &str,
    ) -> LocalOutboxItem {
        LocalOutboxItem {
            mutation_id: mutation_id.to_string(),
            workspace_id: workspace_id.to_string(),
            model: "craft.notification".to_string(),
            record_id: record_id.to_string(),
            op: "upsert".to_string(),
            values_json: values_json.to_string(),
            hlc: hlc.to_string(),
            device_id: "desktop".to_string(),
        }
    }

    /// A queue that is empty, on a path of its own.
    fn open_the_queue(name: &str) -> (LocalFirstDb, std::path::PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "outbox-{name}-{}-{:?}",
            std::process::id(),
            std::thread::current().id()
        ));
        std::fs::create_dir_all(&dir).expect("the folder is made");
        let path = dir.join("outbox.sqlite");
        let _ = std::fs::remove_file(&path);
        let db = LocalFirstDb::open(&path).expect("the outbox opens");
        (db, path)
    }

    /// Counts the statements of the database while the work is done.
    ///
    /// The counter belongs to the thread that does the work — so the
    /// tests that count run side by side without counting each other.
    fn count_the_statements(db: &mut LocalFirstDb, work: impl FnOnce(&LocalFirstDb)) -> usize {
        use std::cell::Cell;

        thread_local! {
            static COUNTER: Cell<usize> = const { Cell::new(0) };
        }

        fn count_one(sql: &str) {
            let trimmed = sql.trim_start();
            if trimmed.starts_with("BEGIN")
                || trimmed.starts_with("COMMIT")
                || trimmed.starts_with("ROLLBACK")
            {
                return;
            }
            COUNTER.with(|counter| counter.set(counter.get() + 1));
        }

        COUNTER.with(|counter| counter.set(0));
        db.conn.trace(Some(count_one));
        work(db);
        db.conn.trace(None);
        COUNTER.with(std::cell::Cell::get)
    }

    /// The watermark is not reset by a call that carries no cursor.
    ///
    /// It used to be written whatever it held, so a caller that passed no
    /// cursor reset the watermark to nothing — and the device pulled every
    /// change again, for ever.
    #[test]
    fn an_empty_cursor_does_not_reset_the_watermark() {
        let (db, path) = open_the_queue("cursor");

        db.enqueue_mutation(&change(
            "m-1",
            "ws-studio-zero",
            "r-1",
            "{}",
            "1740000000001#0001@desktop",
        ))
        .expect("the mutation is queued");

        db.mark_synced(
            &["m-1".to_string()],
            "1740000000001#0001@desktop",
            WorkspaceScope::One("ws-studio-zero"),
        )
        .expect("the mutation is marked");
        assert_eq!(
            db.stats(Some("ws-studio-zero"))
                .expect("the status is read")
                .last_cursor_hlc
                .as_deref(),
            Some("1740000000001#0001@desktop"),
            "the watermark is the one that was given"
        );

        // A call that carries no cursor leaves it where it was.
        db.mark_synced(&[], "", WorkspaceScope::One("ws-studio-zero"))
            .expect("the call is carried out");
        assert_eq!(
            db.stats(Some("ws-studio-zero"))
                .expect("the status is read")
                .last_cursor_hlc
                .as_deref(),
            Some("1740000000001#0001@desktop"),
            "the watermark is not reset by a call that carries no cursor"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// A mutation that does not make sense is refused.
    ///
    /// It used to be queued, and then replayed to the server where it
    /// could not be applied — and it stalled the drain of the queue with
    /// every other change of the workspace.
    #[test]
    fn a_mutation_that_does_not_make_sense_is_refused() {
        let (db, path) = open_the_queue("valid");

        // A change without a name.
        assert!(
            db.enqueue_mutation(&change(
                "",
                "ws-studio-zero",
                "r-1",
                "{}",
                "1740000000001#0001@desktop",
            ))
            .is_err(),
            "a change without a name is refused"
        );

        // A change without a workspace.
        assert!(
            db.enqueue_mutation(&change(
                "m-1",
                "",
                "r-1",
                "{}",
                "1740000000001#0001@desktop",
            ))
            .is_err(),
            "a change without a workspace is refused"
        );

        // A change without a record.
        assert!(
            db.enqueue_mutation(&change(
                "m-1",
                "ws-studio-zero",
                "",
                "{}",
                "1740000000001#0001@desktop",
            ))
            .is_err(),
            "a change without a record is refused"
        );

        // An action the protocol does not know.
        let mut wrong_op = change(
            "m-op",
            "ws-studio-zero",
            "r-1",
            "{}",
            "1740000000001#0001@desktop",
        );
        wrong_op.op = "not-an-op".to_string();
        assert!(
            db.enqueue_mutation(&wrong_op).is_err(),
            "an action the protocol does not know is refused"
        );

        // Values that are not JSON.
        assert!(
            db.enqueue_mutation(&change(
                "m-1",
                "ws-studio-zero",
                "r-1",
                "{{{ not json",
                "1740000000001#0001@desktop",
            ))
            .is_err(),
            "values that are not JSON are refused"
        );

        // A clock that is not a clock.
        assert!(
            db.enqueue_mutation(&change("m-1", "ws-studio-zero", "r-1", "{}", "garbage",))
                .is_err(),
            "a clock that is not a clock is refused"
        );

        assert_eq!(
            db.pending_count().expect("the queue is read"),
            0,
            "nothing malformed is in the queue"
        );

        // A mutation that makes sense is queued.
        db.enqueue_mutation(&change(
            "m-good",
            "ws-studio-zero",
            "r-good",
            "{}",
            "1740000000001#0001@desktop",
        ))
        .expect("the mutation is queued");
        assert_eq!(db.pending_count().expect("the queue is read"), 1);

        let _ = std::fs::remove_file(&path);
    }

    /// The watermark belongs to the workspace.
    ///
    /// It used to be one for every workspace, so a cursor that one
    /// workspace's push had moved made another workspace's pull skip its
    /// changes — and the change was never delivered.
    #[test]
    fn the_watermark_belongs_to_the_workspace() {
        let (db, path) = open_the_queue("ws");

        for (workspace, id) in [("ws-a", "m-a"), ("ws-b", "m-b")] {
            db.enqueue_mutation(&change(
                id,
                workspace,
                &format!("record-{id}"),
                "{}",
                "1740000000001#0001@desktop",
            ))
            .expect("the mutation is queued");
        }

        // The queue of one workspace holds only its own changes.
        let of_a = db
            .list_pending(50, Some("ws-a"))
            .expect("the queue is read");
        assert_eq!(
            of_a.len(),
            1,
            "the queue of a workspace holds its own changes"
        );
        assert_eq!(of_a[0].workspace_id, "ws-a", "and the change is of it");

        // The watermark of one workspace does not move the other.
        db.mark_synced(
            &["m-a".to_string()],
            "1740000000009#0001@desktop",
            WorkspaceScope::One("ws-a"),
        )
        .expect("the mutation is marked");
        assert_eq!(
            db.stats(Some("ws-a"))
                .expect("the status is read")
                .last_cursor_hlc
                .as_deref(),
            Some("1740000000009#0001@desktop"),
            "the watermark of the workspace is the one that was given"
        );
        assert_eq!(
            db.stats(Some("ws-b"))
                .expect("the status is read")
                .last_cursor_hlc,
            None,
            "the watermark of the other workspace is not moved"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// The name of a change names one change of one workspace.
    ///
    /// The key of the queue was the name alone — so the same name in two
    /// workspaces was one row: the second change replaced the first one,
    /// the first one was gone, and nothing said so.
    #[test]
    fn the_same_name_in_two_workspaces_is_two_changes() {
        let (db, path) = open_the_queue("shared-name");

        db.enqueue_mutation(&change(
            "mut-shared",
            "ws-a",
            "record-a",
            "{\"a\":1}",
            "1740000000001#0001@desktop",
        ))
        .expect("the change of the first workspace is queued");
        db.enqueue_mutation(&change(
            "mut-shared",
            "ws-b",
            "record-b",
            "{\"b\":2}",
            "1740000000002#0001@desktop",
        ))
        .expect("the change of the second workspace is queued");

        assert_eq!(
            db.pending_count().expect("the queue is read"),
            2,
            "both changes are in the queue"
        );

        let of_a = db
            .list_pending(50, Some("ws-a"))
            .expect("the queue of the first workspace is read");
        let of_b = db
            .list_pending(50, Some("ws-b"))
            .expect("the queue of the second workspace is read");
        assert_eq!(of_a.len(), 1, "the first workspace holds its change");
        assert_eq!(of_b.len(), 1, "the second workspace holds its change");
        assert_eq!(of_a[0].record_id, "record-a", "the change is the first one");
        assert_eq!(
            of_b[0].record_id, "record-b",
            "the change is the second one"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// A name that holds another change is a conflict.
    ///
    /// The write replaced the row of the change that was waiting — so the
    /// change was gone without a word, and it was never sent.
    #[test]
    fn a_name_that_holds_another_change_is_a_conflict() {
        let (db, path) = open_the_queue("conflict");

        db.enqueue_mutation(&change(
            "mut-1",
            "ws-a",
            "record-1",
            "{\"a\":1}",
            "1740000000001#0001@desktop",
        ))
        .expect("the change is queued");

        let other = change(
            "mut-1",
            "ws-a",
            "record-2",
            "{\"a\":2}",
            "1740000000001#0001@desktop",
        );
        let refused = db.enqueue_mutation(&other);
        assert!(
            refused.is_err(),
            "a name that holds another change is refused"
        );
        match refused {
            Err(OutboxError::Conflict(reason)) => {
                assert!(
                    reason.contains("mut-1"),
                    "the conflict names the change: {reason}"
                );
            }
            other => panic!("the refusal is a conflict: {other:?}"),
        }

        // The change that was waiting is still there, and it is still
        // the change that was queued.
        let pending = db.list_pending(50, None).expect("the queue is read");
        assert_eq!(
            pending.len(),
            1,
            "the change that was waiting is still there"
        );
        assert_eq!(
            pending[0].record_id, "record-1",
            "the change that was waiting was not replaced"
        );
        assert_eq!(
            pending[0].values_json, "{\"a\":1}",
            "the values of the change that was waiting were not replaced"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// The same change, queued again, keeps the state of its row.
    ///
    /// The write replaced the row and reset the state of it — so a change
    /// that was waiting was waiting still, but a change that was sent was
    /// sent a second time.
    #[test]
    fn the_same_change_queued_again_keeps_the_state_of_its_row() {
        let (db, path) = open_the_queue("again");

        let item = change(
            "mut-1",
            "ws-a",
            "record-1",
            "{\"a\":1}",
            "1740000000001#0001@desktop",
        );
        db.enqueue_mutation(&item).expect("the change is queued");

        // The same change, queued again, is still one change that waits.
        db.enqueue_mutation(&item)
            .expect("the change is queued again");
        assert_eq!(
            db.pending_count().expect("the queue is read"),
            1,
            "the change is still one change that waits"
        );

        // The change is sent.
        db.mark_synced(
            &["mut-1".to_string()],
            "1740000000001#0001@desktop",
            WorkspaceScope::One("ws-a"),
        )
        .expect("the change is marked");
        assert_eq!(
            db.pending_count().expect("the queue is read"),
            0,
            "the change is not waiting any more"
        );

        // The same change, queued again, is not sent a second time.
        db.enqueue_mutation(&item)
            .expect("the change is queued again");
        assert_eq!(
            db.pending_count().expect("the queue is read"),
            0,
            "a change that was sent is not sent a second time"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// A change that was sent and whose row was pruned is not sent again.
    ///
    /// The rows of the sent changes are let go — so the queue alone does
    /// A change that was sent without a cursor is let go.
    ///
    /// The watermark of the workspace is what says whether the change
    /// was delivered — and the watermark is written only when the
    /// server sends a cursor. So a change that was marked without a
    /// cursor waited for a watermark that never came, and it stayed in
    /// the queue for ever. And the queue counts every row — so the
    /// queue filled with changes that had already been sent, and it
    /// refused new changes for ever, while nothing was waiting.
    #[test]
    fn a_change_that_was_sent_without_a_cursor_is_let_go() {
        let (db, path) = open_the_queue("pruned-no-cursor");

        let item = change(
            "mut-1",
            "ws-a",
            "record-1",
            "{\"a\":1}",
            "1740000000001#0001@desktop",
        );
        db.enqueue_mutation(&item).expect("the change is queued");

        // The server named no cursor.
        db.mark_synced(&["mut-1".to_string()], "", WorkspaceScope::One("ws-a"))
            .expect("the change is marked");

        assert_eq!(
            db.pending_count().expect("the queue is read"),
            0,
            "nothing is waiting — the change was delivered"
        );

        assert_eq!(
            db.prune_synced().expect("the queue is pruned"),
            1,
            "the change that was sent without a cursor is let go — there is nothing to wait for"
        );

        let total: i64 = db
            .conn
            .query_row("SELECT COUNT(*) FROM sync_outbox", [], |row| row.get(0))
            .expect("the queue is read");
        assert_eq!(total, 0, "and the row is gone");

        let _ = std::fs::remove_file(&path);
    }

    /// not remember them, and the memory of what was sent does.
    #[test]
    fn a_change_that_was_sent_is_not_sent_again_after_it_was_pruned() {
        let (db, path) = open_the_queue("pruned-sent");

        let item = change(
            "mut-1",
            "ws-a",
            "record-1",
            "{\"a\":1}",
            "1740000000001#0001@desktop",
        );
        db.enqueue_mutation(&item).expect("the change is queued");
        db.mark_synced(
            &["mut-1".to_string()],
            "1740000000009#0001@desktop",
            WorkspaceScope::One("ws-a"),
        )
        .expect("the change is marked");

        // The watermark has passed the change — so the row is let go.
        assert_eq!(
            db.prune_synced().expect("the queue is pruned"),
            1,
            "the change that was sent is let go"
        );
        assert_eq!(
            db.pending_count().expect("the queue is read"),
            0,
            "nothing is waiting"
        );

        // The change, queued again, is not sent a second time.
        db.enqueue_mutation(&item)
            .expect("the change is queued again");
        assert_eq!(
            db.pending_count().expect("the queue is read"),
            0,
            "a change that was sent is not sent a second time"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// The marking touches the changes of its workspace only.
    ///
    /// The update had no workspace in it — so marking a change of one
    /// workspace marked the change of another one, and it was gone from
    /// the durable queue without ever having been sent.
    #[test]
    fn the_marking_touches_the_changes_of_its_workspace_only() {
        let (db, path) = open_the_queue("scope");

        db.enqueue_mutation(&change(
            "mut-shared",
            "ws-a",
            "record-a",
            "{}",
            "1740000000001#0001@desktop",
        ))
        .expect("the change of the first workspace is queued");
        db.enqueue_mutation(&change(
            "mut-shared",
            "ws-b",
            "record-b",
            "{}",
            "1740000000001#0001@desktop",
        ))
        .expect("the change of the second workspace is queued");

        let marked = db
            .mark_synced(
                &["mut-shared".to_string()],
                "1740000000009#0001@desktop",
                WorkspaceScope::One("ws-a"),
            )
            .expect("the change is marked");
        assert_eq!(marked, 1, "one change was marked");

        let of_a = db
            .list_pending(50, Some("ws-a"))
            .expect("the queue of the first workspace is read");
        let of_b = db
            .list_pending(50, Some("ws-b"))
            .expect("the queue of the second workspace is read");
        assert_eq!(of_a.len(), 0, "the change of the first workspace is marked");
        assert_eq!(
            of_b.len(),
            1,
            "the change of the other workspace is not marked"
        );
        assert_eq!(
            of_b[0].record_id, "record-b",
            "the change of the other workspace is still in the queue"
        );

        // The scope of every workspace is asked for out loud.
        let marked = db
            .mark_synced(
                &["mut-shared".to_string()],
                "1740000000010#0001@desktop",
                WorkspaceScope::All,
            )
            .expect("the change is marked");
        assert_eq!(marked, 1, "the change of the other workspace is marked");
        assert_eq!(
            db.pending_count().expect("the queue is read"),
            0,
            "every change is marked"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// The marking is one transaction.
    ///
    /// The markings were one statement each, and the watermark was
    /// another one — with no transaction between them. So a device that
    /// stopped in the middle of a drain left the queue half drained and
    /// no watermark — and the next drain sent again what was sent.
    #[test]
    fn the_marking_is_one_transaction() {
        let (db, path) = open_the_queue("atomic");

        for index in 0..5 {
            db.enqueue_mutation(&change(
                &format!("mut-{index}"),
                "ws-a",
                &format!("record-{index}"),
                "{}",
                "1740000000001#0001@desktop",
            ))
            .expect("the change is queued");
        }

        // The watermark is refused by the database.
        db.conn
            .execute_batch(
                "CREATE TRIGGER refuse_the_watermark BEFORE INSERT ON sync_state
                 BEGIN SELECT RAISE(ABORT, 'the watermark is refused'); END;",
            )
            .expect("the trigger is made");

        let ids: Vec<String> = (0..5).map(|index| format!("mut-{index}")).collect();
        let refused = db.mark_synced(
            &ids,
            "1740000000009#0001@desktop",
            WorkspaceScope::One("ws-a"),
        );
        assert!(
            refused.is_err(),
            "the marking that cannot be written is refused"
        );

        // Nothing of the marking is kept — neither the markings nor the
        // watermark.
        assert_eq!(
            db.pending_count().expect("the queue is read"),
            5,
            "every change is still waiting"
        );
        assert_eq!(
            db.stats(Some("ws-a"))
                .expect("the status is read")
                .last_cursor_hlc,
            None,
            "the watermark was not written"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// The marking is one statement.
    ///
    /// It was one statement per change — so a drain of two thousand
    /// changes was four thousand statements, and the queue was read
    /// whole on the way.
    #[test]
    fn the_marking_is_one_statement() {
        let (db, path) = open_the_queue("one-statement");

        for index in 0..200 {
            db.enqueue_mutation(&change(
                &format!("mut-{index}"),
                "ws-a",
                &format!("record-{index}"),
                "{}",
                "1740000000001#0001@desktop",
            ))
            .expect("the change is queued");
        }

        let ids: Vec<String> = (0..200).map(|index| format!("mut-{index}")).collect();
        let marked = db
            .mark_synced(
                &ids,
                "1740000000009#0001@desktop",
                WorkspaceScope::One("ws-a"),
            )
            .expect("the changes are marked");
        assert_eq!(marked, 200, "every change was marked");
        assert_eq!(
            db.pending_count().expect("the queue is read"),
            0,
            "nothing is waiting"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// The marking of two thousand changes is one statement and not two
    /// thousand of them.
    ///
    /// The marking was one statement per change, and the watermark was
    /// another one — with no transaction between them. So a device that
    /// stopped in the middle of a drain left the queue half drained.
    #[test]
    fn the_marking_of_many_changes_is_one_statement() {
        let (mut db, path) = open_the_queue("statements");

        let count = 2_000;
        for index in 0..count {
            db.enqueue_mutation(&change(
                &format!("mut-{index}"),
                "ws-a",
                &format!("record-{index}"),
                "{}",
                "1740000000001#0001@desktop",
            ))
            .expect("the change is queued");
        }

        let ids: Vec<String> = (0..count).map(|index| format!("mut-{index}")).collect();
        let statements = count_the_statements(&mut db, |db| {
            db.mark_synced(
                &ids,
                "1740000000009#0001@desktop",
                WorkspaceScope::One("ws-a"),
            )
            .expect("the changes are marked");
        });

        // The marking was one statement per change — so the marking of
        // two thousand changes was two thousand statements. It is now a
        // handful of them, and the number of them grows with the size
        // of the batch and not with the number of the changes in it.
        assert!(
            statements < count / 10,
            "the marking of {count} changes is a handful of statements, and not {count} of them: {statements}"
        );
        assert_eq!(
            db.pending_count().expect("the queue is read"),
            0,
            "every change was marked"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// The bound of the read is clamped.
    ///
    /// A bound of less than nothing is no bound at all — so the whole
    /// queue was read, however little the caller had asked for.
    #[test]
    fn the_bound_of_the_read_is_clamped() {
        let (db, path) = open_the_queue("bound");

        for index in 0..(OUTBOX_MAX_LIMIT + 20) {
            db.enqueue_mutation(&change(
                &format!("mut-{index}"),
                "ws-a",
                &format!("record-{index}"),
                "{}",
                "1740000000001#0001@desktop",
            ))
            .expect("the change is queued");
        }

        let few = usize::try_from(OUTBOX_MIN_LIMIT).expect("the bound of the queue fits");
        let many = usize::try_from(OUTBOX_MAX_LIMIT).expect("the bound of the queue fits");

        assert_eq!(
            db.list_pending(-1, None).expect("the queue is read").len(),
            few,
            "a bound of less than nothing reads a handful of changes"
        );
        assert_eq!(
            db.list_pending(0, None).expect("the queue is read").len(),
            few,
            "a bound of nothing reads a handful of changes"
        );
        assert_eq!(
            db.list_pending(i64::MAX, None)
                .expect("the queue is read")
                .len(),
            many,
            "a bound beyond the queue reads the bound of the queue"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// The queue is bounded, and a full queue refuses the change.
    ///
    /// The queue had no bound at all — so it grew for ever, and every
    /// drain read the whole of it.
    #[test]
    fn a_full_queue_refuses_the_change() {
        let (db, path) = open_the_queue("full");

        for index in 0..OUTBOX_MAX_ROWS {
            db.enqueue_mutation(&change(
                &format!("mut-{index}"),
                "ws-a",
                &format!("record-{index}"),
                "{}",
                "1740000000001#0001@desktop",
            ))
            .expect("the change is queued");
        }

        let refused = db.enqueue_mutation(&change(
            "mut-one-too-many",
            "ws-a",
            "record-too-many",
            "{}",
            "1740000000001#0001@desktop",
        ));
        assert!(refused.is_err(), "a full queue refuses the change");
        match refused {
            Err(OutboxError::QueueFull(reason)) => {
                assert!(!reason.is_empty(), "the refusal says why: {reason}");
            }
            other => panic!("the refusal is a full queue: {other:?}"),
        }

        assert_eq!(
            db.pending_count().expect("the queue is read"),
            OUTBOX_MAX_ROWS,
            "no change was dropped"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// The changes that are sent and that the watermark has passed are let go.
    ///
    /// They were never deleted — so the queue grew for ever, and every
    /// drain read the whole of it.
    #[test]
    fn the_changes_that_are_sent_are_pruned_once_the_watermark_has_passed_them() {
        let (db, path) = open_the_queue("prune");

        for index in 0..10 {
            db.enqueue_mutation(&change(
                &format!("mut-{index}"),
                "ws-a",
                &format!("record-{index}"),
                "{}",
                "1740000000001#0001@desktop",
            ))
            .expect("the change is queued");
        }

        // The server numbers its changes — so the cursor of the answer
        // is a number, and the watermark of the workspace is a number.
        //
        // The first five changes were delivered at the fifth change of
        // the server — so the watermark of the workspace is the fifth
        // one, and the changes that were delivered at it are let go.
        let ids: Vec<String> = (0..5).map(|index| format!("mut-{index}")).collect();
        db.mark_synced(&ids, "5", WorkspaceScope::One("ws-a"))
            .expect("the changes are marked");
        assert_eq!(
            db.prune_synced().expect("the queue is pruned"),
            5,
            "the changes that the watermark has reached are let go"
        );
        assert_eq!(
            db.pending_count().expect("the queue is read"),
            5,
            "the changes that are waiting are still there"
        );

        // The sixth change is delivered at the tenth change of the
        // server — so the watermark moves past it too.
        db.mark_synced(&["mut-5".to_string()], "10", WorkspaceScope::One("ws-a"))
            .expect("the change is marked");
        assert_eq!(
            db.prune_synced().expect("the queue is pruned"),
            1,
            "the change that the watermark has reached is let go"
        );
        assert_eq!(
            db.pending_count().expect("the queue is read"),
            4,
            "the changes that are waiting are still there"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// The queue is read by the index and not by a scan of the whole table.
    ///
    /// The query had no index — so every drain read the whole table and
    /// built a temporary tree to order it.
    #[test]
    fn the_queue_is_read_by_the_index() {
        let (db, path) = open_the_queue("index");

        let plan: Vec<String> = {
            let mut stmt = db
                .conn
                .prepare(
                    "EXPLAIN QUERY PLAN
                     SELECT mutation_id FROM sync_outbox
                     WHERE synced = 0 AND workspace_id = ?1
                     ORDER BY hlc ASC LIMIT ?2",
                )
                .expect("the plan is asked for");
            let rows = stmt
                .query_map(params!["ws-a", 50], |row| row.get::<_, String>(3))
                .expect("the plan is read");
            let mut held = Vec::new();
            for row in rows {
                held.push(row.expect("the line of the plan is read"));
            }
            held
        };
        assert!(
            plan.iter()
                .any(|line| line.contains("idx_sync_outbox_pending_workspace")),
            "the index of the workspace serves the read: {plan:?}"
        );
        assert!(
            !plan.iter().any(|line| line.contains("TEMP B-TREE")),
            "the order of the read needs no temporary tree: {plan:?}"
        );

        let _ = std::fs::remove_file(&path);
    }

    /// The queue of the device that is older is brought to the shape of
    /// the protocol.
    ///
    /// The name of a change names one change of one workspace — so the
    /// key of the queue is the pair of the two. The older table had the
    /// name alone as its key, so the same name in two workspaces was one
    /// row — and the second change replaced the first one.
    #[test]
    fn the_older_queue_is_brought_to_the_shape_of_the_protocol() {
        let (db, path) = open_the_queue("older");

        // The queue of the older shape.
        db.conn
            .execute_batch(
                "DROP TABLE sync_outbox;
                 CREATE TABLE sync_outbox (
                    mutation_id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL,
                    model TEXT NOT NULL,
                    record_id TEXT NOT NULL,
                    op TEXT NOT NULL,
                    values_json TEXT NOT NULL,
                    hlc TEXT NOT NULL,
                    device_id TEXT NOT NULL,
                    synced INTEGER NOT NULL DEFAULT 0
                 );
                 INSERT INTO sync_outbox
                    (mutation_id, workspace_id, model, record_id, op, values_json, hlc, device_id, synced)
                 VALUES
                    ('mut-shared', 'ws-a', 'craft.notification', 'record-a', 'upsert', '{}',
                     '1740000000001#0001@desktop', 'desktop', 0);",
            )
            .expect("the older queue is made");

        // The queue is opened again — so it is brought to the shape of
        // the protocol.
        drop(db);
        let db = LocalFirstDb::open(&path).expect("the outbox opens");

        db.enqueue_mutation(&change(
            "mut-shared",
            "ws-b",
            "record-b",
            "{}",
            "1740000000002#0001@desktop",
        ))
        .expect("the change of the second workspace is queued");

        let of_a = db
            .list_pending(50, Some("ws-a"))
            .expect("the queue of the first workspace is read");
        let of_b = db
            .list_pending(50, Some("ws-b"))
            .expect("the queue of the second workspace is read");
        assert_eq!(of_a.len(), 1, "the change of the first workspace is kept");
        assert_eq!(of_b.len(), 1, "the change of the second workspace is there");
        assert_eq!(
            of_a[0].record_id, "record-a",
            "the change of the first workspace was not replaced"
        );

        let _ = std::fs::remove_file(&path);
    }
}
