//! Durable local SQLite outbox + HLC watermark store for CRAFT Desktop Tauri v2.

use craft_sync_core::Hlc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::Path;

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

    pub fn enqueue_mutation(&self, item: &LocalOutboxItem) -> Result<(), rusqlite::Error> {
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

    pub fn list_pending(&self, limit: i64) -> Result<Vec<LocalOutboxItem>, rusqlite::Error> {
        let mut stmt = self.conn.prepare(
            "SELECT mutation_id, workspace_id, model, record_id, op, values_json, hlc, device_id
             FROM sync_outbox
             WHERE synced = 0
             ORDER BY hlc ASC
             LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![limit], |row| {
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
        })?;

        let mut items = Vec::new();
        for item in rows {
            items.push(item?);
        }
        Ok(items)
    }

    /// Marks the mutations as sent and moves the watermark.
    ///
    /// The watermark is only moved when there is one to move to, and only
    /// when something was actually marked. It used to be written whatever
    /// it held, so a caller that passed no cursor reset the watermark to
    /// nothing — and the device pulled every change again, for ever.
    pub fn mark_synced(
        &self,
        mutation_ids: &[String],
        cursor_hlc: &str,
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
                "INSERT OR REPLACE INTO sync_state (key, value) VALUES ('last_cursor_hlc', ?1)",
                params![cursor],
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

    pub fn stats(&self) -> Result<OutboxStats, rusqlite::Error> {
        let pending_count = self.pending_count()?;
        let synced_count: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM sync_outbox WHERE synced = 1",
            [],
            |r| r.get(0),
        )?;
        let last_cursor_hlc: Option<String> = self
            .conn
            .query_row(
                "SELECT value FROM sync_state WHERE key = 'last_cursor_hlc'",
                [],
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

        db.mark_synced(&["m-1".to_string()], "1740000000001#0001@desktop")
            .expect("the mutation is marked");
        assert_eq!(
            db.stats()
                .expect("the status is read")
                .last_cursor_hlc
                .as_deref(),
            Some("1740000000001#0001@desktop"),
            "the watermark is the one that was given"
        );

        // A call that carries no cursor leaves it where it was.
        db.mark_synced(&[], "").expect("the call is carried out");
        assert_eq!(
            db.stats()
                .expect("the status is read")
                .last_cursor_hlc
                .as_deref(),
            Some("1740000000001#0001@desktop"),
            "the watermark is not reset by a call that carries no cursor"
        );

        let _ = std::fs::remove_file(&path);
    }
}
