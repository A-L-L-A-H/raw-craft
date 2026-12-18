import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OBSERVABILITY_ROUTES = path.join(ROOT, 'apps', 'api', 'src', 'observability', 'observabilityRoutes.ts');
const EDGE_SYNC_BRIDGE = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'edgeSyncBridge.ts');

/**
 * The answer of a route does not carry the path of the machine.
 *
 * The answer of the index of the workspace carried the message of the
 * error of the filesystem — and that message carries the name of the
 * file that was missing and the folder it was looked for in:
 *
 *   ENOENT: no such file or directory, open
 *   '/workspace/apps/api/contracts/workspace-registry.json'
 *
 * So the answer told the caller the shape of the disk of the machine,
 * and the folder the server was started in — which is the inside of the
 * deployment, and nobody outside of it has any business knowing it.
 *
 * So the root of the monorepo is resolved from the place of the module
 * and not from the working directory of the process — a container starts
 * the server in the folder of the data plane, so every path was looked
 * for one folder too low — and the message of the error is logged on the
 * server and never sent.
 */

/** The things an answer must never carry. */
const FORBIDDEN_IN_AN_ANSWER: readonly { pattern: RegExp; why: string }[] = [
  { pattern: /ENOENT/, why: 'the error of the filesystem is the inside of the server' },
  { pattern: /no such file or directory/i, why: 'the error of the filesystem is the inside of the server' },
  { pattern: /\/workspace\//, why: 'the folder the server was started in is the inside of the deployment' },
  { pattern: /\/opt\/repository\//, why: 'the folder of the build of the machine is the inside of the deployment' },
  { pattern: /node_modules/, why: 'the shape of the disk of the machine is the inside of the server' },
  // A name of a file of the monorepo is data — the graph of the workspace
  // names the files of the contracts. What is the inside of the machine is
  // the FOLDER it was looked for in — so that is what is forbidden.
  { pattern: /\/apps\/api\/contracts\//, why: 'the folder the file was looked for in is the inside of the machine' },
  { pattern: /\/apps\/edge-cloudflare\/migrations\//, why: 'the folder the file was looked for in is the inside of the machine' },
];

function assertNoPathLeak(body: string, where: string): void {
  for (const { pattern, why } of FORBIDDEN_IN_AN_ANSWER) {
    assert.doesNotMatch(
      body,
      pattern,
      `${where} carries the path of the machine — ${why}: ${body.slice(0, 300)}`
    );
  }
}

/**
 * The root of the monorepo is the place of the module, and not the
 * working directory of the process.
 *
 * The working directory is the folder the process was started in — and in
 * a container that is the folder of the data plane, so every path of the
 * workspace was looked for one folder too low. The root of the monorepo
 * is the place of the module: this file is in `apps/api/src/`, and the
 * root is three folders above it.
 */
test('The root of the monorepo is the place of the module, and not the working directory', () => {
  const observability = fs.readFileSync(OBSERVABILITY_ROUTES, 'utf8');
  const edgeBridge = fs.readFileSync(EDGE_SYNC_BRIDGE, 'utf8');

  for (const [name, source] of [
    ['the observability routes', observability],
    ['the edge bridge', edgeBridge],
  ] as const) {
    assert.doesNotMatch(
      source,
      /process\.cwd\(\)/,
      `${name} asks the working directory for the root of the monorepo`
    );
    assert.match(
      source,
      /import\.meta\.dirname/,
      `${name} resolves the root of the monorepo from the place of the module`
    );
    // The module is in apps/api/src/<folder>/ — so the root is four
    // folders above it.
    assert.match(
      source,
      /path\.resolve\(import\.meta\.dirname, '\.\.', '\.\.', '\.\.', '\.\.'\)/,
      `${name} resolves the root of the monorepo four folders above the module`
    );
  }
});

/**
 * The index of the workspace answers without the path of the machine.
 *
 * It reads the registry of the workspaces and the graph of the brain —
 * files of the monorepo, at the root of it. And the answer of a failure
 * says what happened without saying where on the disk it happened.
 */
test('The index of the workspace answers without the path of the machine', async () => {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const res = await app.inject({ method: 'GET', url: '/api/inventory/graph' });

    // The answer is the index of the workspace — and it is not an error.
    assert.equal(
      res.statusCode,
      200,
      `the index of the workspace is read: ${res.body.slice(0, 300)}`
    );
    assertNoPathLeak(res.body, 'the answer of the index of the workspace');
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The probe of the edge answers without the path of the machine.
 *
 * The dry run of the probe reads the migration of the edge — a file of
 * the monorepo, at the root of it. And the answer of a failure says what
 * happened without saying where on the disk it happened.
 */
test('The probe of the edge answers without the path of the machine', async () => {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const res = await app.inject({
      method: 'POST',
      url: '/api/control-plane/edge/probe',
      headers: { 'Content-Type': 'application/json' },
      payload: { forceDryRun: true },
    });

    // The dry run reads the migration of the edge, and the answer is the
    // report of the probe.
    assert.equal(
      res.statusCode,
      200,
      `the probe of the edge runs: ${res.body.slice(0, 300)}`
    );
    assertNoPathLeak(res.body, 'the answer of the probe of the edge');
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The doctor of the monorepo answers without the path of the machine.
 *
 * It reads the files of the monorepo — the aliases of the workspace, the
 * manifest, the lockfile. And the answer of a failure says what happened
 * without saying where on the disk it happened.
 */
test('The doctor of the monorepo answers without the path of the machine', async () => {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const res = await app.inject({ method: 'GET', url: '/api/control-plane/doctor' });

    assert.equal(
      res.statusCode,
      200,
      `the doctor of the monorepo runs: ${res.body.slice(0, 300)}`
    );
    assertNoPathLeak(res.body, 'the answer of the doctor of the monorepo');
  } finally {
    await app.close();
    db.close();
  }
});
