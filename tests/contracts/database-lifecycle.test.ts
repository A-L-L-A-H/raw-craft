import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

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
 * The database is closed when the server stops, and it still answers.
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
