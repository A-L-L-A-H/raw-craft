import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { FASTIFY_API_ZOD_CONTRACTS } from '@craft/contracts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SDK_DOMAINS = path.join(ROOT, 'packages', 'sdk', 'src', 'domains', 'megaWaveDomains.ts');
const STORE = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneStore.ts');
const OUTBOX = path.join(ROOT, 'packages', 'sync-client', 'src', 'offlineOutbox.ts');

/**
 * The outcomes of a mutation are named in one place.
 *
 * The client left one of them out — so a client that read the answer of
 * the server could not say what the server had done with the mutation it
 * had refused.
 */
test('The outcomes of a mutation are named in one place', () => {
  const sdk = fs.readFileSync(SDK_DOMAINS, 'utf8');
  const store = fs.readFileSync(STORE, 'utf8');
  const outbox = fs.readFileSync(OUTBOX, 'utf8');

  const outcomes = "'applied' | 'ignored_stale' | 'conflict_review' | 'rejected'";

  assert.match(sdk, new RegExp(outcomes.replace(/'/g, "'")), 'the client names them all');
  assert.match(
    outbox,
    new RegExp(outcomes.replace(/'/g, "'")),
    'and so does the outbox of the workspace'
  );
  assert.match(
    store,
    /'applied' \| 'ignored_stale' \| 'conflict_review' \| 'rejected'/,
    'and so does the server'
  );
});

/**
 * The contract names the outcomes the server gives.
 *
 * It used to take any text — so a new outcome of the server would pass
 * the contract, and a client that reads the answer could not know what
 * to do with it.
 */
test('The contract names the outcomes the server gives', () => {
  const response = FASTIFY_API_ZOD_CONTRACTS['POST /api/sync/push']?.response;
  assert.ok(response, 'the contract of the push is there');

  const parsed = response.safeParse({
    cursorHlc: '1',
    results: [{ mutationId: 'm-1', outcome: 'rejected', serverHlc: '', reason: 'refused' }],
  });
  assert.equal(parsed.success, true, 'the outcome of a refusal is one of the outcomes');

  const unknown = response.safeParse({
    cursorHlc: '1',
    results: [{ mutationId: 'm-1', outcome: 'something-new', serverHlc: '' }],
  });
  assert.equal(unknown.success, false, 'and an outcome the server does not give is refused');
});
