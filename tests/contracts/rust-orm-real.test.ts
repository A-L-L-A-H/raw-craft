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
  // The gate is not a handler; it is the check every handler that writes
  // passes before it answers.
  const files = fs
    .readdirSync(SERVER_CONTROLLERS)
    .filter((f) => f.endsWith('.rs') && f !== 'gate.rs');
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

test('The Rust server hashes a password the way the data plane does', () => {
  const auth = fs.readFileSync(path.join(SERVER_DB, 'auth.rs'), 'utf8');

  // The derivation is scrypt on both sides, with the same salt and the same
  // parameters. A session that was issued on one side has to be honoured on
  // the other, so the two have to agree on how a password is protected.
  assert.ok(
    auth.includes('scrypt::scrypt('),
    'the password is protected with scrypt, the derivation the data plane uses'
  );
  assert.equal(
    /Pbkdf2/.test(auth),
    false,
    'the password must not be derived with PBKDF2; the two sides have to agree'
  );

  // The stored value is the shape the data plane stores.
  assert.ok(
    auth.includes('format!("{}:{}", hex_encode(&salt), hex_encode(&derived))') ||
      auth.includes('format!("{salt_hex}:{}", hex_encode(&derived))'),
    'the stored value is the shape the data plane stores'
  );

  // A vector the data plane produced is held to.
  assert.ok(
    auth.includes('CROSS_RUNTIME_VECTOR'),
    'the crate holds a vector the data plane produced'
  );
});

test('The Rust server writes the data its routes read', () => {
  const seed = fs.readFileSync(path.join(SERVER_DB, 'seed.rs'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'apps', 'server', 'src', 'app.rs'), 'utf8');

  assert.ok(
    seed.includes('seed_demo_operators'),
    'the server writes the demo operators'
  );
  assert.ok(
    app.includes('seed_demo_operators'),
    'the server writes them when it starts'
  );

  // The operators carry the role that decides what they may do, and the
  // data plane carries the same three.
  assert.ok(seed.includes('"usr-mina"'), 'the admin operator is written');
  assert.ok(seed.includes('"usr-taro"'), 'the director operator is written');
  assert.ok(seed.includes('"usr-kade"'), 'the engineer operator is written');

  const fastify = fs.readFileSync(
    path.join(ROOT, 'apps', 'api', 'src', 'authService.ts'),
    'utf8'
  );
  for (const id of ['usr-mina', 'usr-taro', 'usr-kade']) {
    assert.ok(fastify.includes(id), `the data plane writes '${id}' too`);
  }
});

test('The Rust server holds tests of its own for the engine', () => {
  const orm = fs.readFileSync(path.join(SERVER_DB, 'orm.rs'), 'utf8');
  const testCount = (orm.match(/#\[tokio::test\]/g) ?? []).length;

  assert.ok(
    testCount >= 4,
    `the engine holds at least four tests of its own, found ${testCount}`
  );
});
