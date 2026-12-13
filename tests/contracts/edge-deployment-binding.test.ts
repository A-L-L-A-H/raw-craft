import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WORKER = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'worker.ts');
const WRANGLER = path.join(ROOT, 'apps', 'edge-cloudflare', 'wrangler.toml');
const DEPLOY_WORKFLOW = path.join(ROOT, '.github', 'workflows', 'deploy-cloudflare.yml');

/**
 * The name of a binding has to be the same everywhere.
 *
 * The test bound the key-value store as CONTROL_PLANE_KV, while the worker
 * and the wrangler configuration name it OIDC_SESSIONS_KV, so the worker
 * never read it and the whole path of the revocation through the store was
 * never walked. The name is checked from the worker and from the
 * configuration, so a test that names it another way is caught.
 */
test('The name of the key-value store binding is the same everywhere', () => {
  const worker = fs.readFileSync(WORKER, 'utf8');
  const wrangler = fs.readFileSync(WRANGLER, 'utf8');

  // The worker reads one binding.
  const bindingMatch = worker.match(/OIDC_SESSIONS_KV\?: KvNamespaceLike/);
  assert.ok(bindingMatch, 'the worker declares the key-value store binding');

  assert.match(
    worker,
    /env\.OIDC_SESSIONS_KV/,
    'the worker reads the key-value store binding'
  );

  // The configuration binds that name.
  assert.match(
    wrangler,
    /binding = "OIDC_SESSIONS_KV"/,
    'the configuration binds the key-value store under that name'
  );

  // The old name is gone.
  assert.equal(
    /CONTROL_PLANE_KV/.test(worker),
    false,
    'the worker does not use the old name'
  );
  assert.equal(
    /CONTROL_PLANE_KV/.test(wrangler),
    false,
    'the configuration does not use the old name'
  );
});

test('The test that walks the worker binds the store under the name the worker reads', () => {
  const evalTest = fs.readFileSync(
    path.join(ROOT, 'tests', 'contracts', 'eval-edge-release-v1.test.ts'),
    'utf8'
  );

  assert.match(
    evalTest,
    /OIDC_SESSIONS_KV:/,
    'the test binds the key-value store under the name the worker reads'
  );

  // The old name may be mentioned in a comment, but never used as a binding.
  const bindings = evalTest
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
  assert.equal(
    /CONTROL_PLANE_KV/.test(bindings),
    false,
    'the test does not bind the store under a name the worker never reads'
  );
});

/**
 * The tables of the control plane live in the database, so the migration
 * has to be applied by the path that deploys the worker.
 *
 * It was not: the workflow deployed the worker and nothing else, so a
 * fresh database had no tables at all and the worker answered nothing but
 * an error.
 */
test('The path that deploys the worker applies the migration of the database', () => {
  const workflow = fs.readFileSync(DEPLOY_WORKFLOW, 'utf8');

  assert.match(
    workflow,
    /d1 migrations apply/,
    'the deployment applies the migration of the database'
  );
  assert.match(
    workflow,
    /command: deploy/,
    'the deployment still deploys the worker'
  );

  // The migration comes before the deployment, so the worker never serves a
  // request against a database that has no tables yet.
  const migrationAt = workflow.indexOf('d1 migrations apply');
  const deployAt = workflow.indexOf('command: deploy');
  assert.ok(migrationAt > 0 && deployAt > 0, 'the workflow has both steps');
  assert.ok(
    migrationAt < deployAt,
    'the migration is applied before the worker is deployed'
  );
});

test('The migration of the database names the tables the worker writes to', () => {
  const migration = fs.readFileSync(
    path.join(ROOT, 'apps', 'edge-cloudflare', 'migrations', '0001_control_plane.sql'),
    'utf8'
  );
  // The queries live in the store, which is what talks to the database.
  const store = fs.readFileSync(
    path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'd1Store.ts'),
    'utf8'
  );

  // Every table the worker writes to has to exist in the migration.
  const tables = [
    'oidc_auth_codes',
    'oidc_tokens',
    'webhook_endpoints',
    'webhook_deliveries',
    'otel_spans',
    'otel_metrics',
    'brain_synced_tasks',
  ];

  for (const table of tables) {
    assert.match(
      migration,
      new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`),
      `the migration creates ${table}`
    );
    assert.match(
      store,
      new RegExp(`(?:INTO|UPDATE|FROM) ${table}\\b`),
      `the worker writes to ${table}`
    );
  }
});
