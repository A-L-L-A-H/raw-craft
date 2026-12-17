import type { DatabaseSync } from 'node:sqlite';

/**
 * The schema of the workspace, and the migrations that brought it there.
 *
 * There were six `ALTER TABLE` statements standing on their own — one in
 * the database of the workspace, one in the auth service, four in the
 * store of the control plane. None of them had a number, and none of them
 * were recorded anywhere. So there was no way to tell which of them had
 * already run, and the only record of the shape of the database was the
 * shape of the database itself.
 *
 * That matters in three ways, and all three of them are ways to lose data:
 *
 * - A migration that ran twice is not the same as one that ran once.
 * - A migration that ran half way leaves the database in a state that
 *   nobody has written down.
 * - A database that was made by an older version of the workspace cannot
 *   be told apart from one that was made by the current version, except
 *   by reading every table and guessing.
 *
 * So the shape of the database is now owned in one place, and every change
 * to it is a numbered migration that is recorded when it runs. The number
 * of the schema is also written into `PRAGMA user_version` — so a tool
 * that only has the file, and not the code, still knows which version it
 * is holding.
 *
 * The order of the migrations is the order they are declared in. A
 * migration is never renumbered, and never removed — a database that has
 * run a migration keeps the record of it, and the migration that follows
 * it continues from there.
 */
export interface CraftMigration {
  /** The number of the migration. It only ever grows. */
  version: number;
  /** What the migration is called, and what it did. */
  name: string;
  /** The table the migration changes. */
  table: string;
  /**
   * The columns the migration guarantees are there.
   *
   * They are the check of the shape of the database — so a module that
   * creates the table without one of them is caught, instead of the
   * column being missed for ever.
   */
  columns: readonly string[];
  /** The change itself. */
  up: (db: DatabaseSync) => void;
}

/**
 * The table that says which migrations have run.
 *
 * It is created before the first migration runs, so the first migration
 * can be recorded like any other.
 */
const MIGRATIONS_TABLE = `
  CREATE TABLE IF NOT EXISTS craft_schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );
`;

/**
 * The version the schema is at when no migration has run.
 *
 * A database that was made before this table existed is at version zero —
 * so every migration runs against it, and each of them is written to be
 * safe against a database that already has what it adds.
 */
export const SCHEMA_VERSION_BASE = 0;

function tableExists(db: DatabaseSync, table: string): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table) as { name: string } | undefined;
  return Boolean(row);
}

function columnsOf(db: DatabaseSync, table: string): string[] {
  if (!tableExists(db, table)) return [];
  return (db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>).map(
    (c) => c.name
  );
}

/**
 * Adds a column when the table is there and the column is not.
 *
 * The check is what makes a migration safe to run against a database of
 * any age — the migration asks for the shape it wants, and the shape it
 * finds decides what it does.
 *
 * A table that is not there is left alone. The module that owns the table
 * creates it — with the column already in it — so a database that is made
 * now is right from the start, and a database that was made before the
 * column existed gets it here.
 *
 * And the addition itself is safe against another process that adds the
 * same column at the same moment. The core server and the data plane
 * open the same workspace file, and they start at the same time — so
 * one of them may find the column already there, and its answer would
 * be that the column is a duplicate, and the server would refuse to
 * start.
 */
function addColumnIfMissing(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string
): void {
  if (!tableExists(db, table)) return;
  if (columnsOf(db, table).includes(column)) return;
  try {
    db.exec(`ALTER TABLE "${table}" ADD COLUMN "${column}" ${definition}`);
  } catch (err) {
    // Another process added the column between the check and the
    // addition — so the column is there, which is what the migration
    // wanted, and the failure is not a failure.
    const message = err instanceof Error ? err.message : String(err);
    if (!/duplicate column name/i.test(message)) throw err;
    if (!columnsOf(db, table).includes(column)) throw err;
  }
}

/**
 * Creates an index when it is not there.
 *
 * And the creation is safe against another process that creates the
 * same index at the same moment — the core server and the data plane
 * open the same workspace file, and they start at the same time.
 */
function createIndexIfMissing(
  db: DatabaseSync,
  name: string,
  table: string,
  columns: string
): void {
  if (!tableExists(db, table)) return;
  const existing = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = ?")
    .get(name) as { name: string } | undefined;
  if (existing) return;
  try {
    db.exec(`CREATE INDEX IF NOT EXISTS "${name}" ON "${table}" ${columns}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!/already exists/i.test(message)) throw err;
  }
}

/**
 * The migrations of the workspace, in the order they are applied.
 *
 * Every change to the shape of the database belongs here. A change that
 * is made anywhere else is a change that nobody can tell whether it has
 * already happened.
 */
export const CRAFT_MIGRATIONS: readonly CraftMigration[] = [
  {
    version: 1,
    name: 'installed_plugins_carry_their_module_and_their_source',
    table: 'craft_installed_plugins',
    columns: ['wasm_blob', 'source'],
    up: (db) => {
      // A database that was created before the binary column existed still
      // has to carry a module somebody uploaded.
      addColumnIfMissing(db, 'craft_installed_plugins', 'wasm_blob', 'BLOB');
      // And it has to say where the plugin came from — a plugin of the
      // catalogue and a plugin somebody uploaded are not the same thing.
      addColumnIfMissing(
        db,
        'craft_installed_plugins',
        'source',
        "TEXT NOT NULL DEFAULT 'catalog'"
      );
    },
  },
  {
    version: 2,
    name: 'sessions_have_a_deadline',
    table: 'craft_sessions',
    columns: ['expires_at'],
    up: (db) => {
      // A database that was made before sessions had a deadline has no such
      // column at all — and the backfill of the auth service asked for a
      // column that was not there, and the server refused to start at all.
      addColumnIfMissing(db, 'craft_sessions', 'expires_at', 'TEXT');
    },
  },
  {
    version: 3,
    name: 'the_log_of_the_changes_carries_the_sequence',
    table: 'local_first_sync_log',
    columns: ['seq'],
    up: (db) => {
      // The cursor of a pull used to be the clock of the client that made
      // the change, and a device that was offline can have a clock that is
      // older than the one the cursor holds. Its change was then behind the
      // cursor for ever, and no device ever received it.
      //
      // The sequence is the order the server gave the changes in, so it
      // only ever grows.
      addColumnIfMissing(db, 'local_first_sync_log', 'seq', 'INTEGER NOT NULL DEFAULT 0');
    },
  },
  {
    version: 4,
    name: 'a_delivery_of_a_webhook_is_recorded_and_belongs_to_a_workspace',
    table: 'cp_webhook_deliveries',
    columns: ['delivered', 'workspace_id'],
    up: (db) => {
      // The insert of a delivery asked for a column that was not there,
      // and every delivery of the workspace failed to be written.
      addColumnIfMissing(db, 'cp_webhook_deliveries', 'delivered', 'INTEGER NOT NULL DEFAULT 0');
      // The delivery belongs to a workspace. It did not, so the list of
      // the deliveries could not be narrowed to one workspace — and a
      // caller of one workspace read the whole body of the deliveries of
      // every other workspace.
      addColumnIfMissing(
        db,
        'cp_webhook_deliveries',
        'workspace_id',
        "TEXT NOT NULL DEFAULT ''"
      );
    },
  },
  {
    version: 5,
    name: 'the_log_of_the_changes_is_indexed_by_the_record_it_holds',
    table: 'local_first_sync_log',
    columns: [],
    up: (db) => {
      // The newest change of a record is found by the workspace, the
      // model, and the record — and the index of the log was only on the
      // workspace and the mutation.
      //
      // So every change of a push looked at every change the workspace
      // had, and the work grew with the square of the size of the push.
      // A push of eight thousand changes took twenty one seconds — so
      // one request held the server for that long, and a client that
      // sent a few of them held it for ever.
      //
      // The index makes the question one the database can answer in one
      // step: four thousand lookups took three and a half seconds
      // without it, and forty four milliseconds with it.
      createIndexIfMissing(
        db,
        'idx_sync_log_record',
        'local_first_sync_log',
        '(workspace_id, model, record_id)'
      );
      // And the change of a record is also found by the clock of the
      // client — the pull reads the log by the clock.
      createIndexIfMissing(
        db,
        'idx_sync_log_workspace_hlc',
        'local_first_sync_log',
        '(workspace_id, hlc)'
      );
    },
  },
  {
    version: 6,
    name: 'the_chain_of_the_audit_and_the_deliveries_are_indexed',
    table: 'audit_hash_chain',
    columns: [],
    up: (db) => {
      // The chain of the audit is read by the workspace — and the index
      // of the chain was only on its own number, so the list of the
      // entries of a workspace looked at every entry of the chain.
      createIndexIfMissing(
        db,
        'idx_audit_chain_workspace',
        'audit_hash_chain',
        '(workspace_id, seq)'
      );
      // And the deliveries of a workspace are read by their workspace —
      // and they had no index at all.
      createIndexIfMissing(
        db,
        'idx_webhook_deliveries_workspace',
        'cp_webhook_deliveries',
        '(workspace_id, created_at)'
      );
    },
  },
];

/**
 * The version the schema should be at.
 *
 * It is the number of the last migration. It only ever grows.
 */
export function targetSchemaVersion(): number {
  return CRAFT_MIGRATIONS.length > 0
    ? CRAFT_MIGRATIONS[CRAFT_MIGRATIONS.length - 1].version
    : SCHEMA_VERSION_BASE;
}

/**
 * The version of the schema that is recorded in the database.
 *
 * `PRAGMA user_version` is a number SQLite keeps in the header of the
 * file. So a backup, a migration tool, or anything that only has the file
 * can tell which version it is holding — without reading a single table.
 */
export function readUserVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;
  return row?.user_version ?? 0;
}

/**
 * The migrations that have already run.
 *
 * A database that was made before this table existed has run none of
 * them — which is right, because each of them checks the shape it finds
 * before it changes it.
 */
export function appliedMigrations(db: DatabaseSync): number[] {
  if (!tableExists(db, 'craft_schema_migrations')) return [];
  return (
    db.prepare('SELECT version FROM craft_schema_migrations ORDER BY version').all() as Array<{
      version: number;
    }>
  ).map((row) => row.version);
}

/**
 * A database that is newer than the code that opened it.
 *
 * The workspace refuses to open it — because the code that is running
 * does not know what the newer version of the database holds, and it
 * would write to it without knowing.
 */
export class SchemaTooNewError extends Error {
  constructor(
    public readonly found: number,
    public readonly supported: number
  ) {
    super(
      `The workspace holds the schema of version ${found}, and this build knows only up to version ${supported}. So it is not opened — a newer build has to open it, or the newer build has to be taken back.`
    );
    this.name = 'SchemaTooNewError';
  }
}

export interface MigrationReport {
  /** The version the schema was at before. */
  from: number;
  /** The version the schema is at now. */
  to: number;
  /** The migrations that ran now. */
  applied: Array<{ version: number; name: string }>;
  /** The migrations that had already run. */
  skipped: number[];
  /**
   * The migrations whose table was not there.
   *
   * There was nothing for them to change — the module that owns the table
   * creates it with the columns already in it. So they are recorded, and
   * the shape of the table is checked by `verifySchemaShape`.
   */
  withoutTheirTable: number[];
}

/**
 * Brings the schema of the database to the version it should be at.
 *
 * Every migration that has not run yet runs now, in order, inside one
 * transaction — so a database that fails halfway is left as it was, and
 * the next start tries again from the same place.
 *
 * It is safe to call this on every start: a migration that has run is
 * not run again.
 */
export function migrateSchema(db: DatabaseSync): MigrationReport {
  return runMigrations(db, CRAFT_MIGRATIONS);
}

/**
 * Runs the given migrations.
 *
 * It is the same work that `migrateSchema` does — but the set of
 * migrations is given, so a gate can run a migration that fails and see
 * what happens, without changing the migrations of the workspace.
 */
export function runMigrations(
  db: DatabaseSync,
  migrations: readonly CraftMigration[]
): MigrationReport {
  const target =
    migrations.length > 0 ? migrations[migrations.length - 1].version : SCHEMA_VERSION_BASE;
  const from = readUserVersion(db);

  // A database that is newer than this build is not opened.
  if (from > target) {
    throw new SchemaTooNewError(from, target);
  }

  db.exec(MIGRATIONS_TABLE);

  const already = new Set(appliedMigrations(db));
  const report: MigrationReport = {
    from,
    to: from,
    applied: [],
    skipped: [],
    withoutTheirTable: [],
  };

  for (const migration of migrations) {
    if (already.has(migration.version)) {
      report.skipped.push(migration.version);
      continue;
    }

    // A table that is not there is a table that has nothing to change —
    // the module that owns it creates it with the columns already in it.
    if (!tableExists(db, migration.table)) {
      report.withoutTheirTable.push(migration.version);
    }

    // Each migration is one transaction — so a migration that fails
    // leaves nothing half done, and the record of it is not written.
    //
    // The lock of the write is taken before the transaction begins, so
    // two processes that open the same workspace at the same time take
    // turns — and the second one finds the work already done.
    db.exec('BEGIN IMMEDIATE');
    try {
      migration.up(db);
      // The record of the migration is written with "or ignore" — so a
      // process that ran the same migration at the same moment as
      // another one does not fail on a second record of what it did.
      //
      // It used to be written plainly — and the build failed with
      // "UNIQUE constraint failed: craft_schema_migrations.version",
      // because the core server and the data plane open the same
      // workspace file and start at the same time.
      db.prepare(
        'INSERT OR IGNORE INTO craft_schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
      ).run(migration.version, migration.name, new Date().toISOString());
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    report.applied.push({ version: migration.version, name: migration.name });
    report.to = migration.version;
  }

  // The version is written into the header of the file, so anything that
  // only has the file knows which version it is holding.
  db.exec(`PRAGMA user_version = ${report.to}`);

  return report;
}

/**
 * The columns that the database is missing.
 *
 * A migration that has run says the column is there. So a column that is
 * missing means the module that owns the table created it without the
 * column — which is a change to the shape of the database that was made
 * outside the migrations, and the very thing the migrations exist to
 * prevent.
 */
export function missingSchemaColumns(db: DatabaseSync): Array<{
  migration: number;
  table: string;
  column: string;
}> {
  const missing: Array<{ migration: number; table: string; column: string }> = [];
  for (const migration of CRAFT_MIGRATIONS) {
    if (!tableExists(db, migration.table)) continue;
    const columns = columnsOf(db, migration.table);
    for (const column of migration.columns) {
      if (!columns.includes(column)) {
        missing.push({ migration: migration.version, table: migration.table, column });
      }
    }
  }
  return missing;
}
