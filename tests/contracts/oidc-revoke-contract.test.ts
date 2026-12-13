import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { FASTIFY_API_ZOD_CONTRACTS } from '@craft/contracts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_ROUTER = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'httpapi',
  'router.go'
);
const BRIDGE_ROUTES = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'oidcWebhooksEdgeRoutes.ts'
);
const SDK_CLIENT = path.join(ROOT, 'packages', 'sdk', 'src', 'client.ts');

/**
 * The revocation of a session has to be reachable.
 *
 * The control plane had the route and the data plane did not, and the client
 * had no way to ask for it, so a session could not be ended from the
 * application. The route is contracted now, the data plane answers it, and
 * the client calls it.
 */
test('The revocation of a session is a contracted route', () => {
  const contract = FASTIFY_API_ZOD_CONTRACTS['POST /api/control-plane/oauth/revoke'];

  assert.ok(contract, 'the route is in the contract registry');
  assert.equal(contract.method, 'POST');
  assert.equal(contract.path, '/api/control-plane/oauth/revoke');
  assert.ok(contract.response, 'the route declares the shape it answers with');
});

test('The data plane answers the revocation', () => {
  const source = fs.readFileSync(BRIDGE_ROUTES, 'utf8');

  assert.match(
    source,
    /fastify\.post\('\/api\/control-plane\/oauth\/revoke'/,
    'the data plane answers the revocation'
  );
  assert.match(
    source,
    /revokeToken\(/,
    'the token is put on the list of the revoked ones'
  );
});

test('The client can end a session', () => {
  const source = fs.readFileSync(SDK_CLIENT, 'utf8');

  assert.match(source, /oidcRevokeToken:/, 'the client has a method for it');
  assert.match(source, /'\/oauth\/revoke'/, 'the method reaches the route');
});

test('The control plane still answers the revocation', () => {
  const source = fs.readFileSync(GO_ROUTER, 'utf8');

  assert.match(
    source,
    /POST \/api\/control-plane\/oauth\/revoke/,
    'the control plane answers the revocation'
  );
});
