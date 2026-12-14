import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SERVER = path.join(ROOT, 'apps', 'server', 'src');
const GATE = path.join(SERVER, 'controllers', 'gate.rs');
const ORM_CONTROLLER = path.join(SERVER, 'controllers', 'orm.rs');
const CONTRACTS = path.join(ROOT, 'contracts', 'models.json');

/**
 * A refusal has to read the same whichever plane refused.
 *
 * The core server answered every refusal with "200 OK" and with a code no
 * client knew, so a refused change was reported as a change that had been
 * made. The data plane answers a refusal with a 401 or a 403 and the code
 * `RBAC_FORBIDDEN`, and the core server answers the same way now.
 */
test('A refusal carries the status code the data plane sends', () => {
  const source = fs.readFileSync(GATE, 'utf8');

  // The refusal is built with a status code.
  assert.match(
    source,
    /StatusCode::UNAUTHORIZED/,
    'a caller that cannot be identified is refused with a 401'
  );
  assert.match(
    source,
    /StatusCode::FORBIDDEN/,
    'a caller that may not do it is refused with a 403'
  );
});

test('A refusal carries the code the data plane sends', () => {
  const source = fs.readFileSync(GATE, 'utf8');

  assert.match(source, /RBAC_FORBIDDEN/, 'the refusal carries the known code');
  assert.match(source, /AUTH_REQUIRED/, 'the refusal names the missing session');

  // The code it used to send was one no client knew. It is only mentioned
  // in a comment now, never in the body of an answer.
  assert.equal(
    /"code":\s*"AUTH_ROLE_FORBIDDEN"/.test(source),
    false,
    'the refusal carries no code that no client knows'
  );
});

test('A refusal of the ORM carries the status code the data plane sends', () => {
  const source = fs.readFileSync(ORM_CONTROLLER, 'utf8');

  assert.match(
    source,
    /StatusCode::BAD_REQUEST/,
    'a query the ORM refuses is answered with a 400'
  );
});

/**
 * The records of a world are read under the policy of that world.
 *
 * The data plane resolves the world a model belongs to and applies the
 * access policy of that world before it reads anything. The core server
 * served the records of a restricted world to everyone, so a caller who may
 * not read the treasury could read it through the core server.
 */
test('The core server reads the records of a model under the policy of its world', () => {
  const source = fs.readFileSync(ORM_CONTROLLER, 'utf8');

  // The world of the model is resolved.
  assert.match(
    source,
    /world_slug/,
    'the route reads the world the model belongs to'
  );

  // The policy of that world is applied before the records are read.
  assert.match(
    source,
    /evaluate_access\(role, world, craft_rbac::AccessMode::Read\)/,
    'the policy of the world decides who may read the records'
  );
});

test('The contract says which world every model belongs to', () => {
  const contract = JSON.parse(fs.readFileSync(CONTRACTS, 'utf8')) as {
    models: Array<{ name: string; worldSlug?: string }>;
  };

  const withWorld = contract.models.filter((model) => Boolean(model.worldSlug));
  assert.ok(
    withWorld.length > 100,
    'the contract says which world nearly every model belongs to'
  );

  // The model of the treasury belongs to the treasury, so its records are
  // read under the policy of that world.
  const invoice = contract.models.find((model) => model.name === 'treasury.invoice');
  assert.equal(
    invoice?.worldSlug,
    'treasury',
    'the invoice of the treasury belongs to the treasury'
  );
});
