import assert from 'node:assert/strict';
import test from 'node:test';
import { FASTIFY_API_ZOD_CONTRACTS } from '@craft/contracts';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';

/**
 * Every contracted GET route has to answer with a body that satisfies its
 * contract.
 *
 * The hand written probe list covered forty four of the fifty nine GET
 * routes, so a drift in the rest went unnoticed. This test derives the route
 * list from the contract registry itself, so a newly contracted route is
 * covered without anyone remembering to add a probe.
 */

/**
 * The parameters a route needs before it can be called.
 *
 * A route that still answers four hundred with a missing parameter is not
 * exercised; only the routes that can be reached are checked.
 */
const ROUTE_PARAMETERS: Record<string, Record<string, string>> = {
  '/api/workspaces/:id': { id: 'ws-studio-zero' },
  '/api/workspaces/:id/settings': { id: 'ws-studio-zero' },
  '/api/orm/:model': { model: 'craft.notification' },
  '/api/control-plane/agent/pipelines/:id': { id: 'pipeline-probe' },
  '/api/control-plane/agent/sessions/:id': { id: 'session-probe' },
  '/api/control-plane/agent/patches/:id': { id: 'patch-probe' },
  '/api/control-plane/agent/batches/:id': { id: 'batch-probe' },
  '/api/control-plane/cartridges/:packId': { packId: 'pack-rust-zero-unsafe' },
  '/api/control-plane/mcp/servers/:id': { id: 'mcp-probe' },
  '/api/control-plane/agent/evals/:id': { id: 'eval-probe' },
  '/api/plugins/:pluginId': { pluginId: 'addon.signal_tower' },
  '/api/plugins/:pluginId/wasm/bundle': { pluginId: 'addon.signal_tower' },
  '/api/notifications/:id': { id: 'notification-probe' },
  '/api/work-items/:id': { id: 'work-item-probe' },
  '/api/marketplace/:pluginId': { pluginId: 'addon.signal_tower' },
  '/api/nexus/events/:id': { id: 'event-probe' },
  '/api/workflows/runs/:id': { id: 'run-probe' },
  '/api/control-plane/agent/swarm/:id': { id: 'swarm-probe' },
};

/**
 * The query parameters a route needs.
 *
 * A route that reads its input from the query string needs it spelled out, or
 * the probe would only see the parameter error.
 */
const ROUTE_QUERY: Record<string, Record<string, string>> = {
  '/api/control-plane/explorer/file': { path: 'package.json' },
  '/api/control-plane/explorer/grep': { q: 'craft' },
};

/**
 * Routes whose contract is a stream or a non JSON response.
 *
 * A stream never ends, so calling it would block the probe.
 */
const NON_JSON_CONTRACTS = new Set<string>([
  'GET /api/events/stream',
  'GET /api/sync/stream',
  'GET /api/control-plane/agent/stream',
  'GET /api/docs',
  'GET /api/openapi.json',
]);

/**
 * Routes that need a credential or a resource the probe cannot produce.
 *
 * The user information endpoint needs an OAuth access token rather than a
 * workspace session, and a swarm has to exist before it can be read.
 */
const RESOURCE_GATED_CONTRACTS = new Set<string>([
  'GET /api/control-plane/oauth/userinfo',
  'GET /api/control-plane/agent/swarm/:id',
]);

function contractPathFor(routeKey: string): string | null {
  // The path may contain a parameter segment, so the pattern runs up to the
  // first space rather than up to the first colon.
  const match = /^[A-Z]+ (\S+)/.exec(routeKey);
  return match ? match[1] : null;
}

test('Every contracted GET route answers with a body that satisfies its contract', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    // A session, so the authenticated routes are reached rather than refused.
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    assert.equal(loginRes.statusCode, 200, 'the demo sign-in must work for the probes');
    const authHeaders = { authorization: `Bearer ${loginRes.json().token as string}` };

    const getContracts = Object.keys(FASTIFY_API_ZOD_CONTRACTS).filter((key) =>
      key.startsWith('GET ')
    );
    assert.ok(
      getContracts.length >= 50,
      `expected at least fifty contracted GET routes, found ${getContracts.length}`
    );

    const reached: string[] = [];
    const unreachable: string[] = [];
    const drifted: string[] = [];

    for (const routeKey of getContracts) {
      if (NON_JSON_CONTRACTS.has(routeKey)) continue;

      const routePath = contractPathFor(routeKey);
      if (!routePath) continue;

      const parameters = ROUTE_PARAMETERS[routePath] ?? {};
      const query = ROUTE_QUERY[routePath] ?? {};
      let url = routePath;
      for (const [name, value] of Object.entries(parameters)) {
        url = url.replace(`:${name}`, encodeURIComponent(value));
      }

      // A parameter that the route reads from the query string is spelled out
      // as a query parameter rather than substituted into the path.
      const queryEntries: Array<[string, string]> = Object.entries(query);
      if (!url.includes(':')) {
        queryEntries.push(['workspaceId', 'ws-studio-zero']);
      }
      if (queryEntries.length > 0) {
        const search = queryEntries
          .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
          .join('&');
        url = `${url}${url.includes('?') ? '&' : '?'}${search}`;
      }

      const res = await app.inject({
        method: 'GET',
        url,
        headers: authHeaders,
        // A route that never answers must not hold the whole suite hostage.
        signal: AbortSignal.timeout(5000),
      });

      if (
        res.statusCode === 404 ||
        res.statusCode === 400 ||
        res.statusCode === 401 ||
        res.statusCode === 403
      ) {
        // The route exists but needs a resource or a credential the probe does
        // not hold; it is not exercised, and that is reported rather than
        // silently skipped.
        unreachable.push(`${routeKey} -> ${res.statusCode}`);
        continue;
      }

      reached.push(routeKey);

      if (res.statusCode < 200 || res.statusCode >= 300) {
        drifted.push(`${routeKey} answered ${res.statusCode}`);
        continue;
      }

      const body = res.body.trim();
      if (!body.startsWith('{') && !body.startsWith('[')) {
        continue;
      }

      const contract = FASTIFY_API_ZOD_CONTRACTS[routeKey];
      const parsed = contract.response.safeParse(JSON.parse(body));
      if (!parsed.success) {
        const issues = parsed.error.issues
          .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
          .join('; ');
        drifted.push(`${routeKey} -> ${issues}`);
      }
    }

    assert.deepEqual(
      drifted,
      [],
      `every reached GET route must satisfy its response contract (reached ${reached.length} of ${getContracts.length})`
    );

    // The reachability floor keeps the suite honest: if most routes stop
    // being reachable the check above would pass without proving anything.
    const gated = getContracts.filter((key) => RESOURCE_GATED_CONTRACTS.has(key)).length;
    const nonJson = getContracts.filter((key) => NON_JSON_CONTRACTS.has(key)).length;
    const expectedFloor = getContracts.length - gated - nonJson;
    assert.ok(
      reached.length >= expectedFloor,
      `expected nearly every contracted GET route to be reachable, reached ${reached.length} of ${getContracts.length} (floor ${expectedFloor}); unreachable: ${unreachable.join(', ')}`
    );
  } finally {
    await app.close();
    db.close();
  }
});
