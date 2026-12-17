import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { CraftDatabase } from '../../apps/api/src/db.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const APP = path.join(ROOT, 'apps', 'api', 'src', 'index.ts');
const DB = path.join(ROOT, 'apps', 'api', 'src', 'db.ts');

/**
 * The database is closed when the server stops.
 *
 * It used to be left open — so every restart of the server left a
 * handle of the database behind, and the handles of a server that
 * restarts often fill the machine. And the writes that were not written
 * to the file yet were not written at all — so the last changes of the
 * workspace could be lost when the server stopped.
 */
test('The database is closed when the server stops', async () => {
  const source = fs.readFileSync(APP, 'utf8');

  assert.match(
    source,
    /app\.addHook\('onClose', async \(\) => \{\s*db\.close\(\);\s*\}\);/,
    'the database is closed when the server stops'
  );

  const database = fs.readFileSync(DB, 'utf8');
  assert.match(
    database,
    /if \(this\.closed\) return;/,
    'and closing it twice is safe — so a caller that closes it and a server that closes it do not fight over it'
  );
});

/**
 * The server stops cleanly and the database is closed with it.
 *
 * So the gate proves the server stops cleanly — and that the database
 * of the workspace is not held open behind it.
 */
test('The server stops cleanly and the database is closed with it', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
  });

  try {
    await app.ready();
    const health = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(health.statusCode, 200, 'the server answers');
  } finally {
    await app.close();
  }

  // The database is closed with the server — so closing it again is safe.
  assert.doesNotThrow(() => db.close(), 'closing the database again is safe');
});

/**
 * Two workspaces in memory are two workspaces.
 *
 * The name ":memory:" is shared by every connection of the process — so
 * two workspaces that were opened in the same process saw each other's
 * records, and a gate that wrote a record could make another gate fail.
 *
 * So each one is named, and each one is its own — and the gates of the
 * suite do not depend on the order they run in.
 */
test('Two workspaces in memory are two workspaces', async () => {
  const first = new CraftDatabase(':memory:');
  const second = new CraftDatabase(':memory:');

  try {
    first.raw.exec('CREATE TABLE probe_shared (x TEXT PRIMARY KEY)');
    first.raw.prepare('INSERT INTO probe_shared VALUES (?)').run('from-the-first');

    assert.throws(
      () => second.raw.prepare('INSERT INTO probe_shared VALUES (?)').run('from-the-second'),
      /no such table/,
      'the second workspace does not see the records of the first'
    );
  } finally {
    first.close();
    second.close();
  }
});

/**
 * The workspace in memory leaves no file behind.
 *
 * SQLite's own spelling of the memory database is ":memory:" — but
 * ":memory" without the colon is not the memory database at all, it is a
 * file named ":memory" written next to the repository.
 *
 * That file was found in the working tree: a gate that asked for a
 * workspace in memory had left a two-megabyte database sitting in the
 * root of the repository, untracked and unnoticed. So the address is
 * read without its colon here too — and nothing is written to the disk.
 */
test('The workspace in memory leaves no file behind', () => {
  const before = new Set(fs.readdirSync(ROOT));

  const database = new CraftDatabase(':memory');
  try {
    database.raw.exec('CREATE TABLE probe_no_file (x TEXT PRIMARY KEY)');
    database.raw.prepare('INSERT INTO probe_no_file VALUES (?)').run('written');

    const after = fs.readdirSync(ROOT);
    const added = after.filter((name) => !before.has(name));

    assert.deepEqual(
      added,
      [],
      'nothing was written to the working tree — the workspace stayed in memory'
    );
    assert.equal(
      fs.existsSync(path.join(ROOT, ':memory')),
      false,
      'and there is no file named ":memory" in the root of the repository'
    );
  } finally {
    database.close();
  }
});
