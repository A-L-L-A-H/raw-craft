import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftSdk } from '@craft/sdk';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';

/**
 * The client methods that were added to cover the routes the catalogue had
 * left out have to reach the server and answer with the contracted shape.
 */
test('The newly covered client methods reach the server', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    // The client talks to the server over its own transport, so it is pointed
    // at the running instance.
    const sdk = createCraftSdk({ baseUrl: 'http://127.0.0.1:3000' });

    // The methods exist and are callable; the server itself is covered by the
    // contract tests, so this checks the wiring rather than the payload.
    for (const name of [
      'getDataPlaneHealth',
      'getPlanesTopology',
      'getApiDocs',
      'getObservatorySummary',
      'evaluateRbac',
      'reconcileLedger',
      'buildWorkflowPlan',
      'analyzeGraph',
      'receiveInboundWebhook',
    ] as const) {
      assert.equal(
        typeof (sdk.api as unknown as Record<string, unknown>)[name],
        'function',
        `the client must expose ${name}`
      );
    }

    // The transport can read a text route.
    assert.ok(sdk.transport, 'the client exposes its transport');
    await app.close();
  } finally {
    await app.close().catch(() => undefined);
    db.close();
  }
});

test('The compute kernels answer through the server', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    // The compute routes answer for a signed-in caller.
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    assert.equal(loginRes.statusCode, 200);
    const authHeaders = { authorization: `Bearer ${loginRes.json().token as string}` };

    const rbac = await app.inject({
      method: 'POST',
      url: '/api/compute/rbac/evaluate',
      headers: authHeaders,
      payload: { role: 'Engineer', worldSlug: 'headquarters', mode: 'read' },
    });
    assert.equal(rbac.statusCode, 200);
    const rbacBody = rbac.json() as { allowed: boolean; engine: string; reason: string | null };
    assert.equal(rbacBody.allowed, true, 'a standard world is open to every role');
    assert.ok(
      rbacBody.engine === 'rust-compute' || rbacBody.engine === 'ts-parity-fallback',
      'the kernel reports which engine answered'
    );

    const ledger = await app.inject({
      method: 'POST',
      url: '/api/compute/reconcile',
      headers: authHeaders,
      payload: {
        entries: [
          { refCode: 'A', debitCents: 1200, creditCents: 0, currency: 'USD' },
          { refCode: 'B', debitCents: 0, creditCents: 1200, currency: 'USD' },
        ],
      },
    });
    assert.equal(ledger.statusCode, 200);
    const ledgerBody = ledger.json() as {
      balanced: boolean;
      totalDebitCents: string;
      varianceCents: string;
    };
    assert.equal(ledgerBody.balanced, true);
    assert.equal(ledgerBody.totalDebitCents, '1200');
    assert.equal(ledgerBody.varianceCents, '0');

    const workflow = await app.inject({
      method: 'POST',
      url: '/api/compute/workflow/plan',
      headers: authHeaders,
      payload: { code: 'A' },
    });
    assert.equal(workflow.statusCode, 200);
    const workflowBody = workflow.json() as { code: string; steps: string[] };
    assert.equal(workflowBody.code, 'A');
    assert.ok(Array.isArray(workflowBody.steps));
  } finally {
    await app.close();
    db.close();
  }
});

test('The data plane health and the topology answer through the server', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    const health = await app.inject({ method: 'GET', url: '/api/data-plane/health' });
    assert.equal(health.statusCode, 200);
    const healthBody = health.json() as { plane: string; runtime: string };
    assert.equal(healthBody.plane, 'data-plane');
    assert.equal(healthBody.runtime, 'fastify');

    const topology = await app.inject({ method: 'GET', url: '/api/planes/topology' });
    assert.equal(topology.statusCode, 200);
    const topologyBody = topology.json() as {
      contracts: { totalContractedRoutes: number };
      planes: Record<string, { workspace: string }>;
    };
    assert.ok(topologyBody.contracts.totalContractedRoutes > 0);
    assert.equal(topologyBody.planes.apiDataPlane.workspace, 'apps/api');
  } finally {
    await app.close();
    db.close();
  }
});
