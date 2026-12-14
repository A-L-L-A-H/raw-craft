-- CRAFT Cloudflare Edge Control Plane (D1 SQLite Schema)
-- Centralized OIDC Auth, HMAC Webhook Hub, OpenTelemetry DX Tracker & Brain Task Sync

CREATE TABLE IF NOT EXISTS oidc_auth_codes (
  code TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  scope TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL DEFAULT 'S256',
  expires_at TEXT NOT NULL,
  consumed_at TEXT
);

CREATE TABLE IF NOT EXISTS oidc_tokens (
  jti TEXT PRIMARY KEY,
  token_type TEXT NOT NULL, -- 'access' | 'refresh'
  client_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  scope TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE TABLE IF NOT EXISTS webhook_endpoints (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  url TEXT NOT NULL,
  events_json TEXT NOT NULL,
  secret_cipher TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY,
  endpoint_id TEXT,
  direction TEXT NOT NULL, -- 'outbound' | 'inbound'
  source TEXT NOT NULL,
  event_type TEXT NOT NULL,
  signature_valid INTEGER NOT NULL DEFAULT 1,
  status_code INTEGER NOT NULL DEFAULT 200,
  delivered INTEGER NOT NULL DEFAULT 0,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otel_spans (
  span_id TEXT PRIMARY KEY,
  trace_id TEXT NOT NULL,
  service_name TEXT NOT NULL,
  operation_name TEXT NOT NULL,
  status_code TEXT NOT NULL DEFAULT 'OK',
  duration_ms REAL NOT NULL DEFAULT 0,
  attributes_json TEXT NOT NULL DEFAULT '{}',
  recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otel_metrics (
  id TEXT PRIMARY KEY,
  service_name TEXT NOT NULL,
  metric_name TEXT NOT NULL,
  metric_value REAL NOT NULL,
  unit TEXT NOT NULL DEFAULT '1',
  attributes_json TEXT NOT NULL DEFAULT '{}',
  recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otel_logs (
  id TEXT PRIMARY KEY,
  service_name TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'INFO',
  body TEXT NOT NULL DEFAULT '',
  trace_id TEXT NOT NULL DEFAULT '',
  attributes_json TEXT NOT NULL DEFAULT '{}',
  recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS brain_synced_tasks (
  task_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  priority TEXT NOT NULL,
  domain TEXT NOT NULL,
  world_slug TEXT NOT NULL,
  owner TEXT NOT NULL,
  depends_on_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  content_hash TEXT NOT NULL,
  hlc TEXT NOT NULL,
  device_id TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_otel_spans_service ON otel_spans(service_name, recorded_at);
CREATE INDEX IF NOT EXISTS idx_otel_metrics_name ON otel_metrics(metric_name, recorded_at);
CREATE INDEX IF NOT EXISTS idx_brain_tasks_hlc ON brain_synced_tasks(hlc);
