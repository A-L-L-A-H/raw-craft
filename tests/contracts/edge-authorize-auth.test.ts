import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WORKER = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'worker.ts');
const BRIDGE = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'oidcWebhooksEdgeRoutes.ts'
);

/**
 * The edge worker may not authorize a client for an anonymous caller.
 *
 * It used to take the identity of the operator from the body of the request:
 * the name, the address and the role. A caller who sent none could ask for
 * an authorization code that carried the role of an administrator, and the
 * code exchanged for a token that carried it too. The data plane, which is
 * the reference for the same surface, always asked for a caller.
 */
test('The edge worker asks for a caller before it authorizes a client', () => {
  const source = fs.readFileSync(WORKER, 'utf8');

  const authorizeStart = source.indexOf("url.pathname === '/oauth/authorize'");
  assert.ok(authorizeStart > 0, 'the edge worker authorizes clients');

  // The gate is inside the handler, before the code is issued.
  const authorizeEnd = source.indexOf("url.pathname === '/oauth/token'");
  const handler = source.slice(authorizeStart, authorizeEnd);

  assert.match(
    handler,
    /resolveCaller\(/,
    'the handler asks who the caller is'
  );
  assert.match(
    handler,
    /unauthorized/,
    'the handler refuses a caller it cannot identify'
  );
});

test('The edge worker takes the role from the token and not from the request', () => {
  const source = fs.readFileSync(WORKER, 'utf8');

  const authorizeStart = source.indexOf("url.pathname === '/oauth/authorize'");
  const authorizeEnd = source.indexOf("url.pathname === '/oauth/token'");
  const handler = source.slice(authorizeStart, authorizeEnd);

  // The body may not name the operator.
  assert.equal(
    /body\.user\b/.test(handler),
    false,
    'the request may not name the operator the code is issued for'
  );
  assert.equal(
    /role:\s*body\./.test(handler),
    false,
    'the role may not be taken from the request'
  );

  // The role comes from the token the caller carries.
  assert.match(
    handler,
    /role:\s*caller\.role/,
    'the role is the one the token carries'
  );
});

test('The two planes agree on who may authorize a client', () => {
  const worker = fs.readFileSync(WORKER, 'utf8');
  const bridge = fs.readFileSync(BRIDGE, 'utf8');

  // The data plane refuses a caller it cannot identify.
  assert.match(
    bridge,
    /Authentication required to authorize OIDC client/,
    'the data plane refuses an anonymous caller'
  );

  // The edge worker refuses one too.
  assert.match(
    worker,
    /Authentication required to authorize OIDC client/,
    'the edge worker refuses an anonymous caller'
  );
});
