import assert from 'node:assert/strict';
import test from 'node:test';
import Fastify from 'fastify';
import {
  FASTIFY_API_ZOD_CONTRACTS,
  getAllContractedDataPlaneRoutes,
  getAllContractedGatewayRoutes,
  getFastifyZodContract,
} from '@craft/contracts';
import {
  CraftDatabase,
  createCraftFastifyApp,
  CraftServerPluginHost,
  registerControlPlaneRoutes,
  registerKernelRoutes,
  registerZodContractValidation,
} from '../../apps/api/src/index.ts';
import { registerDataPlaneRoutes } from '../../apps/api/src/routes/dataPlane.ts';
import { registerObservabilityRoutes } from '../../apps/api/src/observability/observabilityRoutes.ts';
import {
  hydrateMarketplaceRuntime,
  registerMarketplaceRoutes,
} from '../../apps/api/src/plugins/marketplaceRoutes.ts';
import { CraftWasmBackendHost } from '../../apps/api/src/plugins/wasmRuntimeHost.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';

function assertMatchesZodResponse(routeKey: string, payload: unknown): void {
  const [method, ...rest] = routeKey.split(' ');
  const routePattern = rest.join(' ');
  const contract = getFastifyZodContract(method, routePattern);
  assert.ok(contract, `Missing Zod contract for ${routeKey}`);
  const parsed = contract.response.safeParse(payload);
  assert.equal(
    parsed.success,
    true,
    `Response schema drift on ${routeKey}: ${
      parsed.success ? '' : JSON.stringify(parsed.error.issues, null, 2)
    }`
  );
}

test('Zod Gate 1: 100% bi-directional parity between contracts/api-routes.json and FASTIFY_API_ZOD_CONTRACTS', () => {
  const contractedFastifyRoutes = [
    ...getAllContractedDataPlaneRoutes(),
    ...getAllContractedGatewayRoutes(),
  ];

  const contractedSet = new Set(
    contractedFastifyRoutes.map((r) => `${r.method.toUpperCase()} ${r.path}`)
  );
  const zodSet = new Set(Object.keys(FASTIFY_API_ZOD_CONTRACTS));

  const missingFromZod = [...contractedSet].filter((r) => !zodSet.has(r)).sort();
  const extraInZod = [...zodSet].filter((r) => !contractedSet.has(r)).sort();

  assert.deepEqual(
    missingFromZod,
    [],
    `Contracted routes missing Zod schemas: ${missingFromZod.join(', ')}`
  );
  assert.deepEqual(
    extraInZod,
    [],
    `Orphan Zod schemas not in contracts/api-routes.json: ${extraInZod.join(', ')}`
  );
  assert.equal(zodSet.size, contractedSet.size);
  assert.ok(zodSet.size >= 119, `Expected >= 119 Fastify Zod route contracts, got ${zodSet.size}`);
});

test('Zod Gate 2: Live Fastify 5 route table matches contracts/api-routes.json and Zod registry 1-for-1', async () => {
  const app = Fastify({ logger: false });
  const db = new CraftDatabase(':memory:');
  const liveRoutes = new Set<string>();

  app.addHook('onRoute', (routeOptions) => {
    const methods = Array.isArray(routeOptions.method)
      ? routeOptions.method
      : [routeOptions.method];
    for (const m of methods) {
      const upper = m.toUpperCase();
      if (upper === 'HEAD' || upper === 'OPTIONS') continue;
      if (routeOptions.url.startsWith('/api/')) {
        liveRoutes.add(`${upper} ${routeOptions.url}`);
      }
    }
  });

  try {
    registerZodContractValidation(app);
    await registerDataPlaneRoutes(app, db);
    registerKernelRoutes(app, db);
    registerControlPlaneRoutes(app, db);
    // The observability surface carries the contracted trace routes, so it is
    // mounted here too. Leaving it out would let a contracted route be
    // missing from the live table without the gate noticing.
    registerObservabilityRoutes(app);
    // The Signal Tower / Observatory API surface is mounted through the modular
    // marketplace plugin host, so the live route table only matches the Zod
    // registry once the plugin routes are bound.
    const pluginHost = new CraftServerPluginHost(app, db);
    const wasmHost = new CraftWasmBackendHost();
    await hydrateMarketplaceRuntime(db, pluginHost, wasmHost);
    registerMarketplaceRoutes(app, db, pluginHost, wasmHost);
    await app.ready();

    const zodSet = new Set(Object.keys(FASTIFY_API_ZOD_CONTRACTS));
    const missingFromFastify = [...zodSet].filter((r) => !liveRoutes.has(r)).sort();
    const undeclaredInFastify = [...liveRoutes].filter((r) => !zodSet.has(r)).sort();

    assert.deepEqual(
      missingFromFastify,
      [],
      `Zod-contracted routes missing from live Fastify instance: ${missingFromFastify.join(', ')}`
    );
    assert.deepEqual(
      undeclaredInFastify,
      [],
      `Live Fastify routes missing Zod contracts: ${undeclaredInFastify.join(', ')}`
    );
  } finally {
    await app.close();
    db.close();
  }
});

test('Zod Gate 3: Live Fastify GET responses validate 100% against TypeScript Zod response schemas', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    // Obtain Admin session token for authenticated GET probes
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    assert.equal(loginRes.statusCode, 200);
    const session = loginRes.json() as { token: string };
    assertMatchesZodResponse('POST /api/auth/demo-login', session);
    const authHeaders = { authorization: `Bearer ${session.token}` };

    const getProbes: Array<{ routeKey: string; url: string; auth?: boolean }> = [
      { routeKey: 'GET /api/data-plane/health', url: '/api/data-plane/health' },
      { routeKey: 'GET /api/planes/topology', url: '/api/planes/topology' },
      { routeKey: 'GET /api/health', url: '/api/health' },
      { routeKey: 'GET /api/meta', url: '/api/meta' },
      { routeKey: 'GET /api/auth/demo-users', url: '/api/auth/demo-users' },
      { routeKey: 'GET /api/auth/me', url: '/api/auth/me', auth: true },
      { routeKey: 'GET /api/addons', url: '/api/addons?workspaceId=ws-studio-zero' },
      { routeKey: 'GET /api/orm/models', url: '/api/orm/models' },
      { routeKey: 'GET /api/orm/:model', url: '/api/orm/harbor.sku?workspaceId=ws-studio-zero' },
      { routeKey: 'GET /api/workspaces', url: '/api/workspaces' },
      {
        routeKey: 'GET /api/workspaces/:id/settings',
        url: '/api/workspaces/ws-studio-zero/settings',
      },
      { routeKey: 'GET /api/work-items', url: '/api/work-items?workspaceId=ws-studio-zero' },
      { routeKey: 'GET /api/bellum', url: '/api/bellum?workspaceId=ws-studio-zero' },
      { routeKey: 'GET /api/nexus/events', url: '/api/nexus/events?workspaceId=ws-studio-zero&limit=10' },
      { routeKey: 'GET /api/notifications', url: '/api/notifications?workspaceId=ws-studio-zero' },
      { routeKey: 'GET /api/workflows/runs', url: '/api/workflows/runs?workspaceId=ws-studio-zero' },
      { routeKey: 'GET /api/ai/status', url: '/api/ai/status' },
      { routeKey: 'GET /api/ai/sessions', url: '/api/ai/sessions?workspaceId=ws-studio-zero' },
      { routeKey: 'GET /api/ai/proposals', url: '/api/ai/proposals?workspaceId=ws-studio-zero' },
      {
        routeKey: 'GET /api/control-plane/.well-known/openid-configuration',
        url: '/api/control-plane/.well-known/openid-configuration',
      },
      {
        routeKey: 'GET /api/control-plane/.well-known/jwks.json',
        url: '/api/control-plane/.well-known/jwks.json',
      },
      {
        routeKey: 'GET /api/control-plane/webhooks/endpoints',
        // The endpoints are of one workspace, so the list names it.
        url: '/api/control-plane/webhooks/endpoints?workspaceId=ws-studio-zero',
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/webhooks/deliveries',
        // The deliveries are of one workspace, so the list names it.
        url: '/api/control-plane/webhooks/deliveries?workspaceId=ws-studio-zero',
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/v1/dx/summary',
        url: '/api/control-plane/v1/dx/summary',
        // The summary of the state of the workspace is read by a caller
        // that has to say who it is, the way the Go control plane asks.
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/v1/brain/sync/pull',
        url: '/api/control-plane/v1/brain/sync/pull',
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/v1/brain/status',
        url: '/api/control-plane/v1/brain/status',
        auth: true,
      },
      { routeKey: 'GET /api/control-plane/edge/status', url: '/api/control-plane/edge/status' },
      {
        routeKey: 'GET /api/sync/pull',
        // The changes are the state of the workspace, so the route asks
        // the caller who it is.
        url: '/api/sync/pull?workspaceId=ws-studio-zero',
        auth: true,
      },
      {
        routeKey: 'GET /api/compute/status',
        // The status carries the head of the chain of the audit, so the
        // route asks the caller who it is and names the workspace.
        url: '/api/compute/status?workspaceId=ws-studio-zero',
        auth: true,
      },
      { routeKey: 'GET /api/desktop/harness', url: '/api/desktop/harness' },
      {
        routeKey: 'GET /api/audit/chain',
        // The chain is the chain of one workspace, so the list names it.
        url: '/api/audit/chain?workspaceId=ws-studio-zero',
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/agent/status',
        url: '/api/control-plane/agent/status',
        // The status carries the patches that are staged and the
        // sessions, so the route asks the caller who it is.
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/agent/pipelines',
        url: '/api/control-plane/agent/pipelines',
        // The pipelines are the state of the workspace.
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/agent/batches',
        url: '/api/control-plane/agent/batches',
        // The batches carry the diffs that were staged.
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/explorer/tree',
        url: '/api/control-plane/explorer/tree?dir=contracts',
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/explorer/grep',
        url: '/api/control-plane/explorer/grep?q=fastify&dir=apps/api/src',
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/mcp/servers',
        url: '/api/control-plane/mcp/servers',
        // The servers carry the addresses the agent talks to.
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/skills',
        url: '/api/control-plane/skills',
        // The skills carry the instructions the agent follows.
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/cartridges/catalog',
        url: '/api/control-plane/cartridges/catalog',
      },
      {
        routeKey: 'GET /api/control-plane/cartridges/export',
        // The pack carries the skills and the servers the agent talks to,
        // so the route asks the caller who it is.
        url: '/api/control-plane/cartridges/export',
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/policy',
        url: '/api/control-plane/policy',
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/snapshot/export',
        url: '/api/control-plane/snapshot/export',
        auth: true,
      },
      {
        routeKey: 'GET /api/control-plane/brain/dag',
        url: '/api/control-plane/brain/dag',
        // The graph of the brain is the state of the workspace, so the
        // route asks the caller who it is.
        auth: true,
      },
      { routeKey: 'GET /api/control-plane/doctor', url: '/api/control-plane/doctor' },
      {
        routeKey: 'GET /api/control-plane/agent/evals',
        url: '/api/control-plane/agent/evals',
        // The runs and the replays are the state of the workspace.
        auth: true,
      },
    ];

    for (const probe of getProbes) {
      const res = await app.inject({
        method: 'GET',
        url: probe.url,
        headers: probe.auth ? authHeaders : undefined,
      });
      assert.equal(
        res.statusCode,
        200,
        `Expected 200 on ${probe.url}, got ${res.statusCode}: ${res.body.slice(0, 200)}`
      );
      assertMatchesZodResponse(probe.routeKey, res.json());
    }
  } finally {
    await app.close();
    db.close();
  }
});

test('Zod Gate 4: Live Fastify mutations and zero-drift malformed payload rejections enforce Zod schemas', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    const { token } = loginRes.json() as { token: string };
    const authHeaders = { authorization: `Bearer ${token}` };

    // Valid mutations pass Zod preValidation AND return Zod-compliant responses
    const createWi = await app.inject({
      method: 'POST',
      url: '/api/work-items',
      headers: authHeaders,
      payload: {
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'sprint-yard',
        title: 'Zod-validated Fastify work item',
        kind: 'task',
        priority: 'high',
      },
    });
    assert.equal(createWi.statusCode, 201);
    const createdWiJson = createWi.json() as { item: { id: string } };
    assertMatchesZodResponse('POST /api/work-items', createdWiJson);

    // A work item belongs to a workspace, so the change has to name it.
    const patchWi = await app.inject({
      method: 'PATCH',
      url: `/api/work-items/${createdWiJson.item.id}`,
      headers: authHeaders,
      payload: {
        workspaceId: 'ws-studio-zero',
        status: 'in_progress',
        priority: 'urgent',
      },
    });
    assert.equal(patchWi.statusCode, 200);
    assertMatchesZodResponse('PATCH /api/work-items/:id', patchWi.json());

    // A change that names no workspace is refused, so the item of another
    // workspace cannot be changed.
    const patchWithoutWorkspace = await app.inject({
      method: 'PATCH',
      url: `/api/work-items/${createdWiJson.item.id}`,
      headers: authHeaders,
      payload: { status: 'done' },
    });
    assert.equal(
      patchWithoutWorkspace.statusCode,
      400,
      'a change that names no workspace is refused'
    );

    const deleteWi = await app.inject({
      method: 'DELETE',
      url: `/api/work-items/${createdWiJson.item.id}?workspaceId=ws-studio-zero`,
      headers: authHeaders,
    });
    assert.equal(deleteWi.statusCode, 200);
    assertMatchesZodResponse('DELETE /api/work-items/:id', deleteWi.json());

    const reconcile = await app.inject({
      method: 'POST',
      url: '/api/compute/reconcile',
      headers: authHeaders,
      payload: {
        entries: [
          { refCode: 'GL-ZOD-1', debitCents: 1000, creditCents: 0, currency: 'USD' },
          { refCode: 'GL-ZOD-2', debitCents: 0, creditCents: 1000, currency: 'USD' },
        ],
      },
    });
    assert.equal(reconcile.statusCode, 200);
    assertMatchesZodResponse('POST /api/compute/reconcile', reconcile.json());

    const mcpRpc = await app.inject({
      method: 'POST',
      url: '/api/control-plane/mcp/rpc',
      headers: authHeaders,
      payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    });
    assert.equal(mcpRpc.statusCode, 200);
    assertMatchesZodResponse('POST /api/control-plane/mcp/rpc', mcpRpc.json());

    const edgeProbe = await app.inject({
      method: 'POST',
      url: '/api/control-plane/edge/probe',
      headers: authHeaders,
      payload: { forceDryRun: true },
    });
    assert.equal(edgeProbe.statusCode, 200);
    assertMatchesZodResponse('POST /api/control-plane/edge/probe', edgeProbe.json());

    // Malformed / drifted payloads MUST be rejected by Fastify preValidation with 400 ZOD_CONTRACT_VALIDATION_ERROR
    const invalidCases: Array<{
      method: 'POST' | 'PATCH' | 'PUT';
      url: string;
      payload: Record<string, unknown>;
    }> = [
      {
        method: 'POST',
        url: '/api/auth/register',
        payload: { email: 'not-an-email', name: 'Bad', password: '123' },
      },
      {
        method: 'POST',
        url: '/api/work-items',
        payload: { destinationSlug: 'sprint-yard', title: 'Bad Priority', priority: 'super-invalid' },
      },
      {
        method: 'PATCH',
        url: '/api/workspaces/ws-studio-zero/settings',
        payload: { focusMode: 'not-a-boolean' },
      },
      {
        method: 'POST',
        url: '/api/workflows/runs',
        payload: { workflowCode: 'A', mode: 'invalid-mode' },
      },
      {
        method: 'POST',
        url: '/api/ai/stream',
        payload: { prompt: '   ' },
      },
      {
        method: 'POST',
        url: '/api/compute/reconcile',
        payload: { entries: 'not-an-array' },
      },
      {
        method: 'POST',
        url: '/api/control-plane/v1/brain/sync/push',
        payload: { tasks: 'not-an-array' },
      },
      {
        method: 'POST',
        url: '/api/control-plane/agent/sessions',
        payload: { prompt: 'Run test', provider: 'unknown-provider' },
      },
      {
        method: 'POST',
        url: '/api/control-plane/agent/batches/stage',
        payload: { title: 'Empty edits', edits: [] },
      },
      {
        method: 'POST',
        url: '/api/control-plane/mcp/rpc',
        payload: { jsonrpc: '1.0', method: 'tools/drop-db' },
      },
      {
        method: 'PUT',
        url: '/api/control-plane/policy',
        payload: { maxDiffLinesPerPatch: -42 },
      },
      {
        method: 'POST',
        url: '/api/control-plane/agent/evals/replay',
        payload: { sessionId: '' },
      },
    ];

    for (const bad of invalidCases) {
      const res = await app.inject({
        method: bad.method,
        url: bad.url,
        headers: authHeaders,
        payload: bad.payload,
      });
      assert.equal(
        res.statusCode,
        400,
        `Expected 400 Zod rejection for ${bad.method} ${bad.url}, got ${res.statusCode}: ${res.body}`
      );
      const body = res.json() as { code?: string; issues?: unknown[] };
      assert.equal(
        body.code,
        'ZOD_CONTRACT_VALIDATION_ERROR',
        `Expected ZOD_CONTRACT_VALIDATION_ERROR on ${bad.method} ${bad.url}, got ${JSON.stringify(body)}`
      );
      assert.ok(Array.isArray(body.issues) && body.issues.length >= 1);
    }
  } finally {
    await app.close();
    db.close();
  }
});
