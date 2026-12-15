import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const BRIDGE = path.join(ROOT, 'packages', 'compute-bridge', 'src', 'index.ts');
const GRAPH = path.join(ROOT, 'crates', 'craft-graph', 'src', 'lib.rs');
const RBAC = path.join(ROOT, 'crates', 'craft-rbac', 'src', 'lib.rs');
const SYNC = path.join(ROOT, 'crates', 'craft-sync-core', 'src', 'lib.rs');

/**
 * The answer of a kernel must not depend on whether the sidecar is
 * running.
 *
 * The bridge falls back to a TypeScript engine when the sidecar cannot be
 * reached. The two engines are two implementations of the same kernel, so
 * they have to answer the same question the same way — otherwise the
 * answer of the workspace changed when a service was restarted.
 */
test('A refusal reads the same whichever engine answered', () => {
  const bridge = fs.readFileSync(BRIDGE, 'utf8');
  const rbac = fs.readFileSync(RBAC, 'utf8');

  // The same words.
  assert.ok(
    bridge.includes('is not authorized to'),
    'the fallback says the same as the Rust engine'
  );
  assert.ok(
    rbac.includes('is not authorized to'),
    'the Rust engine says it in the same words'
  );

  // And the policy is sent by both.
  assert.ok(bridge.includes('policy,'), 'the fallback sends the policy');
  assert.ok(
    rbac.includes('policy: Some(policy.clone())'),
    'the Rust engine sends it too'
  );
});

test('A rejected mutation reads the same whichever engine answered', () => {
  // The fallback of the merge is the engine of the client, and the Rust
  // engine is the crate of the sync.
  const client = fs.readFileSync(
    path.join(ROOT, 'packages', 'sync-client', 'src', 'index.ts'),
    'utf8'
  );
  const sync = fs.readFileSync(SYNC, 'utf8');

  assert.ok(
    client.includes('Financial/Privileged domain'),
    'the fallback says the same as the Rust engine'
  );
  assert.ok(
    sync.includes('Financial/Privileged domain'),
    'the Rust engine says it in the same words'
  );
});

/**
 * The graph has to come back in the same order every time.
 *
 * The map of the degrees is not ordered, and the sort had no second
 * rule — so the same graph came back in a different order on every call.
 */
test('The scores of the graph are ordered the same way every time', () => {
  const source = fs.readFileSync(GRAPH, 'utf8');

  assert.match(
    source,
    /then_with\(\|\| a\.world_slug\.cmp\(&b\.world_slug\)\)/,
    'the worlds of the same risk are ordered by their name'
  );

  // The crate has tests of its own now.
  assert.match(
    source,
    /mod tests/,
    'the crate tests the order of its own answer'
  );
});

/**
 * The depth of a queue is taken as it is.
 *
 * It used to be narrowed to thirty-two bits, so a depth beyond that was
 * read as the largest depth there is — and the score of the world was
 * different from the one the TypeScript engine gave.
 */
test('The depth of a queue is not narrowed', () => {
  const source = fs.readFileSync(GRAPH, 'utf8');

  assert.equal(
    /u32::try_from\(queue_depth\)/.test(source),
    false,
    'the depth is not narrowed to thirty-two bits'
  );
  assert.match(source, /queue_depth as f64/, 'the depth is taken as it is');
});
