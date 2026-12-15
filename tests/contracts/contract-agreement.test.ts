import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildOpenApi31Document,
  FASTIFY_API_ZOD_CONTRACTS,
  getAllContractedRoutes,
} from '@craft/contracts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TYPES = path.join(ROOT, 'packages', 'ts-types', 'src', 'index.ts');
const SCHEMAS = path.join(ROOT, 'packages', 'contracts', 'src', 'apiSchemas.ts');
const BRAIN_SCHEMA = path.join(ROOT, 'contracts', 'brain-task.schema.json');

/**
 * The document holds every route the contract declares.
 *
 * The document was made of the Zod registry alone — so the routes that
 * have no schema of their own were not in it: the routes of the ORM, the
 * routes of the workspaces, the endpoints of the compute sidecar and the
 * routes of the core server. So a client that was made from the document
 * could not call them, while the contract says they are there.
 */
test('The document holds every route the contract declares', () => {
  const doc = buildOpenApi31Document();
  const toOpenApi = (routePath: string): string =>
    routePath.replace(/:([A-Za-z0-9_]+)/g, '{$1}');

  const missing = getAllContractedRoutes().filter(
    (route: { method: string; path: string }) =>
      !doc.paths?.[toOpenApi(route.path)]?.[route.method.toLowerCase()]
  );

  assert.deepEqual(
    missing.map((route: { method: string; path: string }) => `${route.method} ${route.path}`),
    [],
    'every route the contract declares is in the document'
  );
});

/**
 * An amount of a ledger is a whole number of cents.
 *
 * It used to be any number — so a fraction of a cent passed the
 * contract, while the Rust engine refused it and the fallback threw. So
 * the three planes disagreed about the same request.
 */
test('An amount of a ledger is a whole number of cents', () => {
  const body = FASTIFY_API_ZOD_CONTRACTS['POST /api/compute/reconcile']?.body;
  assert.ok(body, 'the contract of the reconciliation is there');

  const fractional = body.safeParse({
    entries: [{ refCode: 'A', debitCents: 1200.5, creditCents: 0, currency: 'USD' }],
  });
  assert.equal(fractional.success, false, 'a fraction of a cent is refused');

  const whole = body.safeParse({
    entries: [{ refCode: 'A', debitCents: 1200, creditCents: 0, currency: 'USD' }],
  });
  assert.equal(whole.success, true, 'a whole cent is accepted');

  const asText = body.safeParse({
    entries: [{ refCode: 'A', debitCents: '1200', creditCents: '0', currency: 'USD' }],
  });
  assert.equal(asText.success, true, 'and so is the exact text of one');
});

/**
 * The shared types are the types the contracts use.
 *
 * The role of the security was left out of the shared type, and the
 * continent was named the way no world names it — so a person whose role
 * is the role of the security could not be represented, and a continent
 * the shared type named was a continent that does not exist.
 */
test('The shared types are the types the contracts use', () => {
  const source = fs.readFileSync(TYPES, 'utf8');

  assert.match(
    source,
    /export type AuthRole = 'Admin' \| 'Director' \| 'SecOps' \| 'Engineer' \| 'Operator';/,
    'the role of the security is in the shared type'
  );
  assert.match(
    source,
    /export type ContinentId = 'the-core' \| 'the-business' \| 'the-frontier';/,
    'the continents are the ones the universe of the workspace uses'
  );
  assert.doesNotMatch(
    source,
    /'character_ref'|'avatar_ref'/,
    'and the type of a field names only the types a column can have'
  );
});

/**
 * The language of a workspace is one the workspace knows.
 *
 * It used to be any text in one of the shapes — so a language that is
 * not one of them passed the contract, while the same shape elsewhere
 * names the two the workspace has.
 */
test('The language of a workspace is one the workspace knows', () => {
  const source = fs.readFileSync(SCHEMAS, 'utf8');

  const loose = source.match(/locale: z\.string\(\)\.optional\(\)/g) ?? [];
  assert.deepEqual(loose, [], 'no shape of the settings takes any text as a language');
});

/**
 * The categories of a skill are named in one place.
 *
 * The list was written out again in four places — so a category that was
 * added to one of them was not in the others, and a skill of that
 * category was refused by the route and accepted by the store.
 */
test('The categories of a skill are named in one place', () => {
  const server = fs.readFileSync(
    path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneRouter.ts'),
    'utf8'
  );
  const sdk = fs.readFileSync(path.join(ROOT, 'packages', 'sdk', 'src', 'types.ts'), 'utf8');
  const store = fs.readFileSync(
    path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'forgeStore.ts'),
    'utf8'
  );
  const schemas = fs.readFileSync(SCHEMAS, 'utf8');

  for (const [name, source] of [
    ['the server', server],
    ['the client', sdk],
    ['the store', store],
    ['the contract', schemas],
  ] as const) {
    assert.doesNotMatch(
      source,
      /'architecture'[\s\S]{0,80}'security'[\s\S]{0,80}'verification'/,
      `${name} does not write the categories out again`
    );
  }

  assert.match(schemas, /z\.enum\(SKILL_CATEGORIES\)/, 'the contract uses the list');
  assert.match(server, /SKILL_CATEGORIES\.includes\(body\.category\)/, 'and so does the server');
});

/**
 * Every domain a task of the workspace carries is a domain the contract
 * names.
 *
 * The list of the domains did not have the domain of the control plane —
 * so a task of the workspace was refused by the contract that declares
 * the shape of a task.
 */
test('Every domain a task of the workspace carries is a domain the contract names', () => {
  const schema = JSON.parse(fs.readFileSync(BRAIN_SCHEMA, 'utf8')) as {
    properties: { domain: { enum: string[] } };
  };
  const declared = new Set(schema.properties.domain.enum);

  const taskDir = path.join(ROOT, 'brain', 'tasks');
  if (!fs.existsSync(taskDir)) return;

  const used = new Set<string>();
  for (const file of fs.readdirSync(taskDir)) {
    if (!file.endsWith('.md')) continue;
    const match = /^domain:\s*(.+)$/m.exec(fs.readFileSync(path.join(taskDir, file), 'utf8'));
    if (match?.[1]) used.add(match[1].trim());
  }

  const missing = [...used].filter((domain) => !declared.has(domain));
  assert.deepEqual(
    missing,
    [],
    `every domain a task carries is a domain the contract names: ${missing.join(', ')}`
  );
});
