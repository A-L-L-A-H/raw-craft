//! Durable local SQLite outbox + HLC watermark store for CRAFT Desktop Tauri v2.

use craft_sync_core::Hlc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::Path;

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

impl LocalFirstDb {
    pub fn open(db_path: &Path) -> Result<Self, rusqlite::Error> {
        let conn = Connection::open(db_path)?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS sync_outbox (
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
            CREATE TABLE IF NOT EXISTS sync_state (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );",
        )?;
        Ok(Self { conn })
    }

    /// Puts a mutation in the queue.
    ///
    /// A mutation that does not make sense is refused, so it never reaches
    /// the queue — and never stalls the drain of the queue with a change
    /// the server cannot apply.
    pub fn enqueue_mutation(&self, item: &LocalOutboxItem) -> Result<(), rusqlite::Error> {
        if !item.is_valid() {
            return Err(rusqlite::Error::InvalidParameterName(
                "the mutation is not a valid one".to_string(),
            ));
        }
        self.conn.execute(
            "INSERT OR REPLACE INTO sync_outbox
             (mutation_id, workspace_id, model, record_id, op, values_json, hlc, device_id, synced)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0)",
            params![
                item.mutation_id,
                item.workspace_id,
                item.model,
                item.record_id,
                item.op,
                item.values_json,
                item.hlc,
                item.device_id
            ],
        )?;
        Ok(())
    }

    /// The changes that are waiting to be sent.
    ///
    /// They may be narrowed to one workspace, because the changes of a
    /// workspace are the changes of that workspace — and the drain of one
    /// workspace must not consume the queue of another.
    pub fn list_pending(
        &self,
        limit: i64,
        workspace_id: Option<&str>,
    ) -> Result<Vec<LocalOutboxItem>, rusqlite::Error> {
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
                 WHERE synced = 0 AND workspace_id = ?2
                 ORDER BY hlc ASC
                 LIMIT ?1",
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
                .query_map(params![limit, workspace], read)?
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

    /// Marks the mutations as sent and moves the watermark.
    ///
    /// The watermark is only moved when there is one to move to, and only
    /// when something was actually marked. It used to be written whatever
    /// it held, so a caller that passed no cursor reset the watermark to
    /// nothing — and the device pulled every change again, for ever.
    /// Marks the changes as sent and moves the watermark of the workspace.
    ///
    /// The watermark belongs to the workspace, because the changes of one
    /// workspace are the changes of that workspace. It used to be one for
    /// all of them, so a cursor that one workspace's push had moved made
    /// another workspace's pull skip its changes.
    pub fn mark_synced(
        &self,
        mutation_ids: &[String],
        cursor_hlc: &str,
        workspace_id: Option<&str>,
    ) -> Result<usize, rusqlite::Error> {
        let mut updated = 0usize;
        for id in mutation_ids {
            updated += self.conn.execute(
                "UPDATE sync_outbox SET synced = 1 WHERE mutation_id = ?1",
                params![id],
            )?;
        }

        let cursor = cursor_hlc.trim();
        if !cursor.is_empty() && updated > 0 {
            self.conn.execute(
                "INSERT OR REPLACE INTO sync_state (key, value) VALUES (?1, ?2)",
                params![watermark_key(workspace_id), cursor],
            )?;
        }
        Ok(updated)
    }

    pub fn pending_count(&self) -> Result<i64, rusqlite::Error> {
        self.conn.query_row(
            "SELECT COUNT(*) FROM sync_outbox WHERE synced = 0",
            [],
            |r| r.get(0),
        )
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
                params![watermark_key(workspace_id)],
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

/// The key of the watermark of a workspace.
///
/// The watermark belongs to the workspace, because the changes of one
/// workspace are the changes of that workspace. It used to be one for all
/// of them, so a cursor that one workspace's push had moved made another
/// workspace's pull skip its changes.
fn watermark_key(workspace_id: Option<&str>) -> String {
    match workspace_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        Some(workspace) => format!("last_cursor_hlc:{workspace}"),
        None => "last_cursor_hlc".to_string(),
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::*;

    /// The watermark is not reset by a call that carries no cursor.
    ///
    /// It used to be written whatever it held, so a caller that passed no
    /// cursor reset the watermark to nothing — and the device pulled every
    /// change again, for ever.
    #[test]
    fn an_empty_cursor_does_not_reset_the_watermark() {
        let dir = std::env::temp_dir().join(format!("outbox-probe-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("the folder is made");
        let path = dir.join("outbox.sqlite");
        let _ = std::fs::remove_file(&path);

        let db = LocalFirstDb::open(&path).expect("the outbox opens");
        db.enqueue_mutation(&LocalOutboxItem {
            mutation_id: "m-1".to_string(),
            workspace_id: "ws-studio-zero".to_string(),
            model: "craft.notification".to_string(),
            record_id: "r-1".to_string(),
            op: "upsert".to_string(),
            values_json: "{}".to_string(),
            hlc: "1740000000001#0001@desktop".to_string(),
            device_id: "desktop".to_string(),
        })
        .expect("the mutation is queued");

        db.mark_synced(&["m-1".to_string()], "1740000000001#0001@desktop", None)
            .expect("the mutation is marked");
        assert_eq!(
            db.stats(None)
                .expect("the status is read")
                .last_cursor_hlc
                .as_deref(),
            Some("1740000000001#0001@desktop"),
            "the watermark is the one that was given"
        );

        // A call that carries no cursor leaves it where it was.
        db.mark_synced(&[], "", None)
            .expect("the call is carried out");
        assert_eq!(
            db.stats(None)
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
        let dir = std::env::temp_dir().join(format!("outbox-valid-probe-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("the folder is made");
        let path = dir.join("outbox.sqlite");
        let _ = std::fs::remove_file(&path);

        let db = LocalFirstDb::open(&path).expect("the outbox opens");

        for bad in [
            LocalOutboxItem {
                mutation_id: String::new(),
                workspace_id: "ws-studio-zero".to_string(),
                model: "craft.notification".to_string(),
                record_id: "r-1".to_string(),
                op: "upsert".to_string(),
                values_json: "{}".to_string(),
                hlc: "1740000000001#0001@desktop".to_string(),
                device_id: "desktop".to_string(),
            },
            LocalOutboxItem {
                mutation_id: "m-1".to_string(),
                workspace_id: "ws-studio-zero".to_string(),
                model: "craft.notification".to_string(),
                record_id: "r-1".to_string(),
                op: "not-an-op".to_string(),
                values_json: "{}".to_string(),
                hlc: "1740000000001#0001@desktop".to_string(),
                device_id: "desktop".to_string(),
            },
            LocalOutboxItem {
                mutation_id: "m-1".to_string(),
                workspace_id: "ws-studio-zero".to_string(),
                model: "craft.notification".to_string(),
                record_id: "r-1".to_string(),
                op: "upsert".to_string(),
                values_json: "{{{ not json".to_string(),
                hlc: "1740000000001#0001@desktop".to_string(),
                device_id: "desktop".to_string(),
            },
            LocalOutboxItem {
                mutation_id: "m-1".to_string(),
                workspace_id: "ws-studio-zero".to_string(),
                model: "craft.notification".to_string(),
                record_id: "r-1".to_string(),
                op: "upsert".to_string(),
                values_json: "{}".to_string(),
                hlc: "garbage".to_string(),
                device_id: "desktop".to_string(),
            },
        ] {
            assert!(
                db.enqueue_mutation(&bad).is_err(),
                "the mutation is refused: {:?}",
                bad.mutation_id
            );
        }

        assert_eq!(
            db.pending_count().expect("the queue is read"),
            0,
            "nothing malformed is in the queue"
        );

        // A mutation that makes sense is queued.
        db.enqueue_mutation(&LocalOutboxItem {
            mutation_id: "m-good".to_string(),
            workspace_id: "ws-studio-zero".to_string(),
            model: "craft.notification".to_string(),
            record_id: "r-good".to_string(),
            op: "upsert".to_string(),
            values_json: "{}".to_string(),
            hlc: "1740000000001#0001@desktop".to_string(),
            device_id: "desktop".to_string(),
        })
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
        let dir = std::env::temp_dir().join(format!("outbox-ws-probe-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("the folder is made");
        let path = dir.join("outbox.sqlite");
        let _ = std::fs::remove_file(&path);

        let db = LocalFirstDb::open(&path).expect("the outbox opens");
        for (workspace, id) in [("ws-a", "m-a"), ("ws-b", "m-b")] {
            db.enqueue_mutation(&LocalOutboxItem {
                mutation_id: id.to_string(),
                workspace_id: workspace.to_string(),
                model: "craft.notification".to_string(),
                record_id: format!("record-{id}"),
                op: "upsert".to_string(),
                values_json: "{}".to_string(),
                hlc: "1740000000001#0001@desktop".to_string(),
                device_id: "desktop".to_string(),
            })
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
            Some("ws-a"),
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
}
