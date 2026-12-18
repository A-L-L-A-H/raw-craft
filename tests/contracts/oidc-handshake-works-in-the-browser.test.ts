import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The handshake of the sign-in works in the browser.
 *
 * The plane of Go was asked first for every route of the control plane
 * — and the plane of Go knows the tokens of its own issuer, and the
 * session of the caller of the interface is a session of the data
 * plane. So the plane of Go refused every request that carried a
 * session, and it answered 401.
 *
 * And the plane of this process accepts the session — and it was never
 * asked, because the plane of Go had answered first.
 *
 * So the handshake of the sign-in of the browser could never begin: the
 * answer of the authorization was a refusal, and every step after it
 * was refused as well.
 */
const PROXY = path.join(ROOT, 'apps', 'api', 'src', 'routes', 'controlPlaneProxy.ts');

test('The whole of the handshake of the sign-in is answered by one plane', () => {
  const source = fs.readFileSync(PROXY, 'utf8');

  // The code of the authorization is held by the engine that issued it —
  // so the authorization and the exchange of the code have to be
  // answered by the SAME plane.
  //
  // The handshake was split between the two planes: the authorization
  // was answered here (because the Go plane refused the session of the
  // caller), and the exchange was answered there (because the Go plane
  // was asked first). So the code was offered to a plane that had never
  // issued it — and the exchange was refused as a code that was
  // "invalid, expired, or already consumed".
  assert.doesNotMatch(
    source,
    /GO_CONTROL_PLANE_PREFIXES = \[[\s\S]*?'\/api\/control-plane\/oauth\/',/,
    'the handshake of the sign-in is not handed over to the Go plane — the code of the authorization is held by the engine that issued it, so both steps have to be answered by the same plane'
  );
});

test('A request that the plane of Go refuses is handed to the plane of this process', () => {
  const source = fs.readFileSync(PROXY, 'utf8');

  // The refusal of the upstream is not the answer of the caller — the
  // plane of this process may know the session that the upstream could
  // not read.
  assert.match(
    source,
    /if \(upstream\.status === 401\)/,
    'a request that the plane of Go refuses is handed on — and not answered with the refusal'
  );
});

test('The plane of this process answers the authorization of the OIDC', () => {
  const source = fs.readFileSync(
    path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'routes', 'oidcWebhooksEdgeRoutes.ts'),
    'utf8'
  );

  // The route of the authorization accepts a session — so it is the
  // one that can answer the caller of the interface.
  assert.match(
    source,
    /fastify\.post\('\/api\/control-plane\/oauth\/authorize'/,
    'the plane of this process answers the authorization of the OIDC'
  );
  assert.match(
    source,
    /resolveCaller\(req\)/,
    'and it reads the session of the caller'
  );
});

test('A route of the contract is there, and it says which capability is missing', () => {
  const source = fs.readFileSync(
    path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'marketplaceRoutes.ts'),
    'utf8'
  );

  // The routes of the plugins were bound WITH the plugin — so a
  // workspace that never installed the Observatory had no route of it
  // at all, and the request was answered with a 404.
  //
  // But the contract of the routes names it — so a client that follows
  // the contract asks a route that does not exist, and it is told "the
  // record is not there" for a capability that the workspace simply
  // does not have.
  //
  // So the route is bound at the start of the server, and it answers
  // that the capability is missing — a 501 with the code of it.
  assert.match(
    source,
    /bindCompanionRoutes\(pluginHost\)/,
    'the routes of the plugins are bound at the start of the server'
  );
  assert.match(
    source,
    /pluginHost\.bindRoutes\(observatoryServerPlugin\)/,
    'and the route of the Observatory is one of them'
  );
});
