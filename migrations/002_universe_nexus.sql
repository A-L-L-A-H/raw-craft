CREATE TABLE IF NOT EXISTS workspace_settings (
  workspace_id TEXT PRIMARY KEY,
  industry_pack_slug TEXT NOT NULL DEFAULT 'software-and-technology',
  enabled_worlds_json TEXT NOT NULL,
  focus_mode INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS nexus_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  from_world_slug TEXT NOT NULL,
  to_world_slug TEXT NOT NULL,
  workflow_code TEXT NOT NULL DEFAULT 'A',
  event_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_nexus_events_workspace_created
  ON nexus_events (workspace_id, created_at DESC);
