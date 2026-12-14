import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_ROOT = path.join(ROOT, 'apps', 'control-plane');

/**
 * The two planes have to agree.
 *
 * Every defect the Go plane had was one where it answered differently
 * from the edge worker or the data plane: a clock compared as text, a
 * subscriber sent events it did not ask for, an oracle that told anyone
 * whether a token was good, and a code handed to whichever address the
 * caller named.
 */
test('A clock is compared by its parts, not as text', () => {
  const hlc = fs.readFileSync(path.join(GO_ROOT, 'internal', 'brain', 'hlc.go'), 'utf8');

  assert.match(hlc, /func CompareHlc\(/, 'the Go plane compares clocks by their parts');
  assert.match(hlc, /func ParseHlc\(/, 'the Go plane parses a clock');

  // The store uses the comparison, not the text.
  const sync = fs.readFileSync(
    path.join(GO_ROOT, 'internal', 'brain', 'hlc_sync.go'),
    'utf8'
  );
  assert.match(sync, /CompareHlc\(/, 'the store compares clocks by their parts');
  assert.equal(
    /existing\.HLC\s*>\s*t\.HLC/.test(sync),
    false,
    'the store must not compare clocks as text'
  );
});

test('A subscriber is only sent the events it asked for', () => {
  const webhook = fs.readFileSync(
    path.join(GO_ROOT, 'internal', 'webhook', 'webhook.go'),
    'utf8'
  );

  assert.match(
    webhook,
    /epWantsEvent\(/,
    'the dispatcher filters the events by what the endpoint asked for'
  );
  assert.match(webhook, /wanted == "\*"/, 'an endpoint that asked for everything is sent everything');
});

test('The introspection asks who the caller is', () => {
  const router = fs.readFileSync(
    path.join(GO_ROOT, 'internal', 'httpapi', 'router.go'),
    'utf8'
  );

  const start = router.indexOf('POST /api/control-plane/oauth/introspect');
  assert.ok(start > 0, 'the Go plane has an introspection route');

  const block = router.slice(start, start + 1200);
  assert.match(
    block,
    /s\.authenticate\(r\)/,
    'the introspection asks who the caller is before it answers'
  );
  assert.match(
    block,
    /isPrivilegedRole/,
    'the introspection asks for a role that may look at the sessions'
  );
});

test('The revocation says when nothing was revoked', () => {
  const router = fs.readFileSync(
    path.join(GO_ROOT, 'internal', 'httpapi', 'router.go'),
    'utf8'
  );

  const start = router.indexOf('POST /api/control-plane/oauth/revoke');
  assert.ok(start > 0, 'the Go plane has a revocation route');

  const block = router.slice(start, start + 900);
  assert.match(
    block,
    /claims\.Jti == ""/,
    'the revocation says when the token names no session'
  );
});

test('The redirect of a client is the one the contract gives it', () => {
  const contracts = fs.readFileSync(
    path.join(GO_ROOT, 'internal', 'contracts', 'contracts.go'),
    'utf8'
  );
  const oidc = fs.readFileSync(path.join(GO_ROOT, 'internal', 'oidc', 'oidc.go'), 'utf8');

  assert.match(
    contracts,
    /RedirectUris \[\]string/,
    'the contract carries the redirect of each client'
  );
  assert.match(
    contracts,
    /func RedirectUriAllowed\(/,
    'the contract says whether a client may be sent back to an address'
  );
  assert.match(
    oidc,
    /contracts\.RedirectUriAllowed\(/,
    'the code is only issued for a registered redirect'
  );

  // The contract itself names them.
  const contractJson = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contracts', 'control-plane.json'), 'utf8')
  ) as { oidc: { clients: Array<{ clientId: string; redirectUris?: string[] }> } };

  for (const client of contractJson.oidc.clients) {
    assert.ok(
      Array.isArray(client.redirectUris) && client.redirectUris.length > 0,
      `${client.clientId} names the address it may be sent back to`
    );
  }
});
