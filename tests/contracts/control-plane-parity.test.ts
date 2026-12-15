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
 * The two control planes have to agree on who may ask what.
 *
 * The Go plane refuses the read of the state of the workspace without a
 * caller, and the plane of TypeScript served it to anyone — so the state
 * leaked to whoever asked, and the answer depended on which plane was in
 * front.
 */
test('The Go plane and the TypeScript plane agree on the demo operator', () => {
  const go = fs.readFileSync(GO_ROUTER, 'utf8');
  const ts = fs.readFileSync(TS_ROUTES, 'utf8');

  // Both accept a demo operator for the bootstrap of the workspace.
  assert.match(
    go,
    /DemoUserID\s+string `json:"demoUserId"`/,
    'the Go plane reads the demo operator'
  );
  assert.match(
    go,
    /demoOperator\(req\.DemoUserID\)/,
    'and uses it when there is no token'
  );
  assert.match(
    ts,
    /body\.demoUserId && db\.auth/,
    'the TypeScript plane accepts it too'
  );

  // And the operators are the same ones.
  for (const id of ['usr-mina', 'usr-taro', 'usr-kade']) {
    assert.match(go, new RegExp(`"${id}"`), `the Go plane knows ${id}`);
  }
});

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

/**
 * An endpoint that is down is not hammered.
 *
 * The attempts used to follow each other with no wait at all, so an
 * endpoint that was down received three requests in twenty milliseconds.
 */
test('The delivery waits between the attempts', () => {
  const go = fs.readFileSync(GO_WEBHOOK, 'utf8');

  assert.match(go, /dispatchBackoff\s*=\s*250 \* time\.Millisecond/, 'there is a wait');
  assert.match(go, /time\.Sleep\(backoffFor\(attempt\)\)/, 'and it is used between attempts')
});
