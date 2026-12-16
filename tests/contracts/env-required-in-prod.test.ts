import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const COMPOSE = path.join(ROOT, 'deploy', 'docker-compose.yml');
const ENV_SCHEMA = path.join(ROOT, 'contracts', 'env-schema.json');

interface EnvVariable {
  key: string;
  sensitivity?: string;
  required?: boolean;
  requiredInProd?: boolean;
  inEnvExample?: boolean;
  purpose?: string;
}

/**
 * The variables the contract calls required in production are required.
 *
 * The list was written out again in the gate — so a variable that the
 * contract called required and the gate did not name was required by
 * nothing. And the issuer was one of them: the contract called it
 * required in production, and the deployment passed it as empty when it
 * was not set — so the control plane issued tokens that named an
 * address nobody could reach, and every client that checked the issuer
 * refused them.
 *
 * The list is read from the contract now — so a variable that the
 * contract calls required is required in the deployment, and a variable
 * that is added to the contract is held to it as well.
 */
test('The variables the contract calls required in production are required', () => {
  const source = fs.readFileSync(COMPOSE, 'utf8');
  const schema = JSON.parse(fs.readFileSync(ENV_SCHEMA, 'utf8')) as {
    variables: EnvVariable[];
  };

  const requiredInProd = schema.variables.filter((variable) => variable.requiredInProd);
  assert.ok(
    requiredInProd.length > 0,
    'the contract calls at least one variable required in production'
  );

  for (const variable of requiredInProd) {
    assert.ok(
      source.includes(`${variable.key}: \${${variable.key}:?`),
      `${variable.key} has to be set — the contract calls it required in production (${variable.purpose ?? ''})`
    );
  }
});

/**
 * The variables the contract calls required are required.
 *
 * The same way — a variable that the contract calls required and the
 * deployment does not is a stack that starts without it.
 */
test('The variables the contract calls required are required', () => {
  const source = fs.readFileSync(COMPOSE, 'utf8');
  const schema = JSON.parse(fs.readFileSync(ENV_SCHEMA, 'utf8')) as {
    variables: EnvVariable[];
  };

  for (const variable of schema.variables.filter((entry) => entry.required)) {
    assert.ok(
      source.includes(`${variable.key}: \${${variable.key}:?`),
      `${variable.key} has to be set — the contract calls it required (${variable.purpose ?? ''})`
    );
  }
});
