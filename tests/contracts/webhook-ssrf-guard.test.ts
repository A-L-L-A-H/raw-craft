import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_WEBHOOK = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'webhook',
  'webhook.go'
);
const EDGE_CORE = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'controlPlaneCore.ts');

/**
 * A webhook may not reach the inside of the workspace.
 *
 * The address of an endpoint was checked as it was written, so a name
 * that answers with the loopback — or with the address of the metadata
 * service — was accepted, and the delivery reached it. And a redirect
 * into the local machine was followed there.
 */
test('The address of a webhook is checked when the connection is made', () => {
  const source = fs.readFileSync(GO_WEBHOOK, 'utf8');

  // The connection is checked, not only the name at the registration.
  assert.match(
    source,
    /func guardedDialContext\(/,
    'the connection is checked as it is made'
  );
  assert.match(
    source,
    /DialContext: guardedDialContext/,
    'the client dials through the guard'
  );
});

test('Every redirect is checked', () => {
  const go = fs.readFileSync(GO_WEBHOOK, 'utf8');
  const edge = fs.readFileSync(EDGE_CORE, 'utf8');

  assert.match(go, /CheckRedirect:/, 'the Go plane checks every redirect');
  assert.match(
    go,
    /ValidateSafeWebhookURL\(req\.URL\.String\(\)\)/,
    'the address of the redirect is checked'
  );

  // The edge worker cannot resolve a name, so it refuses to follow a
  // redirect on its own and checks where the redirect leads.
  assert.match(edge, /redirect: 'manual'/, 'the redirect is not followed on its own');
  assert.match(
    edge,
    /validateSafeWebhookUrl\(target\.toString\(\)\)/,
    'the address the redirect leads to is checked'
  );
});

test('An address that is written as a number is an address', () => {
  const source = fs.readFileSync(GO_WEBHOOK, 'utf8');

  assert.match(
    source,
    /func numericAddress\(/,
    'the address that is written as a number is read'
  );
  assert.match(
    source,
    /func shortAddress\(/,
    'the short form of the address is read too'
  );
  assert.match(
    source,
    /numericAddress\(host\) != nil/,
    'the address is refused before it is treated as a name'
  );
});

test('The name of an endpoint is resolved and every address is checked', () => {
  const source = fs.readFileSync(GO_WEBHOOK, 'utf8');

  assert.match(
    source,
    /LookupNetIP\(context\.Background\(\), "ip", host\)/,
    'the name is resolved'
  );
  assert.match(
    source,
    /func isBlockedAddress\(/,
    'every address is checked'
  );
});
