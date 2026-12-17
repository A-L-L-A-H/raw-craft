import assert from 'node:assert/strict';
import test from 'node:test';
import { CraftOfflineOutbox } from '../../packages/sync-client/src/offlineOutbox.ts';

/**
 * The changes that are waiting are sent in batches.
 *
 * The body of a request is bounded — so a push that carries more than
 * the bound is refused whole, and nothing of it is written.
 *
 * The outbox used to send everything it held in one push. So a device
 * that was offline long enough to gather twelve thousand changes sent
 * them all at once, and the server refused the whole of them. And the
 * next attempt sent the same twelve thousand again — and was refused
 * again.
 *
 * So the changes waited for ever, and nothing was ever written, and no
 * error reached the person.
 */

/** The bound of the body of the server. */
const BODY_LIMIT_BYTES = 2 * 1024 * 1024;

test('The changes that are waiting are sent in batches', async () => {
  const outbox = new CraftOfflineOutbox('probe', 'ws-studio-zero');

  // A device that was offline long enough.
  const COUNT = 12_000;
  for (let index = 0; index < COUNT; index += 1) {
    await outbox.enqueue(
      outbox.createMutation({
        model: 'craft.work_item',
        recordId: `wi-${index}`,
        workspaceId: 'ws-studio-zero',
        op: 'upsert',
        values: {
          title: 'A title that is a bit longer so the batch grows faster',
          destination_slug: 'mission-yard',
          note: 'x'.repeat(80),
        },
      })
    );
  }

  assert.equal((await outbox.listPending()).length, COUNT, 'the changes are waiting');

  // The server refuses a body that is too large — and it refuses it
  // whole.
  let pushes = 0;
  const result = await outbox.flush(async (mutations) => {
    pushes += 1;
    const bytes = JSON.stringify({ mutations }).length;
    assert.ok(
      bytes < BODY_LIMIT_BYTES,
      `the batch of ${mutations.length} changes fits under the bound of the body: ${bytes} bytes`
    );
    return {
      cursorHlc: '0',
      results: mutations.map((mutation) => ({
        mutationId: mutation.mutationId,
        outcome: 'applied' as const,
      })),
    };
  });

  assert.ok(pushes > 1, `the changes were sent in more than one push: ${pushes}`);
  assert.equal(result.applied, COUNT, 'and every change was written');
  assert.equal(
    (await outbox.listPending()).length,
    0,
    'and nothing is left waiting — so the changes did not wait for ever'
  );
});

test('A change that is waiting is sent even when there are many of them', async () => {
  const outbox = new CraftOfflineOutbox('probe', 'ws-studio-zero');

  for (let index = 0; index < 3_000; index += 1) {
    await outbox.enqueue(
      outbox.createMutation({
        model: 'craft.work_item',
        recordId: `wi-${index}`,
        workspaceId: 'ws-studio-zero',
        op: 'upsert',
        values: { title: `Item ${index}`, destination_slug: 'mission-yard' },
      })
    );
  }

  const result = await outbox.flush(async (mutations) => ({
    cursorHlc: '0',
    results: mutations.map((mutation) => ({
      mutationId: mutation.mutationId,
      outcome: 'applied' as const,
    })),
  }));

  assert.equal(result.applied, 3_000, 'every change was written');
});

test('A change the server refuses stays in the queue', async () => {
  const outbox = new CraftOfflineOutbox('probe', 'ws-studio-zero');

  await outbox.enqueue(
    outbox.createMutation({
      model: 'craft.work_item',
      recordId: 'wi-1',
      workspaceId: 'ws-studio-zero',
      op: 'upsert',
      values: { title: 'Refused', destination_slug: 'mission-yard' },
    })
  );

  const result = await outbox.flush(async (mutations) => ({
    cursorHlc: '0',
    results: mutations.map((mutation) => ({
      mutationId: mutation.mutationId,
      outcome: 'rejected' as const,
      reason: 'The server refused to write this change.',
    })),
  }));

  assert.equal(result.conflicts, 1, 'the refusal is a conflict');
  assert.equal(
    (await outbox.listPending()).length,
    1,
    'and the change is still waiting — so it is not lost'
  );
  assert.equal(
    (await outbox.listConflicts()).length,
    1,
    'and the person can see what happened to it'
  );
});
