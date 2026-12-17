import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import {
  appliedMigrations,
  CRAFT_MIGRATIONS,
  migrateSchema,
  missingSchemaColumns,
  readUserVersion,
  runMigrations,
  SchemaTooNewError,
  targetSchemaVersion,
} from '../../apps/api/src/dbMigrations.ts';
import { SqliteControlPlaneStore } from '../../apps/api/src/bridge/controlPlaneStore.ts';

/**
 * The workspace remembers the shape it is in.
 *
 * There were six `ALTER TABLE` statements standing on their own, in three
 * files, with no number and no record of whether they had run. So there
 * was no way to tell which shape a database was in — and a database that
 * was made by an older build could not be told apart from one that was
 * made by the current build, except by reading every table and guessing.
 *
 * So the shape is now a number that is written down, in the table of the
 * migrations and in the header of the file.
 */
test('The workspace remembers the shape it is in', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-migrate-'));
  const databasePath = path.join(dir, 'craft.sqlite');

  try {
    const db = new CraftDatabase(databasePath);
    try {
      // The version is written into the header of the file — so anything
      // that only has the file knows which version it is holding.
      assert.equal(
        readUserVersion(db.raw),
        targetSchemaVersion(),
        'the file says which version of the schema it holds'
      );

      // And every migration is recorded, once.
      const applied = appliedMigrations(db.raw);
      assert.deepEqual(
        applied,
        CRAFT_MIGRATIONS.map((m) => m.version),
        'every migration is recorded — and none of them twice'
      );

      // The record says which migrations ran, and when.
      const rows = db.raw
        .prepare(
          'SELECT version, name, applied_at FROM craft_schema_migrations ORDER BY version'
        )
        .all() as Array<{ version: number; name: string; applied_at: string }>;
      assert.equal(rows.length, CRAFT_MIGRATIONS.length, 'one record for every migration');
      for (const row of rows) {
        assert.ok(row.name.length > 0, `migration ${row.version} is named`);
        assert.ok(row.applied_at.length > 0, `migration ${row.version} says when it ran`);
      }
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * A workspace that is opened twice is not migrated twice.
 *
 * A migration that ran twice is not the same as one that ran once — and a
 * migration that adds a column would fail the second time, so a server
 * that was restarted would refuse to start.
 */
test('A workspace that is opened twice is not migrated twice', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-migrate-twice-'));
  const databasePath = path.join(dir, 'craft.sqlite');

  try {
    const first = new CraftDatabase(databasePath);
    const appliedFirst = first.migrationReport.applied.map((m) => m.version);
    first.close();

    const second = new CraftDatabase(databasePath);
    try {
      assert.deepEqual(
        appliedFirst,
        CRAFT_MIGRATIONS.map((m) => m.version),
        'the first opening ran every migration'
      );
      assert.deepEqual(
        second.migrationReport.applied,
        [],
        'the second opening ran none of them'
      );
      assert.deepEqual(
        second.migrationReport.skipped,
        CRAFT_MIGRATIONS.map((m) => m.version),
        'every migration was recognised as one that has already run'
      );

      const rows = second.raw
        .prepare('SELECT version, COUNT(*) AS c FROM craft_schema_migrations GROUP BY version')
        .all() as Array<{ version: number; c: number }>;
      for (const row of rows) {
        assert.equal(row.c, 1, `migration ${row.version} is recorded once — and once only`);
      }
    } finally {
      second.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * A workspace of an older build is brought forward.
 *
 * The database is made the way an older build made it — without the
 * columns that the migrations add — and then the current build opens it.
 *
 * So the shape the older build left behind is brought to the shape the
 * current build expects — and the records that were in it are still there.
 */
test('A workspace of an older build is brought forward', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-migrate-old-'));
  const databasePath = path.join(dir, 'craft.sqlite');

  try {
    // The workspace as an older build left it: the tables are there, and
    // the columns that the migrations add are not.
    const old = new DatabaseSync(databasePath);
    old.exec(`
      CREATE TABLE craft_installed_plugins (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        version TEXT NOT NULL,
        kind TEXT NOT NULL,
        world_slug TEXT,
        enabled INTEGER NOT NULL DEFAULT 1,
        core_protected INTEGER NOT NULL DEFAULT 0,
        sha256 TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        manifest_json TEXT,
        installed_at TEXT NOT NULL
      );
      CREATE TABLE craft_sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        device_label TEXT NOT NULL DEFAULT 'Web Session',
        created_at TEXT NOT NULL
      );
      CREATE TABLE cp_webhook_deliveries (
        id TEXT PRIMARY KEY,
        endpoint_id TEXT,
        direction TEXT NOT NULL,
        source TEXT NOT NULL,
        event_type TEXT NOT NULL,
        signature_valid INTEGER NOT NULL DEFAULT 1,
        status_code INTEGER NOT NULL DEFAULT 200,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE local_first_sync_log (
        mutation_id TEXT NOT NULL,
        workspace_id TEXT NOT NULL,
        model TEXT NOT NULL,
        record_id TEXT NOT NULL,
        op TEXT NOT NULL,
        values_json TEXT,
        hlc TEXT NOT NULL,
        rev INTEGER NOT NULL DEFAULT 1,
        device_id TEXT NOT NULL,
        outcome TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (workspace_id, mutation_id)
      );
    `);
    old
      .prepare(
        'INSERT INTO craft_installed_plugins (id, name, version, kind, sha256, installed_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run('addon.old', 'An old plugin', '1.0.0', 'module', 'abc', '2026-01-01T00:00:00.000Z');
    old
      .prepare(
        'INSERT INTO craft_sessions (token, user_id, device_label, created_at) VALUES (?, ?, ?, ?)'
      )
      .run('tok-old', 'usr-old', 'Old Device', '2026-01-01T00:00:00.000Z');
    old.close();

    // The current build opens it.
    //
    // The auth is installed, because the backfill of the deadline of the
    // sessions that were made before expiry existed lives in the auth
    // service — and a session without a deadline is refused, which is the
    // safe answer, but it is not the answer a workspace should be left in.
    const db = new CraftDatabase(databasePath, undefined, { installAuth: true });
    try {
      assert.equal(
        readUserVersion(db.raw),
        targetSchemaVersion(),
        'the workspace is now at the version the current build expects'
      );

      const columns = (table: string) =>
        (
          db.raw.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>
        ).map((c) => c.name);

      assert.ok(
        columns('craft_installed_plugins').includes('wasm_blob'),
        'the column of the module of a plugin is there'
      );
      assert.ok(
        columns('craft_installed_plugins').includes('source'),
        'and the column that says where the plugin came from'
      );
      assert.ok(
        columns('craft_sessions').includes('expires_at'),
        'and the deadline of a session'
      );
      assert.ok(
        columns('cp_webhook_deliveries').includes('delivered'),
        'and the verdict of a delivery of a webhook'
      );
      assert.ok(
        columns('cp_webhook_deliveries').includes('workspace_id'),
        'and the workspace a delivery belongs to'
      );
      assert.ok(
        columns('local_first_sync_log').includes('seq'),
        'and the sequence of the changes of the server'
      );

      // And the records that were in the older workspace are still there.
      const plugin = db.raw
        .prepare('SELECT name, source FROM craft_installed_plugins WHERE id = ?')
        .get('addon.old') as { name: string; source: string } | undefined;
      assert.equal(plugin?.name, 'An old plugin', 'the plugin of the older workspace is still there');
      assert.equal(plugin?.source, 'catalog', 'and it is given the source it did not have');

      const session = db.raw
        .prepare('SELECT token, expires_at FROM craft_sessions WHERE token = ?')
        .get('tok-old') as { token: string; expires_at: string } | undefined;
      assert.equal(session?.token, 'tok-old', 'the session of the older workspace is still there');
      assert.ok(
        Number(session?.expires_at) > 0,
        'and it is given a deadline, so it is not immortal'
      );

      // And nothing is missing.
      assert.deepEqual(
        missingSchemaColumns(db.raw),
        [],
        'the shape of the database is the shape the migrations say it is'
      );
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * A workspace that is newer than the build is not opened.
 *
 * The build does not know what the newer version of the schema holds — so
 * it would write to it without knowing. And the write is what loses the
 * data.
 */
test('A workspace that is newer than the build is not opened', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-migrate-new-'));
  const databasePath = path.join(dir, 'craft.sqlite');

  try {
    const db = new DatabaseSync(databasePath);
    db.exec(`PRAGMA user_version = ${targetSchemaVersion() + 5}`);
    db.close();

    const opened = new DatabaseSync(databasePath);
    try {
      assert.throws(
        () => migrateSchema(opened),
        SchemaTooNewError,
        'the workspace is refused rather than written to'
      );
    } finally {
      opened.close();
    }

    assert.throws(
      () => new CraftDatabase(databasePath),
      SchemaTooNewError,
      'and the server that opens it refuses to start'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * A migration that fails leaves the workspace as it was.
 *
 * A migration that ran half way leaves the database in a state that
 * nobody has written down — and the next start would run it again, from
 * the middle.
 */
test('A migration that fails leaves the workspace as it was', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-migrate-fail-'));
  const databasePath = path.join(dir, 'craft.sqlite');

  try {
    const db = new DatabaseSync(databasePath);
    db.exec('CREATE TABLE craft_installed_plugins (id TEXT PRIMARY KEY)');

    // A migration that cannot work — the table it changes is not there.
    const failing = {
      version: 99,
      name: 'a_migration_that_cannot_work',
      table: 'a_table_that_is_not_there',
      columns: ['nope'],
      up: (database: DatabaseSync) => {
        database.exec('ALTER TABLE a_table_that_is_not_there ADD COLUMN nope TEXT');
      },
    };

    try {
      assert.throws(
        () => runMigrations(db, [failing]),
        /no such table/i,
        'the migration fails'
      );

      const recorded = appliedMigrations(db);
      assert.ok(
        !recorded.includes(failing.version),
        'and it is not recorded — so it runs again the next time'
      );

      // The workspace is still usable — the failure did not leave a
      // transaction open, and the database is not locked.
      const row = db.prepare('SELECT id FROM craft_installed_plugins').all();
      assert.deepEqual(row, [], 'and the workspace is still there');
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * The shape of the store of the control plane is the shape the migrations say.
 *
 * The store creates its tables, and the migrations add the columns that a
 * database of an older build does not have. So the two agree — which is
 * what makes the pull of the changes and the delivery of a webhook work
 * against a database of any age.
 */
test('The shape of the store of the control plane is the shape the migrations say', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-migrate-store-'));
  const databasePath = path.join(dir, 'craft.sqlite');

  try {
    const db = new CraftDatabase(databasePath);
    try {
      // The store is created against a database that is already open.
      const store = new SqliteControlPlaneStore(db.raw, db.orm);
      assert.ok(store, 'the store is made');

      const columns = (table: string) =>
        (
          db.raw.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>
        ).map((c) => c.name);

      assert.ok(
        columns('local_first_sync_log').includes('seq'),
        'the log of the changes carries the sequence'
      );
      assert.ok(
        columns('cp_webhook_deliveries').includes('delivered'),
        'the delivery of a webhook carries its verdict'
      );
      assert.ok(
        columns('cp_webhook_deliveries').includes('workspace_id'),
        'and the workspace it belongs to'
      );

      assert.deepEqual(
        missingSchemaColumns(db.raw),
        [],
        'and nothing of the shape is missing'
      );
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
