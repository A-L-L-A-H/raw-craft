import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { missingSchemaColumns } from '../../apps/api/src/dbMigrations.ts';

/**
 * Two processes that open the same workspace at the same time.
 *
 * The core server and the data plane open the same workspace file — the
 * compose file gives them the same address — and they start at the same
 * time.
 *
 * So they both change the shape of the database at the same moment, and
 * one of them finds the column already there. Its answer was "duplicate
 * column name", and the server refused to start.
 *
 * So the migration is run here by several processes at once — and they
 * all have to succeed.
 */

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** The file the processes open at the same time. */
function sharedWorkspacePath(dir: string): string {
  return path.join(dir, 'craft.sqlite');
}

/** Makes the workspace the way an older build left it. */
function makeOldWorkspace(databasePath: string): void {
  const db = new DatabaseSync(databasePath);
  db.exec(`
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
  `);
  db.close();
}

/** Runs the migrations of the workspace in a process of its own. */
function migrateInProcess(databasePath: string): Promise<{ ok: boolean; error: string }> {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [
        '--import',
        'tsx',
        path.join(ROOT, 'tests', 'contracts', 'helpers', 'migrateOnce.ts'),
        databasePath,
      ],
      {
        cwd: ROOT,
        env: { ...process.env },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    let error = '';
    child.stderr.on('data', (chunk: Buffer) => {
      error += chunk.toString();
    });
    child.stdout.on('data', () => {
      // The answer is not read — only whether it failed.
    });
    child.on('close', (code) => {
      resolve({ ok: code === 0, error: error.slice(0, 400) });
    });
  });
}

test('Several processes that open the same workspace at the same time all succeed', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-race-'));
  const databasePath = sharedWorkspacePath(dir);

  try {
    makeOldWorkspace(databasePath);

    // Six processes, all at the same time, all changing the shape of
    // the same file.
    const results = await Promise.all(
      Array.from({ length: 6 }, () => migrateInProcess(databasePath))
    );

    const failed = results
      .map((result, index) => (result.ok ? null : `process ${index}: ${result.error}`))
      .filter((entry): entry is string => entry !== null);

    assert.deepEqual(
      failed,
      [],
      `every process succeeds when the workspace is opened at the same time: ${failed.join(' | ')}`
    );

    // And the shape of the workspace is right — the column is there,
    // once, and the migration is recorded once.
    const db = new DatabaseSync(databasePath, { readOnly: true });
    const columns = (
      db.prepare('PRAGMA table_info("craft_installed_plugins")').all() as Array<{
        name: string;
      }>
    ).map((column) => column.name);
    db.close();

    assert.ok(
      columns.includes('wasm_blob'),
      `the column is there: ${columns.join(', ')}`
    );
    assert.ok(
      columns.includes('source'),
      'and the column that says where the plugin came from'
    );
    assert.equal(
      columns.filter((name) => name === 'wasm_blob').length,
      1,
      'and it is there once'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('The migration is recorded once, however many processes ran it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-race-record-'));
  const databasePath = sharedWorkspacePath(dir);

  try {
    makeOldWorkspace(databasePath);

    await Promise.all(
      Array.from({ length: 4 }, () => migrateInProcess(databasePath))
    );

    const db = new DatabaseSync(databasePath, { readOnly: true });
    const rows = db
      .prepare('SELECT version, COUNT(*) AS c FROM craft_schema_migrations GROUP BY version')
      .all() as Array<{ version: number; c: number }>;
    db.close();

    for (const row of rows) {
      assert.equal(
        row.c,
        1,
        `the migration ${row.version} is recorded once — and once only: ${JSON.stringify(rows)}`
      );
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('The migration of one process does not undo the work of another', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-race-shape-'));
  const databasePath = sharedWorkspacePath(dir);

  try {
    makeOldWorkspace(databasePath);

    await Promise.all(
      Array.from({ length: 4 }, () => migrateInProcess(databasePath))
    );

    // And the shape of the workspace is whole — every column the
    // migrations add is there.
    const db = new DatabaseSync(databasePath, { readOnly: true });
    const missing = missingSchemaColumns(db);
    db.close();

    assert.deepEqual(
      missing,
      [],
      `no column of the migrations is missing: ${JSON.stringify(missing)}`
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
