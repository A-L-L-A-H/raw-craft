import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { canRoleAccessWorld } from '../../packages/kernel/src/rbac.ts';
import { CraftComputeBridge } from '../../packages/compute-bridge/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const EDGE_WORKER = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'worker.ts');

/**
 * The role is compared without regard to its case.
 *
 * The Rust engine compares it that way, and so does the compute bridge —
 * but the kernel compared the texts as they were. So a role of `'admin'`
 * was allowed by one plane and refused by another, and the same request
 * was answered differently depending on which plane answered it. The
 * refusal was the stricter one, so a role written in another case was
 * locked out of a world it belongs to.
 */
test('The role is compared without regard to its case', async () => {
  const bridge = new CraftComputeBridge({ rustEngineUrl: '' });

  for (const role of ['Admin', 'admin', 'ADMIN']) {
    const kernel = canRoleAccessWorld(role as never, 'treasury', 'write').allowed;
    const compute = (
      await bridge.evaluateRbac({ role, worldSlug: 'treasury', mode: 'write' })
    ).allowed;

    assert.equal(kernel, true, `the kernel allows ${role}`);
    assert.equal(compute, true, `the compute bridge allows ${role}`);
  }

  // And a role that is not in the list is refused by every plane.
  for (const role of ['Engineer', 'engineer', 'Operator']) {
    const kernel = canRoleAccessWorld(role as never, 'treasury', 'write').allowed;
    const compute = (
      await bridge.evaluateRbac({ role, worldSlug: 'treasury', mode: 'write' })
    ).allowed;

    assert.equal(kernel, false, `the kernel refuses ${role}`);
    assert.equal(compute, false, `the compute bridge refuses ${role}`);
  }
});

/**
 * The names of the worlds are ordered by their bytes.
 *
 * The Rust engine compares the bytes, so `'Z'` comes before `'a'`. The
 * rules of the language put them the other way round — so the same graph
 * came back in a different order depending on which engine answered, and
 * the client could not tell which world was the greatest bottleneck.
 */
test('The names of the worlds are ordered by their bytes', async () => {
  const bridge = new CraftComputeBridge({ rustEngineUrl: '' });

  const result = await bridge.analyzeConstellation([
    { from: 'Zeta', to: 'Zeta' },
    { from: 'alpha', to: 'alpha' },
    { from: 'Beta', to: 'Beta' },
  ]);

  // Every world has the same degree, so the order is the order of the
  // names — and the bytes put `'Beta'` before `'Zeta'` before `'alpha'`.
  assert.deepEqual(
    result.scores.map((score) => score.worldSlug),
    ['Beta', 'Zeta', 'alpha'],
    'the order is the order of the bytes, the way the Rust engine orders it'
  );
});

/**
 * The number that is reported is the number that was written.
 *
 * The parser counted every span of the payload, while the store holds a
 * bounded number of them — so a payload of more spans than the store
 * holds was reported as accepted, and the spans that did not fit were
 * dropped without a word.
 */
test('The number that is reported is the number that was written', () => {
  const source = fs.readFileSync(EDGE_WORKER, 'utf8');

  assert.match(
    source,
    /acceptedSpans: spans\.length/,
    'the number that is reported is the number of the spans that were written'
  );
});

/**
 * There is no comparison, so there is no answer.
 *
 * The report of the health of the sidecar said the checksums were
 * aligned — even when the sidecar was not reachable and there was no
 * checksum of the sidecar to compare with. So a client that trusted it
 * believed the sidecar and the contracts agreed, when the sidecar was
 * not even there.
 */
test('There is no comparison, so there is no answer', async () => {
  const bridge = new CraftComputeBridge({ rustEngineUrl: '' });

  const health = await bridge.checkHealth();

  assert.equal(health.rustReachable, false, 'the sidecar is not there');
  assert.equal(health.remoteChecksum, null, 'so there is no checksum of the sidecar');
  assert.equal(
    health.checksumAligned,
    null,
    'so there is no answer either — not an answer that says they agree'
  );
});
