import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TS_ENGINE = path.join(ROOT, 'apps', 'api', 'src', 'orm', 'ormEngine.ts');
const RUST_ACTIONS = path.join(ROOT, 'apps', 'server', 'src', 'db', 'actions.rs');

/**
 * The change of a record and the event that records it are written
 * together.
 *
 * They used to be written one after the other — so an event that could
 * not be written left the record changed and the caller told the action
 * had failed. So the caller tried it again, and the record moved twice: a
 * stage that was advanced went two stages on, and a stage that was
 * closed was closed again.
 */
test('The change of a record and the event that records it are written together', () => {
  const ts = fs.readFileSync(TS_ENGINE, 'utf8');
  const rust = fs.readFileSync(RUST_ACTIONS, 'utf8');

  // The data plane.
  assert.match(
    ts,
    /public executeAction\([\s\S]*?this\.db\.exec\('BEGIN IMMEDIATE'\);/,
    'the action of the data plane is written in a transaction'
  );
  assert.match(
    ts,
    /public executeAction\([\s\S]*?this\.db\.exec\('COMMIT'\);/,
    'and it is committed'
  );
  assert.match(
    ts,
    /public executeAction\([\s\S]*?this\.db\.exec\('ROLLBACK'\);/,
    'and it is undone when the event cannot be written'
  );

  // The core server.
  assert.match(
    rust,
    /\.connection\(\)\s*\n\s*\.begin\(\)/,
    'the action of the core server is written in a transaction'
  );
  assert.match(
    rust,
    /transaction\.rollback\(\)\.await/,
    'and it is undone with the event'
  );
});

/**
 * The engine hands over the connection it works over.
 *
 * So a caller that has to write more than one thing can write it in a
 * transaction.
 */
test('The engine hands over the connection it works over', () => {
  const orm = fs.readFileSync(
    path.join(ROOT, 'apps', 'server', 'src', 'db', 'orm.rs'),
    'utf8'
  );

  assert.match(
    orm,
    /pub fn connection\(&self\) -> &C \{/,
    'the connection is handed over'
  );
});
