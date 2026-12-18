import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ROUTER = path.join(ROOT, 'apps', 'control-plane', 'internal', 'httpapi', 'router.go');
const WEBHOOK = path.join(ROOT, 'apps', 'control-plane', 'internal', 'webhook', 'webhook.go');
const GO_OTEL = path.join(ROOT, 'packages', 'go-otel', 'otel.go');
const EDGE_CORE = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'controlPlaneCore.ts');

/**
 * The endpoints of a webhook are of one workspace.
 *
 * The name of the workspace used to be optional, and the list was of
 * every workspace when it was left out — so a caller of one workspace
 * read the addresses of the webhooks of every other one. The edge worker
 * and the data plane both refused the request without it.
 */
test('The endpoints of a webhook are of one workspace', () => {
  const router = fs.readFileSync(ROUTER, 'utf8');
  const hub = fs.readFileSync(WEBHOOK, 'utf8');

  assert.match(
    router,
    /workspaceId is required to list the webhook endpoints/,
    'the request without a workspace is refused'
  );
  assert.match(
    hub,
    /func \(h \*Hub\) ListEndpoints\(workspaceID string\) \[\]Endpoint \{[\s\S]{0,300}if workspaceID == "" \{[\s\S]{0,120}return \[\]Endpoint\{\}/,
    'and the list of no workspace is the list of no endpoint'
  );
});

/**
 * The deliveries of a webhook are of one workspace.
 *
 * They used to be of every workspace — and they carry the whole body of
 * every delivery, so a caller of one workspace read the work of every
 * other one.
 */
test('The deliveries of a webhook are of one workspace', () => {
  const router = fs.readFileSync(ROUTER, 'utf8');
  const hub = fs.readFileSync(WEBHOOK, 'utf8');

  assert.match(
    router,
    /workspaceId is required to list the webhook deliveries/,
    'the request without a workspace is refused'
  );
  assert.match(
    hub,
    /func \(h \*Hub\) ListDeliveries\(workspaceID string, limit int\)/,
    'and the list is of one workspace'
  );
  assert.match(
    hub,
    /WorkspaceID\s+string `json:"workspaceId/,
    'and the delivery carries the workspace it belongs to'
  );
});

/**
 * The names of the services are ordered.
 *
 * The map of the services is not ordered, and the list was made of its
 * keys as they came — so the same workspace answered with a different
 * order every time.
 */
test('The names of the services are ordered', () => {
  const source = fs.readFileSync(GO_OTEL, 'utf8');

  assert.match(source, /sort\.Strings\(svcList\)/, 'the names are ordered');
});

/**
 * The nanoseconds of a span are read in every shape.
 *
 * The shape of an int64 was not read, so the length of the span fell
 * back to zero — and every span of the summary was reported with no
 * length at all.
 */
test('The nanoseconds of a span are read in every shape', () => {
  const source = fs.readFileSync(GO_OTEL, 'utf8');

  assert.match(source, /case int64:/, 'the shape of a signed number is read');
  assert.match(source, /case int:/, 'and the shape of a plain number');
});
