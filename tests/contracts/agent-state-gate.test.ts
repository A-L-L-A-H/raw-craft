import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ROUTER = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneRouter.ts');
const RUNTIME = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'agentRuntime.ts');
const SDK_TYPES = path.join(ROOT, 'packages', 'sdk', 'src', 'types.ts');

/**
 * The routes that read the work of the workspace ask the caller who it
 * is.
 *
 * The state of the workspace was served to anybody — so the contents of
 * the diffs that were waiting to be applied were read by anybody who
 * asked, and so were the sessions, the pipelines, the skills and the
 * servers the agent talks to.
 */
const WORKSPACE_ROUTES = [
  '/api/control-plane/agent/status',
  '/api/control-plane/agent/stream',
  '/api/control-plane/agent/batches',
  '/api/control-plane/agent/pipelines',
  '/api/control-plane/agent/evals',
  '/api/control-plane/mcp/servers',
  '/api/control-plane/skills',
  '/api/control-plane/brain/dag',
];

test('The routes that read the work of the workspace ask the caller who it is', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    for (const url of WORKSPACE_ROUTES) {
      const response = await app.inject({ method: 'GET', url });
      assert.equal(
        response.statusCode,
        401,
        `${url} asks the caller who it is: ${response.body.slice(0, 160)}`
      );
    }
  } finally {
    await app.close();
  }
});

/**
 * The path of the workspace of the machine is not given to anybody.
 *
 * It is the path of the machine — it carries the name of the user and
 * the shape of the folders — and the status is served to anybody who
 * asks for it.
 */
test('The path of the workspace of the machine is not given to anybody', () => {
  const runtime = fs.readFileSync(RUNTIME, 'utf8');
  const types = fs.readFileSync(SDK_TYPES, 'utf8');

  assert.doesNotMatch(
    runtime,
    /workspaceRoot: this\.sandbox\.workspaceRoot/,
    'the path is not in the snapshot'
  );
  assert.doesNotMatch(
    types,
    /workspaceRoot: string;/,
    'and it is not in the type the client reads'
  );
});

/**
 * The path of the machine is not in the answer of the status.
 *
 * The route asks the caller now — but a caller is not a reason to hand
 * out the shape of the machine.
 */
test('The path of the machine is not in the answer of the status', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();
    const session = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    const token = (session.json() as { token?: string }).token;
    assert.ok(token, 'the demo operator has a session');

    const response = await app.inject({
      method: 'GET',
      url: '/api/control-plane/agent/status',
      headers: { authorization: `Bearer ${token}` },
    });

    assert.equal(response.statusCode, 200);
    assert.doesNotMatch(
      response.body,
      /workspaceRoot/,
      'the answer of the status carries no path of the machine'
    );
  } finally {
    await app.close();
  }
});
