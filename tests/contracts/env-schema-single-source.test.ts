import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ENV_SCHEMA_CONTRACT,
  getContractParitySummary,
} from '../../packages/contracts/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ENV_SCHEMA = path.join(ROOT, 'contracts', 'env-schema.json');
const ENV_EXAMPLE = path.join(ROOT, '.env.example');

interface EnvVariable {
  key: string;
  default?: string;
  description?: string;
  inEnvExample?: boolean;
}

function declaredVariables(): EnvVariable[] {
  const schema = JSON.parse(fs.readFileSync(ENV_SCHEMA, 'utf8')) as {
    variables: EnvVariable[];
  };
  return schema.variables;
}

/**
 * A variable of the contract is named once.
 *
 * `CRAFT_CONTRACT_DRIFT_MODE` was declared twice — once with the
 * default `"0"`, and once with the default `"report"`. The two
 * contradicted each other, and the example of the environment had only
 * one line for the key.
 *
 * So the contract held thirty seven variables while it named thirty six
 * — and the count is what the meta answer of the data plane publishes
 * (`contractedEnvVarsCount`). The interface was told the workspace had
 * thirty seven environment variables when it has thirty six.
 */
test('A variable of the contract is named once', () => {
  const seen = new Set<string>();
  const duplicated: string[] = [];

  for (const variable of declaredVariables()) {
    if (seen.has(variable.key)) duplicated.push(variable.key);
    seen.add(variable.key);
  }

  assert.deepEqual(
    [...new Set(duplicated)].sort(),
    [],
    `a variable of the contract is named once: ${[...new Set(duplicated)].join(', ')}`
  );
});

/**
 * The count the meta answer publishes is the count of the variables.
 *
 * The count is taken from the length of the list — so a list that names
 * a variable twice is counted twice, and the answer says more
 * environment variables than the workspace has.
 */
test('The count the meta answer publishes is the count of the variables', () => {
  const summary = getContractParitySummary();
  const distinct = new Set(
    declaredVariables().map((variable) => variable.key)
  ).size;

  assert.equal(
    summary.contractedEnvVarsCount,
    distinct,
    'the count of the environment variables is the count of the names the contract holds'
  );
  assert.equal(
    ENV_SCHEMA_CONTRACT.variables.length,
    distinct,
    'and the contract itself holds no variable twice'
  );
});

/**
 * The default of a variable is the one the code falls back to.
 *
 * The mode of the drift of a contract is read by
 * `resolveContractDriftMode()` in the data plane, and its fallback is
 * `'report'`. So the contract has to say the same — a contract that
 * says `"0"` promises a fallback that the code does not have.
 */
test('The default of the mode of the drift is the one the code falls back to', () => {
  const drift = declaredVariables().find(
    (variable) => variable.key === 'CRAFT_CONTRACT_DRIFT_MODE'
  );

  assert.ok(drift, 'the mode of the drift is declared');
  assert.equal(
    drift.default,
    'report',
    'the default of the contract is the fallback of resolveContractDriftMode()'
  );
});

/**
 * The value the example of the environment carries is the default of the
 * contract.
 *
 * The example is what a deployment copies — so when it carries a value
 * for a variable, that value has to be the default the contract
 * declares. A variable whose example line is empty is left to the
 * deployment, so there is nothing to hold it to.
 */
test('The value the example carries is the default of the contract', () => {
  const example = fs.readFileSync(ENV_EXAMPLE, 'utf8');
  const lines = new Map<string, string>();
  for (const line of example.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;
    lines.set(trimmed.slice(0, separator).trim(), trimmed.slice(separator + 1).trim());
  }

  const mismatched: string[] = [];
  for (const variable of declaredVariables()) {
    if (variable.default === undefined) continue;
    const inExample = lines.get(variable.key);
    // The example leaves the value to the deployment — there is nothing
    // to hold the contract to.
    if (inExample === undefined || inExample === '') continue;
    if (inExample !== variable.default) {
      mismatched.push(
        `${variable.key}: the contract says "${variable.default}", the example says "${inExample}"`
      );
    }
  }

  assert.deepEqual(
    mismatched,
    [],
    `the value the example carries is the default of the contract: ${mismatched.join(' | ')}`
  );
});

/**
 * The copies of the contract that are embedded name a variable once too.
 *
 * The contract is embedded in the Go bundle and in the Rust crate — so a
 * variable that is named twice in the contract is named twice in every
 * plane that reads it.
 */
test('The copies of the contract that are embedded name a variable once', () => {
  const copies: Array<{ name: string; text: string }> = [
    { name: 'contracts/env-schema.json', text: fs.readFileSync(ENV_SCHEMA, 'utf8') },
    {
      name: 'apps/control-plane/internal/contracts/bundle/env-schema.json',
      text: fs.readFileSync(
        path.join(
          ROOT,
          'apps',
          'control-plane',
          'internal',
          'contracts',
          'bundle',
          'env-schema.json'
        ),
        'utf8'
      ),
    },
    {
      name: 'packages/go-contracts/bundle/env-schema.json',
      text: fs.readFileSync(
        path.join(ROOT, 'packages', 'go-contracts', 'bundle', 'env-schema.json'),
        'utf8'
      ),
    },
  ];

  const duplicated: string[] = [];
  for (const copy of copies) {
    const schema = JSON.parse(copy.text) as { variables: EnvVariable[] };
    const seen = new Set<string>();
    for (const variable of schema.variables) {
      if (seen.has(variable.key)) duplicated.push(`${copy.name}: ${variable.key}`);
      seen.add(variable.key);
    }
  }

  assert.deepEqual(
    duplicated,
    [],
    `a variable of the contract is named once, in every copy of it: ${duplicated.join(', ')}`
  );
});
