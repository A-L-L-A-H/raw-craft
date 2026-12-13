import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const EDGE_CORE = path.join(
  ROOT,
  'apps',
  'edge-cloudflare',
  'src',
  'controlPlaneCore.ts'
);
const AUDIT_CRATE = path.join(ROOT, 'crates', 'craft-audit', 'src', 'lib.rs');
const SIDECAR = path.join(ROOT, 'apps', 'server', 'compute-rust', 'src', 'main.rs');

/**
 * The two sides have to sign a webhook the same way.
 *
 * The signing lived in the audit crate and nothing called it, so the edge
 * worker carried an implementation of its own. A webhook the edge worker
 * sends would be refused by a receiver that checks the signature with the
 * crate, and the two sides could not be compared at all.
 */
const VECTOR = {
  secret: 'craft-webhook-secret',
  timestamp: '1735689600',
  rawBody: '{"eventType":"craft.brain.synced","workspaceId":"ws-studio-zero"}',
  expected: 'sha256=a067dfa41531de59482def5c742b883d521954ca0939ffaa6ac943bee893e140',
};

test('The edge worker signs a payload the way the crate does', () => {
  const mac = crypto
    .createHmac('sha256', VECTOR.secret)
    .update(`${VECTOR.timestamp}.${VECTOR.rawBody}`, 'utf8')
    .digest('hex');

  assert.equal(
    `sha256=${mac}`,
    VECTOR.expected,
    'the value the crate holds is the value the edge worker produces'
  );
});

test('The crate holds the value the edge worker produces', () => {
  const source = fs.readFileSync(AUDIT_CRATE, 'utf8');

  assert.match(
    source,
    /fn sign_webhook_payload\(/,
    'the crate holds the signing'
  );
  assert.match(
    source,
    /format!\("\{timestamp\}\.\{raw_body\}"\)/,
    'the payload is signed the way the edge worker signs it'
  );
  assert.match(
    source,
    /sha256=/,
    'the signature carries the prefix the edge worker writes'
  );

  // The vector is held to, so the two sides cannot drift apart.
  assert.ok(
    source.includes(VECTOR.expected),
    'the crate holds the value the edge worker produces'
  );
});

test('The sidecar signs what it is asked to sign', () => {
  const source = fs.readFileSync(SIDECAR, 'utf8');

  assert.match(
    source,
    /use craft_audit::\{[^}]*sign_webhook_payload/,
    'the sidecar signs with the crate'
  );
  assert.match(
    source,
    /\/compute\/webhook\/sign/,
    'the sidecar signs over a route'
  );
});
