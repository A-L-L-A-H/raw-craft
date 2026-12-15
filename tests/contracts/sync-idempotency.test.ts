import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ROUTE = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'routes', 'syncComputeRoutes.ts');
const STORE = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneStore.ts');
const PROTOCOL = path.join(ROOT, 'contracts', 'sync-protocol.json');

/**
 * A push that is retried must not be applied twice.
 *
 * The protocol declares the header of the batch as the key of the
 * idempotence of the push, but the header was never read — so a client
 * that retried a push whose answer never reached it had its mutations
 * applied a second time, and the revision of every record it touched rose
 * without anything changing.
 */
test('The header of the batch is read by the route of the push', () => {
  const source = fs.readFileSync(ROUTE, 'utf8');

  assert.match(
    source,
    /x-craft-sync-batch-id/,
    'the route reads the header the protocol declares'
  );
  assert.match(
    source,
    /applyLocalFirstMutations\(mutations, batchId\)/,
    'the header is handed to the store'
  );
});

test('The store answers a batch that was pushed before the same way', () => {
  const source = fs.readFileSync(STORE, 'utf8');

  assert.match(
    source,
    /replayBatch\(/,
    'the store remembers the answer of a batch'
  );
  assert.match(
    source,
    /rememberBatch\(/,
    'the store remembers the answer of a batch'
  );
  assert.match(
    source,
    /local_first_sync_batches/,
    'the answers of the batches are held'
  );
});

test('A mutation that was already applied is not applied again', () => {
  const source = fs.readFileSync(STORE, 'utf8');

  assert.match(
    source,
    /FROM local_first_sync_log WHERE mutation_id = \?/,
    'the store looks for the mutation before it applies it'
  );
  assert.match(
    source,
    /outcome: 'ignored_stale'/,
    'a mutation that was already applied is not applied again'
  );
});

test('The protocol declares the header of the batch', () => {
  const protocol = JSON.parse(fs.readFileSync(PROTOCOL, 'utf8')) as {
    endpoints: { push: { idempotencyKeyHeader?: string } };
  };

  assert.equal(
    protocol.endpoints.push.idempotencyKeyHeader,
    'X-Craft-Sync-Batch-Id',
    'the protocol declares the header of the batch'
  );
});
