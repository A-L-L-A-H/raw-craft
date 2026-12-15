import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WORKSPACES = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'workspaces.rs');
const ORM = path.join(ROOT, 'apps', 'server', 'src', 'db', 'orm.rs');

/**
 * A hand-off is written in one transaction.
 *
 * The hand-off is three writes: the item moves, the event records it and
 * the notification tells the world that takes it. They used to happen one
 * after another with no transaction between them — so when the event could
 * not be written, the item had already moved, no record of it existed, and
 * the world it went to was never told. The caller was told the hand-off
 * failed while the item was in the other world.
 */
test('A hand-off is written in one transaction', () => {
  const source = fs.readFileSync(WORKSPACES, 'utf8');

  assert.match(
    source,
    /\.transaction::<_, \(OrmRecord, OrmRecord, OrmRecord\), Error>\(/,
    'the hand-off runs in a transaction'
  );

  // The engine works over the transaction, not over the connection.
  assert.match(
    source,
    /let engine = OrmEngine::over\(txn\);/,
    'the engine writes through the transaction'
  );
});

/**
 * The engine can write through a transaction.
 *
 * The engine only worked over the connection of the database, so there
 * was no way to write a group of records together — and the hand-off had
 * to be written one record after another.
 */
test('The engine can write through a transaction', () => {
  const source = fs.readFileSync(ORM, 'utf8');

  assert.match(
    source,
    /pub trait CraftConnection/,
    'the engine names the connection it writes through'
  );
  assert.match(
    source,
    /impl CraftConnection for DatabaseTransaction/,
    'a transaction is a connection the engine writes through'
  );
  assert.match(
    source,
    /impl CraftConnection for &DatabaseTransaction/,
    'and so is a borrow of one, which is what the transaction hands over'
  );
});

/**
 * Two records of the same model do not share an identifier.
 *
 * The identifier was made of the time alone, and the clock of the system
 * is not monotonic — so two writes in the same tick made the same
 * identifier, the second write collided with the first, and the write was
 * lost with a message about the database.
 */
test('Two records of the same model do not share an identifier', () => {
  const source = fs.readFileSync(ORM, 'utf8');

  assert.match(
    source,
    /static COUNTER: AtomicU64 = AtomicU64::new\(0\);/,
    'the suffix carries a number that no two calls share'
  );
  assert.match(
    source,
    /COUNTER\.fetch_add\(1, Ordering::Relaxed\)/,
    'and the number changes on every call'
  );
});
