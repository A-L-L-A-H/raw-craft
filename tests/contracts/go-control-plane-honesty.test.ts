import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WEBHOOK = path.join(ROOT, 'apps', 'control-plane', 'internal', 'webhook', 'webhook.go');
const ROUTER = path.join(ROOT, 'apps', 'control-plane', 'internal', 'httpapi', 'router.go');
const OIDC = path.join(ROOT, 'apps', 'control-plane', 'internal', 'oidc', 'oidc.go');
const TELEMETRY = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'telemetry',
  'otel.go'
);
const GO_OTEL = path.join(ROOT, 'packages', 'go-otel', 'otel.go');
const EDGE_CORE = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'controlPlaneCore.ts');
const EDGE_WORKER = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'worker.ts');

/**
 * The signature of the master secret is not given to anybody.
 *
 * It used to be returned to the caller of the dispatch — and the inbound
 * route checks the very same secret. So any caller of the dispatch could
 * sign a webhook of its own, and the inbound route would take it as one
 * that was really sent.
 */
test('The signature of the master secret is not given to anybody', () => {
  const go = fs.readFileSync(WEBHOOK, 'utf8');
  const edge = fs.readFileSync(EDGE_CORE, 'utf8');
  const worker = fs.readFileSync(EDGE_WORKER, 'utf8');

  assert.doesNotMatch(
    go,
    /masterSig := SignPayload\(h\.masterSecret/,
    'the master secret is never signed for the caller'
  );
  assert.match(
    go,
    /return created, "", ts/,
    'and nothing is given to the caller in its place'
  );
  assert.doesNotMatch(
    edge,
    /masterSig = computeWebhookSignature\(this\.webhookMasterSecret/,
    'the edge core does not sign the master secret for the caller either'
  );
  assert.doesNotMatch(
    worker,
    /const masterSig = computeWebhookSignature\(/,
    'and neither does the edge worker'
  );
});

/**
 * The log of the deliveries is held.
 *
 * The route of the inbound is not authenticated, and the log grew without
 * end — so anybody who could reach it could fill the memory of the
 * machine.
 */
test('The log of the deliveries is held', () => {
  const source = fs.readFileSync(WEBHOOK, 'utf8');

  const inbound = source.slice(source.indexOf('func (h *Hub) ReceiveInbound'));
  assert.match(
    inbound,
    /if len\(h\.deliveries\) > 200 \{/,
    'the inbound route holds the log too'
  );
});

/**
 * The name is not asked again.
 *
 * The name was resolved and checked, and then the name was given to the
 * dialer — which resolved it a second time, and the second answer may be
 * a different one. So a name that answered with a public address the
 * first time could answer with the loopback the second time.
 */
test('The name is not asked again', () => {
  const source = fs.readFileSync(WEBHOOK, 'utf8');

  const guard = source.slice(
    source.indexOf('func guardedDialContext'),
    source.indexOf('func (h *Hub) Dispatch')
  );
  assert.match(
    guard,
    /net\.JoinHostPort\(addrs\[0\]\.String\(\), port\)/,
    'the address that was checked is the one that is dialled'
  );
});

/**
 * The token of the ingest is a service, and a service is not an
 * administrator.
 *
 * It used to be given the role of an administrator — so anybody who held
 * the shared token could register webhooks and ask whether a token was
 * good. The edge worker gives the very same token the role of a service.
 */
test('The token of the ingest is a service, and a service is not an administrator', () => {
  const source = fs.readFileSync(ROUTER, 'utf8');

  assert.match(source, /Role: "Service"/, 'the token of the ingest is a service');
  assert.doesNotMatch(
    source,
    /Role: "Admin"/,
    'and it is not an administrator'
  );
});

/**
 * A token of another issuer is refused.
 *
 * The issuer and the audience used to be checked never — so a token that
 * was signed with the same key for another issuer or another audience
 * was taken as one of this issuer.
 */
test('A token of another issuer is refused', () => {
  const source = fs.readFileSync(OIDC, 'utf8');

  assert.match(
    source,
    /claims\.Iss != p\.issuer/,
    'the issuer is checked'
  );
  assert.match(
    source,
    /contracts\.AllowedOidcClient\(strings\.TrimSpace\(claims\.Aud\)\)/,
    'and so is the audience'
  );
  assert.match(source, /claims\.Exp <= 0/, 'and a token has to carry a deadline');
});

/**
 * The codes that have passed are thrown away.
 *
 * They used to be thrown away only when they were redeemed — so the map
 * grew with every authorization, and a flood of them grew it without
 * end.
 */
test('The codes that have passed are thrown away', () => {
  const source = fs.readFileSync(OIDC, 'utf8');

  assert.match(
    source,
    /func \(p \*Provider\) sweepExpiredLocked\(\)/,
    'the codes that have passed are thrown away'
  );
  assert.match(
    source,
    /p\.sweepExpiredLocked\(\)/,
    'and the sweep runs when a code is issued'
  );
  assert.match(
    source,
    /func \(p \*Provider\) sweepRevokedLocked\(\)/,
    'and so are the tokens that were revoked long ago'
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
  const source = fs.readFileSync(TELEMETRY, 'utf8');

  assert.match(source, /sort\.Strings\(svcList\)/, 'the names are ordered');
});

/**
 * The shared package of the telemetry reads the standard form.
 *
 * The standard form of OTLP/JSON carries the state of a span as a
 * number, and the number of an error is two. The shared package read
 * only the text — so every span of an error was recorded as a success,
 * and the two Go implementations disagreed about the same payload.
 */
test('The shared package of the telemetry reads the standard form', () => {
  const source = fs.readFileSync(GO_OTEL, 'utf8');

  assert.match(
    source,
    /func spanStatus\(sp map\[string\]any\) string/,
    'the state of a span is read'
  );
  assert.match(
    source,
    /case float64:\s*\n\s*if code == 2 \{/,
    'and a number of two is an error'
  );
  assert.match(
    source,
    /func spanDurationMs\(sp map\[string\]any\) float64/,
    'the length of a span is read'
  );
  assert.match(
    source,
    /startTimeUnixNano/,
    'and the start and the end of it are read when there is no length'
  );
});
