import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { createCraftKernel } from '../../packages/addons/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const API_SRC = path.join(ROOT, 'apps', 'api', 'src');

/**
 * The routes that read the state of the workspace.
 *
 * Every one of them names a caller — so a caller that names no one is
 * nobody, and the answer is a refusal.
 *
 * These are the routes that read the state of the workspace. The routes
 * that read what the workspace *is* — the health of it, the catalogue of
 * the add-ons, the documentation — are public by design, and they carry
 * no record of the workspace.
 */
const STATE_READ_ROUTES = [
  '/api/workspaces',
  '/api/workspaces/ws-studio-zero/settings',
  '/api/work-items?workspaceId=ws-studio-zero',
  '/api/notifications?workspaceId=ws-studio-zero',
  '/api/bellum?workspaceId=ws-studio-zero',
  '/api/nexus/events?workspaceId=ws-studio-zero',
  '/api/addons?workspaceId=ws-studio-zero',
  '/api/workflows/runs?workspaceId=ws-studio-zero',
  '/api/sync/pull?workspaceId=ws-studio-zero',
  '/api/observability/traces',
  '/api/inventory/graph',
  '/api/ai/sessions?workspaceId=ws-studio-zero',
  '/api/ai/proposals?workspaceId=ws-studio-zero',
  '/api/plugins/observatory/summary?workspaceId=ws-studio-zero',
  '/api/control-plane/skills',
  '/api/control-plane/mcp/servers',
  '/api/control-plane/cartridges/export',
  '/api/control-plane/v1/dx/summary',
  '/api/control-plane/v1/brain/sync/pull',
  '/api/audit/chain?workspaceId=ws-studio-zero',
  '/api/compute/status?workspaceId=ws-studio-zero',
  '/api/control-plane/webhooks/endpoints?workspaceId=ws-studio-zero',
  '/api/control-plane/webhooks/deliveries?workspaceId=ws-studio-zero',
] as const;

/**
 * The state of the workspace is read by a caller that says who it is.
 *
 * The routes that read it asked nobody — so anybody who could reach the
 * server read it: the title of every work item, the words of every
 * conversation, the values of every change, and the attributes of every
 * span the server had recorded.
 */
test('The state of the workspace is read by a caller that says who it is', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
    installPlugins: ['addon.signal_tower', 'addon.observatory'],
    kernel: createCraftKernel(),
  });

  try {
    await app.ready();

    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(claim.statusCode, 201, 'the administrator is claimed');

    for (const url of STATE_READ_ROUTES) {
      const res = await app.inject({ method: 'GET', url });
      assert.notEqual(
        res.statusCode,
        200,
        `${url} is read by a caller that says nothing: ${res.body.slice(0, 160)}`
      );
    }

    // And a caller that says who it is reads them.
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'owner@craft.dev', password: 'supersecret1' },
    });
    assert.equal(login.statusCode, 200, 'the operator signs in');
    const { token } = login.json() as { token: string };
    const headers = { authorization: `Bearer ${token}` };

    for (const url of STATE_READ_ROUTES) {
      const res = await app.inject({ method: 'GET', url, headers });
      assert.equal(
        res.statusCode,
        200,
        `the caller that says who it is reads ${url}: ${res.body.slice(0, 160)}`
      );
    }
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The streams of the workspace name a caller too.
 *
 * A stream never ends — so it cannot be asked over HTTP — but it carries
 * the changes of the workspace, so it asks who the caller is before it
 * says anything.
 */
test('The streams of the workspace name a caller too', () => {
  const streams = [
    path.join(ROOT, 'apps', 'api', 'src', 'routes', 'dataPlane.ts'),
    path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'routes', 'syncComputeRoutes.ts'),
  ];

  for (const file of streams) {
    const source = fs.readFileSync(file, 'utf8');
    const routes = source.match(/fastify\.get\(\s*'\/[^']*stream[^']*'/g) ?? [];
    assert.ok(routes.length > 0, `${path.basename(file)} holds a stream`);
    for (const route of routes) {
      const at = source.indexOf(route);
      const window = source.slice(at, at + 900);
      assert.match(
        window,
        /resolveCaller\(|resolveStreamCaller\(|enforceReadAuth\(|enforceStreamReadAuth\(/,
        `${route} does not ask who the caller is`
      );
    }
  }
});

/**
 * Every route that reads the state of the workspace names a caller.
 *
 * So a route that is added later holds to it — and a route that stops
 * asking is reported by the gate.
 */
test('Every route that reads the state of the workspace names a caller', () => {
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.ts$/.test(entry.name) && !entry.name.endsWith('.test.ts')) files.push(full);
    }
  };
  walk(API_SRC);

  // The routes that are public by design — they carry no record of the
  // workspace, so there is nothing of it to keep.
  const publicByDesign = [
    '/api/health',
    // The deep health carries no record of the workspace — it says which
    // planes answer and which do not, and the topology already says
    // where each plane is.
    '/api/health/deep',
    // The metrics carry no record of the workspace — they are counts
    // and durations, and a monitor that has to sign in to be watched
    // is a monitor that stops watching.
    '/api/metrics',
    '/api/meta',
    '/api/data-plane/health',
    '/api/planes/topology',
    '/api/openapi.json',
    '/api/docs',
    '/api/auth/status',
    '/api/auth/demo-users',
    '/api/orm/models',
    '/api/ai/status',
    '/api/marketplace/catalog',
    '/api/control-plane/cartridges/catalog',
    '/api/control-plane/doctor',
    '/api/control-plane/edge/status',
    '/api/desktop/harness',
    '/api/control-plane/.well-known/openid-configuration',
    '/api/control-plane/.well-known/jwks.json',
  ];

  const offenders: string[] = [];
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const lines = source.split('\n');
    const re = /fastify\.get\(\s*'([^']+)'/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(source)) !== null) {
      const route = match[1];
      if (publicByDesign.includes(route)) continue;
      const startLine = source.slice(0, match.index).split('\n').length;
      const indent = (lines[startLine - 1].match(/^\s*/) ?? [''])[0].length;
      let end = lines.length;
      for (let cursor = startLine; cursor < lines.length; cursor += 1) {
        const text = lines[cursor];
        if (cursor === startLine - 1) continue;
        if (/^\s*fastify\.(get|post|put|patch|delete)\(\s*'/.test(text)) {
          end = cursor;
          break;
        }
        const textIndent = (text.match(/^\s*/) ?? [''])[0].length;
        if (textIndent <= indent && /^\s*\}/.test(text)) {
          end = cursor + 1;
          break;
        }
      }
      const body = lines.slice(startLine - 1, end).join('\n');

      // The route names a caller — either through the gate of the plane
      // or through the token of the caller itself.
      const names =
        /resolveCaller\(/.test(body) ||
        /resolveStreamCaller\(/.test(body) ||
        /enforceReadAuth\(/.test(body) ||
        /enforceStreamReadAuth\(/.test(body) ||
        /enforceMutationAuth\(/.test(body) ||
        /enforceWorldRbac\(/.test(body) ||
        /getBearer\(/.test(body) ||
        /getBearerOrQueryToken\(/.test(body) ||
        /extractBearerToken\(/.test(body) ||
        /db\.auth\?|db\.auth\./.test(body) ||
        /resolveSession\(/.test(body);
      if (!names) {
        offenders.push(`${path.relative(ROOT, file)}:${startLine} GET ${route}`);
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `every route that reads the state of the workspace names a caller: ${offenders.join(', ')}`
  );
});
