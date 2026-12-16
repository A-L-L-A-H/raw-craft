import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_OIDC = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'oidc',
  'oidc.go'
);
const GO_WEBHOOK = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'webhook',
  'webhook.go'
);
const EDGE_WORKER = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'worker.ts');

/**
 * The two control planes have to agree.
 *
 * They are two implementations of the same contract, and they answered
 * the same questions differently — so the answer depended on which plane
 * was asked.
 */
test('The scheme of the workspace is a redirect the workspace may be sent to', () => {
  const source = fs.readFileSync(GO_OIDC, 'utf8');

  assert.match(
    source,
    /case "craft":/,
    'the scheme of the workspace is accepted — four of the five clients register it'
  );
  assert.match(
    source,
    /case "http":\s*\n\s*host := parsed\.Hostname\(\)/,
    'the plain http is only allowed on the local machine'
  );
});

test('The document of the discovery names the introspection of a token', () => {
  const source = fs.readFileSync(GO_OIDC, 'utf8');

  assert.match(
    source,
    /"introspection_endpoint":\s*p\.issuer \+ "\/oauth\/introspect"/,
    'a resource server can find where a token may be asked about'
  );
});

test('The body of a webhook is the same on both planes', () => {
  const source = fs.readFileSync(GO_WEBHOOK, 'utf8');

  // The envelope, the way the edge worker writes it.
  //
  // It is a struct and not a map — because the order of the fields of a
  // map is the order of their names, so the body of the delivery was
  // written in the alphabetical order while the edge worker writes it in
  // the order the fields are named. The two planes delivered the same
  // event with different bytes, and the signature each made over its own
  // bytes was different — so a subscriber that checked the signature of
  // one plane refused the delivery of the other.
  const envelope = source.slice(
    source.indexOf('type dispatchEnvelope struct'),
    source.indexOf('type dispatchEnvelope struct') + 500
  );
  assert.match(envelope, /json:"eventType"/, 'the body names the event');
  assert.match(envelope, /json:"workspaceId"/, 'the body names the workspace');
  assert.match(envelope, /json:"timestamp"/, 'the body carries the time');
  assert.match(envelope, /json:"data"/, 'the body carries the payload');
  assert.match(
    source,
    /json\.Marshal\(dispatchEnvelope\{/,
    'and it is the struct that is written'
  );
});

test('A signature that is not good is refused the same way', () => {
  const source = fs.readFileSync(EDGE_WORKER, 'utf8');

  const start = source.indexOf("/webhooks/inbound/");
  assert.ok(start !== -1, 'the inbound webhook is there');
  const block = source.slice(start, start + 2200);

  assert.match(
    block,
    /error: 'invalid_signature'/,
    'the refusal names the signature'
  );
  assert.match(
    block,
    /401/,
    'the refusal is a 401 — the same as on the path of the database'
  );
});
