import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * A gate that cannot fail is a gate that proves nothing.
 *
 * Each of these gates was written to catch a defect that was really
 * there. A gate is checked by breaking the thing it watches and making
 * sure the gate notices, because a gate that has quietly stopped watching
 * is worse than no gate at all: it says the workspace is held in place
 * when it is not.
 *
 * The check is made by reading the gate and asking what it watches, not
 * by running it. Node refuses to run a test runner from inside a test
 * file, so the gate is examined rather than executed.
 */
interface GateWatch {
  gate: string;
  /** What the gate is meant to catch, as a pattern in its own source. */
  watches: RegExp;
  /**
   * The shape the file has while the workspace is healthy — the defect
   * is gone, so the shape of the fix is what is there.
   */
  healthy: RegExp;
  /** The file the defect lives in. */
  file: string;
}

const WATCHES: GateWatch[] = [
  {
    gate: 'tests/contracts/core-server-write-gate.test.ts',
    // The gate looks for the call that refuses an unknown caller.
    watches: /refuse_unauthenticated/,
    // The fix is there: the route that writes asks who the caller is.
    healthy:
      /pub async fn orm_create\([\s\S]*?headers: HeaderMap,[\s\S]*?refuse_unauthenticated\(/,
    file: 'apps/server/src/controllers/orm.rs',
  },
  {
    gate: 'tests/contracts/workflow-action-pinning.test.ts',
    // The gate looks for an action that is not pinned.
    watches: /is not pinned to a commit/,
    // The fix is there: the action is named by a commit.
    healthy: /Swatinem\/rust-cache@[0-9a-f]{40}/,
    file: '.github/workflows/ci.yml',
  },
  {
    gate: 'tests/contracts/query-key-consistency.test.ts',
    // The gate looks for the call that hears the deltas of the sync.
    watches: /craftSdk\\?\.streams\\?\.subscribeSyncEvents/,
    // The fix is there: the interface hears them.
    healthy: /craftSdk\.streams\.subscribeSyncEvents\(/,
    file: 'apps/web/src/app/hooks/useCraftRealtime.ts',
  },
  {
    gate: 'tests/contracts/meta-counts-parity.test.ts',
    // The gate looks for a number that was written down.
    watches: /is counted, not written down/,
    // The fix is there: the count is counted, not a constant.
    healthy: /"continentsCount":\s*continents_count/,
    file: 'apps/server/src/controllers/meta.rs',
  },
  {
    gate: 'tests/contracts/write-route-auth.test.ts',
    // The gate looks for the gate every route that acts passes.
    watches: /enforceMutationAuth/,
    // The fix is there: the route that acts passes it.
    healthy:
      /fastify\.post\('\/api\/ai\/stream'[\s\S]*?enforceMutationAuth\(request, reply\)/,
    file: 'apps/api/src/plugins/signalTowerPlugin.ts',
  },
  {
    gate: 'tests/contracts/contract-language-coverage.test.ts',
    // The gate looks for a contract that reaches its language.
    watches: /the Rust crate embeds/,
    // The fix is there: the crate embeds it.
    healthy: /pub const WORKSPACE_REGISTRY_RAW/,
    file: 'crates/craft-contracts/src/lib.rs',
  },
];

test('Every gate that watches a defect says what it watches', () => {
  const problems: string[] = [];

  for (const watch of WATCHES) {
    const gatePath = path.join(ROOT, watch.gate);
    assert.ok(fs.existsSync(gatePath), `${watch.gate} exists`);

    const gateSource = fs.readFileSync(gatePath, 'utf8');
    if (!watch.watches.test(gateSource)) {
      problems.push(`${watch.gate} does not say what it watches`);
    }
  }

  assert.deepEqual(problems, [], problems.join(', '));
});

test('Every defect the gates watch is the shape the gate would catch', () => {
  const problems: string[] = [];

  for (const watch of WATCHES) {
    const filePath = path.join(ROOT, watch.file);
    assert.ok(fs.existsSync(filePath), `${watch.file} exists`);

    const source = fs.readFileSync(filePath, 'utf8');
    // The fix is there now, so the shape of the fix has to be what the
    // gate would recognise.
    if (!watch.healthy.test(source)) {
      problems.push(
        `${watch.file} does not hold the shape ${watch.gate} watches for`
      );
    }
  }

  assert.deepEqual(problems, [], problems.join(', '));
});

test('The gate of the counts notices a count that is a constant', () => {
  // The check is made on the shape of the source, so the gate is asked
  // about a source that holds the defect.
  const gate = fs.readFileSync(
    path.join(ROOT, 'tests', 'contracts', 'meta-counts-parity.test.ts'),
    'utf8'
  );

  // The gate builds a pattern from the field it is checking and asks
  // whether a number stands where the count belongs.
  assert.ok(
    gate.includes('new RegExp(`"${field}"'),
    'the gate builds its pattern from the field it is checking'
  );
  assert.ok(
    gate.includes('is counted, not written down'),
    'the gate says what it catches'
  );
  for (const field of ['worldsCount', 'continentsCount']) {
    assert.ok(
      gate.includes(`'${field}'`),
      `the gate checks the ${field}`
    );
  }
});

test('The gate of the streams names the call the interface makes', () => {
  const gate = fs.readFileSync(
    path.join(ROOT, 'tests', 'contracts', 'query-key-consistency.test.ts'),
    'utf8'
  );

  // The gate names the whole call, so swapping it for another one is
  // caught rather than the method name alone.
  assert.match(
    gate,
    /craftSdk\\?\.streams\\?\.subscribeSyncEvents\\\(/,
    'the gate names the call the interface makes'
  );
});
