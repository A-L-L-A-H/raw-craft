import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_ROUTER = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'httpapi',
  'router.go'
);
const FASTIFY_HARDENING = path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'httpHardening.ts');
const CI_WORKFLOW = path.join(ROOT, '.github', 'workflows', 'ci.yml');

/**
 * Every request has to be tellable from every other.
 *
 * The control plane gave every request without an identifier the same one,
 * so two requests that happened at the same time looked the same in the
 * logs and in the traces. The data plane already gave each request its own,
 * and the two planes were crossed often enough for that to matter.
 */
test('The control plane gives every request an identifier of its own', () => {
  const source = fs.readFileSync(GO_ROUTER, 'utf8');

  // The identifier every request used to share.
  assert.equal(
    source.includes('"cp-go-req"'),
    false,
    'the control plane must not give every request the same identifier'
  );

  assert.match(
    source,
    /func requestID\(incoming string\) string/,
    'the control plane computes an identifier of its own'
  );
  assert.match(
    source,
    /"req_" \+ randomHex\(6\)/,
    'the identifier has the form the data plane uses'
  );
});

test('The two planes name a request the same way', () => {
  const go = fs.readFileSync(GO_ROUTER, 'utf8');
  const fastify = fs.readFileSync(FASTIFY_HARDENING, 'utf8');

  // The data plane prefixes the identifier the same way.
  assert.match(
    fastify,
    /`req_\$\{crypto\.randomBytes\(6\)\.toString\('hex'\)\}`/,
    'the data plane names a request the way the control plane does'
  );

  // Both cap the identifier that arrives, so a long one is not carried.
  assert.match(
    go,
    /len\(trimmed\) <= 64/,
    'the control plane caps the identifier that arrives'
  );
  assert.match(
    fastify,
    /incoming\.length <= 64/,
    'the data plane caps the identifier that arrives'
  );
});

test('The control plane is tested by the gates', () => {
  const workflow = fs.readFileSync(CI_WORKFLOW, 'utf8');

  // The tests of the control plane were written but never run, because the
  // gates never built the plane.
  assert.match(
    workflow,
    /go-control-plane:/,
    'the gates have a job for the control plane'
  );
  assert.match(
    workflow,
    /go test \.\/\.\.\./,
    'the gates run the tests of the control plane'
  );
  assert.match(
    workflow,
    /go vet \.\/\.\.\./,
    'the gates vet the control plane'
  );
});
