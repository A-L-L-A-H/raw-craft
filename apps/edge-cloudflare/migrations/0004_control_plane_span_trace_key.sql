-- The trace a span belongs to is part of its identity.
--
-- The span was the key of the row on its own — and a span is only
-- unique inside its trace. So two spans of two traces that happened to
-- carry the same identifier took each other's place, and one of them
-- was gone without a word.
--
-- A migration that has been applied is never changed, so the key comes
-- with a migration of its own.
--
-- The table is rebuilt, because a key of SQLite cannot be changed in
-- place.
PRAGMA foreign_keys = OFF;

CREATE TABLE IF NOT EXISTS otel_spans_with_trace (
  span_id TEXT NOT NULL,
  trace_id TEXT NOT NULL,
  service_name TEXT NOT NULL,
  operation_name TEXT NOT NULL,
  status_code TEXT NOT NULL DEFAULT 'OK',
  duration_ms REAL NOT NULL DEFAULT 0,
  attributes_json TEXT NOT NULL DEFAULT '{}',
  recorded_at TEXT NOT NULL,
  PRIMARY KEY (span_id, trace_id)
);

INSERT OR IGNORE INTO otel_spans_with_trace
  (span_id, trace_id, service_name, operation_name, status_code, duration_ms, attributes_json, recorded_at)
SELECT span_id, trace_id, service_name, operation_name, status_code, duration_ms, attributes_json, recorded_at
FROM otel_spans;

DROP TABLE otel_spans;

ALTER TABLE otel_spans_with_trace RENAME TO otel_spans;

PRAGMA foreign_keys = ON;
