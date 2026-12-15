import assert from 'node:assert/strict';
import test from 'node:test';
import { DESIGN_TOKENS_CONTRACT } from '../../packages/contracts/src/index.ts';
import {
  CraftApiError,
  craftQueryKeys,
  createCraftSdk,
} from '../../packages/sdk/src/index.ts';
import { CRAFT_COLORS, CRAFT_IDENTITY } from '../../packages/theme/src/index.ts';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { runArchitectureBoundaryCheck } from '../../tooling/boundary-check.ts';
import { runCraftDoctor } from '../../tooling/craft-doctor.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';

function createInjectFetch(
  app: Awaited<ReturnType<typeof createCraftFastifyApp>>['app']
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const urlObj = new URL(rawUrl, 'http://localhost');
    const pathWithQuery = `${urlObj.pathname}${urlObj.search}`;

    const headers: Record<string, string> = {};
    if (init?.headers) {
      if (init.headers instanceof Headers) {
        init.headers.forEach((v, k) => {
          headers[k] = v;
        });
      } else if (Array.isArray(init.headers)) {
        for (const [k, v] of init.headers) headers[k] = v;
      } else {
        Object.assign(headers, init.headers);
      }
    }

    const res = await app.inject({
      method: (init?.method ?? 'GET') as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
      url: pathWithQuery,
      headers,
      payload: typeof init?.body === 'string' ? init.body : undefined,
    });

    const contentType = res.headers['content-type'];
    return new Response(res.body, {
      status: res.statusCode,
      headers: contentType ? { 'content-type': String(contentType) } : undefined,
    });
  }) as typeof fetch;
}

test('Single-gate @craft/sdk executes full Fastify 5 round-trips and returns structured CraftApiError on Zod 400', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    const sdk = createCraftSdk({
      baseUrl: '',
      fetchImpl: createInjectFetch(app),
    });

    // 1. System health & meta
    const health = await sdk.system.getHealth();
    assert.equal(health.status, 'ok');
    const meta = await sdk.system.getMeta();
    assert.equal(meta.product, 'CRAFT');

    // 2. Auth demo login + in-memory token propagation to /api/auth/me
    assert.equal(sdk.auth.getToken(), null);
    const login = await sdk.auth.demoLogin('usr-mina');
    assert.ok(login.token.length > 10);
    sdk.auth.setToken(login.token);
    assert.equal(sdk.auth.getToken(), login.token);

    const me = await sdk.auth.me();
    assert.equal(me.user.id, 'usr-mina');
    assert.ok(Array.isArray(me.sessions));

    // 3. ORM Search -> Create -> Unlink round-trip
    const skuSearch = await sdk.orm.search('harbor.sku', { workspaceId: 'ws-studio-zero' });
    assert.ok(Array.isArray(skuSearch.records));

    const createdSku = await sdk.orm.create('harbor.sku', 'ws-studio-zero', {
      sku: 'SDK-SKU-901',
      name: 'SDK Verified Actuator',
      status: 'Live',
      onHand: 12,
      unitPrice: 450,
    });
    assert.ok(createdSku.record.id);

    const unlinked = await sdk.orm.unlink('harbor.sku', createdSku.record.id, 'ws-studio-zero');
    assert.equal(unlinked.ok, true);

    // 4. Work Items + Forge Loom + Monorepo Doctor via SDK
    const createdWi = await sdk.workItems.create({
      workspaceId: 'ws-studio-zero',
      destinationSlug: 'sprint-yard',
      title: 'SDK single-gate smoke item',
      kind: 'task',
      priority: 'high',
    });
    assert.ok(createdWi.item.id);
    const deletedWi = await sdk.workItems.delete(createdWi.item.id, 'ws-studio-zero');
    assert.equal(deletedWi.ok, true);

    const agentStatus = await sdk.forgeLoom.getStatus();
    assert.ok(Array.isArray(agentStatus.subAgents));
    assert.ok(agentStatus.subAgents.length >= 4);

    const doctor = await sdk.controlPlane.runDoctor();
    assert.equal(doctor.failedCount, 0);

    // 5. Structured CraftApiError on malformed Zod payload (400 + issues)
    let caughtError: unknown = null;
    try {
      await sdk.workItems.create({
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'sprint-yard',
        title: 'Invalid priority probe',
        kind: 'task',
        priority: 'not-a-valid-priority' as 'high',
      });
    } catch (err) {
      caughtError = err;
    }

    assert.ok(caughtError instanceof CraftApiError, 'Expected CraftApiError instance');
    assert.equal(caughtError.status, 400);
    assert.equal(caughtError.code, 'ZOD_CONTRACT_VALIDATION_ERROR');
    assert.ok(caughtError.issues.length >= 1);
    assert.equal(caughtError.route, '/api/work-items');

    // 6. Query key factory stability
    assert.deepEqual(craftQueryKeys.orm.search('harbor.sku', 'ws-studio-zero', ''), [
      'craft',
      'orm',
      'harbor.sku',
      'ws-studio-zero',
      '',
      '',
    ]);
    assert.deepEqual(craftQueryKeys.controlPlane.doctor(), ['craft', 'control-plane', 'doctor']);
  } finally {
    await app.close();
    db.close();
  }
});

test('Design token SSOT, zero raw client fetch/EventSource, and zero hardcoded #HEX gates pass strictly', () => {
  assert.equal(CRAFT_COLORS.signalOrange, DESIGN_TOKENS_CONTRACT.colors.signalOrange);
  assert.equal(CRAFT_COLORS.acidYellow, DESIGN_TOKENS_CONTRACT.colors.acidYellow);
  assert.equal(CRAFT_COLORS.statusPass, DESIGN_TOKENS_CONTRACT.colors.statusPass);
  assert.equal(CRAFT_COLORS.statusFail, DESIGN_TOKENS_CONTRACT.colors.statusFail);
  assert.equal(CRAFT_IDENTITY.tagline, DESIGN_TOKENS_CONTRACT.identity.tagline);

  const boundary = runArchitectureBoundaryCheck(process.cwd());
  assert.deepEqual(boundary.errors, []);
  assert.equal(boundary.ok, true);

  const doctor = runCraftDoctor({ rootDir: process.cwd() });
  assert.equal(doctor.failedCount, 0, JSON.stringify(doctor.checks, null, 2));
  const sdkUiCheck = doctor.checks.find((c) => c.id === 'client-sdk-ui-parity');
  assert.equal(sdkUiCheck?.status, 'pass');
});
