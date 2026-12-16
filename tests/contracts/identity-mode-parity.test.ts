import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GATE = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'gate.rs');
const ORM = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'orm.rs');
const ENV_SCHEMA = path.join(ROOT, 'contracts', 'env-schema.json');

/**
 * The two planes have to ask the same question the same way.
 *
 * The data plane lets the one operator of a machine change the workspace
 * without signing in, and the core server refused the same change — so the
 * same request was answered differently depending on which plane answered
 * it.
 */
test('The core server asks the caller the way the data plane asks', () => {
  const source = fs.readFileSync(GATE, 'utf8');

  assert.match(
    source,
    /fn is_solo_local\(\)/,
    'the core server knows the mode of the identity'
  );
  assert.match(
    source,
    /CRAFT_IDENTITY_MODE/,
    'the mode is read from the environment, the way the data plane reads it'
  );

  // The write of a workspace of one operator is not refused.
  //
  // The mode is asked of the database as well as of the environment — so
  // a workspace that has been claimed by an administrator is not the
  // machine of one operator any more, and the two planes answer the same
  // request the same way.
  assert.match(
    source,
    /if is_solo_local_now\(db\)\.await \{\s*return None;/,
    'the operator of the machine may change the workspace without signing in'
  );
});

test('The read of a world is not refused in the mode of one operator', () => {
  const source = fs.readFileSync(ORM, 'utf8');

  assert.match(
    source,
    /if !crate::controllers::gate::is_solo_local_now\(&ctx\.db\)\.await/,
    'the policy of the world is applied only when there is a role to check'
  );
});

test('The mode of the identity is declared in the contract of the environment', () => {
  const schema = JSON.parse(fs.readFileSync(ENV_SCHEMA, 'utf8')) as {
    variables: Array<{
      key: string;
      default?: string;
      inEnvExample?: boolean;
      description?: string;
    }>;
  };

  const variable = schema.variables.find(
    (entry) => entry.key === 'CRAFT_IDENTITY_MODE'
  );
  assert.ok(variable, 'the mode of the identity is declared');
  assert.equal(
    variable?.default,
    'solo-local',
    'the workspace runs as one operator on one machine by default'
  );
  assert.equal(variable?.inEnvExample, true, 'the mode is in the example of the environment');
});

test('A write of a workspace of one operator is accepted', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
  });

  try {
    await app.ready();

    // The workspace of one operator needs no session.
    const response = await app.inject({
      method: 'POST',
      url: '/api/orm/craft.notification?workspaceId=ws-studio-zero',
      payload: { title: 'Anonymous', body: 'The body', is_read: false },
    });

    assert.equal(
      response.statusCode,
      201,
      `the write of the operator of the machine is accepted: ${response.body}`
    );
  } finally {
    await app.close();
  }
});
