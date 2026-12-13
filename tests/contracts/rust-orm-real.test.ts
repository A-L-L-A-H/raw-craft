import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SERVER_CONTROLLERS = path.join(ROOT, 'apps', 'server', 'src', 'controllers');
const SERVER_DB = path.join(ROOT, 'apps', 'server', 'src', 'db');

/**
 * The Rust core server answers with what it holds.
 *
 * Its handlers used to answer with whatever they were given: a search
 * returned nothing, a write echoed the body, and a removal said it had
 * happened. The parity gate could not see it, because the gate only looked
 * for the path of a route in the source.
 *
 * This gate reads the handlers and refuses one that answers with a literal
 * instead of touching the database.
 */
test('The ORM handlers of the Rust server reach the database', () => {
  const source = fs.readFileSync(path.join(SERVER_CONTROLLERS, 'orm.rs'), 'utf8');

  // Every handler of the ORM reaches the engine, which reads the table it
  // names. A handler that answers with a literal never does.
  const handlers = source.split(/pub async fn /).slice(1);
  assert.ok(handlers.length >= 5, 'the ORM has a handler for each operation');

  for (const handler of handlers) {
    const name = handler.slice(0, handler.indexOf('(')).trim();
    if (!name) continue;

    assert.ok(
      handler.includes('OrmEngine'),
      `the handler '${name}' reaches the engine that reads the table`
    );
    assert.equal(
      /json!\(\{\s*"records"\s*:\s*\[\]\s*\}\)/.test(handler),
      false,
      `the handler '${name}' must not answer with an empty list`
    );
  }
});

test('The ORM of the Rust server reads and writes the records', () => {
  const orm = fs.readFileSync(path.join(SERVER_DB, 'orm.rs'), 'utf8');

  // The engine the handlers use.
  for (const method of [
    'pub async fn search',
    'pub async fn read',
    'pub async fn create',
    'pub async fn write',
    'pub async fn unlink',
  ]) {
    assert.ok(orm.includes(method), `the engine holds '${method}'`);
  }

  // The values of a record are checked against the fields the model
  // declares, the way the data plane checks them.
  assert.ok(
    orm.includes('coerce_field_value'),
    'the values of a record are checked against the fields of the model'
  );
  assert.ok(
    orm.includes('Expected one of'),
    'a value outside the declared options is refused'
  );
});

test('The Rust server reads its models from the contract', () => {
  const orm = fs.readFileSync(path.join(SERVER_DB, 'orm.rs'), 'utf8');
  const sync = fs.readFileSync(path.join(SERVER_DB, 'schema_sync.rs'), 'utf8');

  assert.ok(
    orm.includes('load_models_contract()'),
    'the engine reads the models of the contract'
  );
  assert.ok(
    sync.includes('load_models_contract()'),
    'the schema is created from the models of the contract'
  );
});

test('No handler of the Rust server answers with a literal', () => {
  const files = fs.readdirSync(SERVER_CONTROLLERS).filter((f) => f.endsWith('.rs'));
  const offenders: string[] = [];

  for (const file of files) {
    const source = fs.readFileSync(path.join(SERVER_CONTROLLERS, file), 'utf8');
    const handlers = source.split(/pub async fn /).slice(1);

    for (const handler of handlers) {
      const name = handler.slice(0, handler.indexOf('(')).trim();
      if (!name || name.startsWith('routes')) continue;

      // A handler that reaches the engine, the contract or the database
      // directly is real. One that does not is answering from a literal.
      const reaches =
        handler.includes('OrmEngine') ||
        handler.includes('load_addons_contract') ||
        handler.includes('ctx.db');
      if (!reaches) {
        offenders.push(`${file}: ${name}`);
        continue;
      }

      // A handler that returns an empty list is still a literal, even when
      // it holds the connection.
      if (
        /json!\(\{\s*"(records|items|events|workspaces|notifications|models)"\s*:\s*\[\]/.test(
          handler
        )
      ) {
        offenders.push(`${file}: ${name} answers with an empty list`);
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `every handler of the Rust server has to reach the data: ${offenders.join(', ')}`
  );
});

test('The Rust server carries out the actions a model declares', () => {
  const actions = fs.readFileSync(path.join(SERVER_DB, 'actions.rs'), 'utf8');

  // The actions the workspace declares.
  for (const action of ['advance_stage', 'mark_resolved', 'toggle_flag', 'bump_metric']) {
    assert.ok(actions.includes(action), `the action '${action}' is carried out`);
  }

  // The stage of a record is the field that carries the life of the record,
  // looked at by name the way the data plane looks at it.
  assert.ok(
    actions.includes('["stage", "status", "phase", "pipeline"]'),
    'the stage of a record is the field the data plane picks'
  );

  const asyncTests = (actions.match(/#\[tokio::test\]/g) ?? []).length;
  const plainTests = (actions.match(/\n    #\[test\]/g) ?? []).length;
  const testCount = asyncTests + plainTests;
  assert.ok(
    testCount >= 3,
    `the actions hold at least three tests of their own, found ${testCount}`
  );
});

test('The Rust server holds tests of its own for the engine', () => {
  const orm = fs.readFileSync(path.join(SERVER_DB, 'orm.rs'), 'utf8');
  const testCount = (orm.match(/#\[tokio::test\]/g) ?? []).length;

  assert.ok(
    testCount >= 4,
    `the engine holds at least four tests of its own, found ${testCount}`
  );
});
