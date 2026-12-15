import type { DatabaseSync } from 'node:sqlite';
import { assertSafeIdentifier, type AddonKernelRegistry } from '@craft/kernel';
import type { FieldDefinition, ModelDefinition } from '@craft/kernel';

export interface SyncReport {
  modelsSynced: number;
  tablesCreated: number;
  columnsAdded: number;
}

function sqlTypeForField(def: FieldDefinition): string {
  switch (def.type) {
    case 'integer':
    case 'boolean':
      return 'INTEGER';
    default:
      return 'TEXT';
  }
}

function sqlDefaultLiteral(def: FieldDefinition): string {
  if (def.type === 'integer') {
    const val = typeof def.default === 'number' ? Math.trunc(def.default) : 0;
    return `DEFAULT ${val}`;
  }
  if (def.type === 'boolean') {
    return `DEFAULT ${def.default ? 1 : 0}`;
  }
  const str = typeof def.default === 'string' ? def.default.replace(/'/g, "''") : '';
  return `DEFAULT '${str}'`;
}

/**
 * The record metadata columns the local-first sync protocol declares.
 *
 * Every record carries them so a later pull can tell which mutation last
 * touched it and which node produced it. They are added to every synced table
 * automatically, so a model does not have to declare them by hand.
 *
 * The names avoid a leading underscore because the identifier guard used for
 * every table and column name rejects one.
 */
const SYNC_METADATA_COLUMNS: ReadonlyArray<{ name: string; sqlType: string }> = [
  { name: 'sync_hlc', sqlType: "TEXT NOT NULL DEFAULT ''" },
  { name: 'sync_rev', sqlType: 'INTEGER NOT NULL DEFAULT 1' },
  { name: 'sync_deleted_at', sqlType: 'TEXT' },
  { name: 'sync_device_id', sqlType: "TEXT NOT NULL DEFAULT 'server'" },
];

/**
 * Odoo-style Declarative Auto-Sync Engine (ZERO manual .sql migrations).
 * Bootstraps tables and safely adds newly declared or `_inherit`-extended columns
 * via PRAGMA table_info + ALTER TABLE ... ADD COLUMN.
 */
export function syncDeclarativeModels(
  db: DatabaseSync,
  kernel: AddonKernelRegistry
): SyncReport {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _craft_orm_models (
      model_name TEXT PRIMARY KEY,
      table_name TEXT NOT NULL,
      field_count INTEGER NOT NULL,
      synced_at TEXT NOT NULL
    );
  `);

  const models = kernel.listModels();
  const now = new Date().toISOString();
  let tablesCreated = 0;
  let columnsAdded = 0;

  for (const model of models) {
    const result = syncSingleModel(db, model, now);
    if (result.created) tablesCreated += 1;
    columnsAdded += result.addedColumns;
  }

  return {
    modelsSynced: models.length,
    tablesCreated,
    columnsAdded,
  };
}

function syncSingleModel(
  db: DatabaseSync,
  model: ModelDefinition,
  now: string
): { created: boolean; addedColumns: number } {
  const table = assertSafeIdentifier(model.tableName, 'table');

  const existingCols = db
    .prepare(`PRAGMA table_info("${table}")`)
    .all() as Array<{ name: string }>;

  let created = false;
  let addedColumns = 0;

  if (existingCols.length === 0) {
    // The identifier of a record is only unique inside its workspace.
    //
    // It used to be the key of the table on its own, so two workspaces
    // could not hold a record of the same identifier — and the second one
    // was refused when it was written. The key of the table is the
    // identifier and the workspace together.
    const colDefs: string[] = ['"id" TEXT NOT NULL'];
    if (model.workspaceScoped) {
      colDefs.push('"workspace_id" TEXT NOT NULL');
    }
    for (const [col, def] of Object.entries(model.fields)) {
      const safeCol = assertSafeIdentifier(col, 'column');
      colDefs.push(`"${safeCol}" ${sqlTypeForField(def)} NOT NULL ${sqlDefaultLiteral(def)}`);
    }
    colDefs.push('"created_at" TEXT NOT NULL');
    colDefs.push('"updated_at" TEXT NOT NULL');
    for (const meta of SYNC_METADATA_COLUMNS) {
      colDefs.push(`"${assertSafeIdentifier(meta.name, 'column')}" ${meta.sqlType}`);
    }

    // The key of the table is the identifier and the workspace together.
    const primaryKey = model.workspaceScoped
      ? 'PRIMARY KEY ("id", "workspace_id")'
      : 'PRIMARY KEY ("id")';
    db.exec(
      `CREATE TABLE IF NOT EXISTS "${table}" (${colDefs.join(', ')}, ${primaryKey});`
    );
    if (model.workspaceScoped) {
      db.exec(
        `CREATE INDEX IF NOT EXISTS "idx_${table}_ws" ON "${table}" ("workspace_id");`
      );
    }
    created = true;
  } else {
    const existingSet = new Set(existingCols.map((c) => c.name));
    for (const [col, def] of Object.entries(model.fields)) {
      const safeCol = assertSafeIdentifier(col, 'column');
      if (!existingSet.has(safeCol)) {
        db.exec(
          `ALTER TABLE "${table}" ADD COLUMN "${safeCol}" ${sqlTypeForField(def)} NOT NULL ${sqlDefaultLiteral(def)};`
        );
        addedColumns += 1;
      }
    }
    for (const meta of SYNC_METADATA_COLUMNS) {
      const safeCol = assertSafeIdentifier(meta.name, 'column');
      if (!existingSet.has(safeCol)) {
        db.exec(`ALTER TABLE "${table}" ADD COLUMN "${safeCol}" ${meta.sqlType};`);
        addedColumns += 1;
      }
    }
  }

  db.prepare(
    `INSERT INTO _craft_orm_models (model_name, table_name, field_count, synced_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(model_name) DO UPDATE SET
       table_name = excluded.table_name,
       field_count = excluded.field_count,
       synced_at = excluded.synced_at`
  ).run(model.name, table, Object.keys(model.fields).length, now);

  return { created, addedColumns };
}
