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
const GO_BRAIN = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'brain',
  'hlc_sync.go'
);
const GO_WEBHOOK = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'webhook',
  'webhook.go'
);
const TS_ROUTES = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'oidcWebhooksEdgeRoutes.ts'
);

/**
 * The tasks of the brain come back in the same order.
 *
 * The Go plane ordered them by the text of the clock, and the text is not
 * the clock: 'Z' comes before 'a' by the text and after it by the clock.
 * So a client that applies them in that order applied them in a different
 * sequence depending on which plane answered.
 */
test('The tasks of the brain come back in the order of their clock', () => {
  const go = fs.readFileSync(GO_BRAIN, 'utf8');

  assert.match(
    go,
    /CompareHlc\(out\[i\]\.HLC, out\[j\]\.HLC\) < 0/,
    'the order is the order of the clock, the way the TypeScript plane orders them'
  );
});

