import assert from 'node:assert/strict';
import test from 'node:test';
import { CraftOfflineOutbox } from '../../packages/sync-client/src/offlineOutbox.ts';

/**
 * The queue of the changes of the browser is bounded, and it does not
 * lose a change.
 *
 * The queue grew for ever — so a device that was away for a month held
 * every change of the month in the storage of the browser, and the
 * browser refused to give it any more, and the change was lost without
 * a word.
 *
 * And the queue of the memory — the one of a browser without the
 * storage of the database, and the one of the server — grew with
 * nothing to stop it.
 *
 * And a change that the server wants a person to look at was taken out
 * of the queue BEFORE the conflict was written down. So when the
 * writing of the conflict failed, the change was in no queue at all:
 * not waiting, and not a conflict. It was lost.
 */

test('The queue of the changes is bounded, and it says so when it is full', async () => {
  const outbox = new CraftOfflineOutbox('probe', 'ws-studio-zero');

  // The bound of the queue — the same one the desktop holds.
  const bound = 50_000;

  let refused: string | null = null;
  for (let index = 0; index < bound + 10; index += 1) {
    try {
      await outbox.enqueue(
        outbox.createMutation({
          model: 'craft.work_item',
          recordId: `wi-${index}`,
          workspaceId: 'ws-studio-zero',
          op: 'upsert',
          values: { title: `Item ${index}` },
        })
      );
    } catch (error) {
      refused = error instanceof Error ? error.message : String(error);
      break;
    }
  }

  assert.ok(
    refused !== null,
    `the queue is bounded — a device that was away long enough is told that the queue is full, and not that the change was lost`
  );
  assert.match(
    refused,
    /cannot hold more/,
    `the refusal says that the queue is full: ${refused}`
  );
  assert.match(
    refused,
    /not queued/,
    `and it says that the change was not queued: ${refused}`
  );

  const waiting = await outbox.listPending();
  assert.ok(
    waiting.length <= bound,
    `the queue holds no more than its bound: ${waiting.length}`
  );
});

test('The queue of the changes of a workspace does not fill the queue of another', async () => {
  const mine = new CraftOfflineOutbox('probe', 'ws-studio-zero');
  const theirs = new CraftOfflineOutbox('probe', 'ws-other');

  // A handful of changes each — the point of the gate is that one
  // workspace does not count the changes of another.
  for (let index = 0; index < 5; index += 1) {
    await mine.enqueue(
      mine.createMutation({
        model: 'craft.work_item',
        recordId: `wi-${index}`,
        workspaceId: 'ws-studio-zero',
        op: 'upsert',
        values: {},
      })
    );
    await theirs.enqueue(
      theirs.createMutation({
        model: 'craft.work_item',
        recordId: `wi-${index}`,
        workspaceId: 'ws-other',
        op: 'upsert',
        values: {},
      })
    );
  }

  assert.equal(
    (await mine.listPending()).length,
    5,
    'the queue holds the changes of its own workspace'
  );
  assert.equal(
    (await theirs.listPending()).length,
    5,
    'and so does the queue of the other one'
  );
});

test('A change that the server wants a person to look at is not lost', async () => {
  const outbox = new CraftOfflineOutbox('probe', 'ws-studio-zero');

  const mutation = outbox.createMutation({
    model: 'craft.work_item',
    recordId: 'wi-conflict',
    workspaceId: 'ws-studio-zero',
    op: 'upsert',
    values: { title: 'A change that conflicts' },
  });
  await outbox.enqueue(mutation);

  // The store of the conflicts cannot be written — so the writing of
  // the conflict fails while the server waits for a person to look at
  // the change.
  const outboxWithBrokenConflicts = new CraftOfflineOutbox('probe', 'ws-studio-zero');
  await outboxWithBrokenConflicts.enqueue(mutation);
  (outboxWithBrokenConflicts as unknown as { recordConflict: () => Promise<void> }).recordConflict =
    async () => {
      throw new Error('the store of the conflicts is full');
    };

  await assert.rejects(
    () =>
      outboxWithBrokenConflicts.flush(async () => ({
        cursorHlc: '0',
        results: [
          {
            mutationId: mutation.mutationId,
            outcome: 'conflict_review' as const,
            winningHlc: '1700000000000#0001@other',
            reason: 'another device changed it first',
          },
        ],
      })),
    /the store of the conflicts is full/,
    'the failure of the writing of the conflict is not hidden'
  );

  // The change is STILL waiting — it was not taken out of the queue
  // before the conflict was written down.
  //
  // It was taken out first, and then the conflict was written — so when
  // that write failed, the change was in no queue at all: not waiting,
  // and not a conflict. It was lost, and nothing said so.
  const waiting = await outboxWithBrokenConflicts.listPending();
  assert.equal(
    waiting.length,
    1,
    'the change is still waiting — it was not lost when the writing of the conflict failed'
  );
  assert.equal(waiting[0]?.mutation.mutationId, mutation.mutationId, 'and it is the right change');
});

test('A change that the server wants a person to look at becomes a conflict', async () => {
  const outbox = new CraftOfflineOutbox('probe', 'ws-studio-zero');

  const mutation = outbox.createMutation({
    model: 'craft.work_item',
    recordId: 'wi-conflict-2',
    workspaceId: 'ws-studio-zero',
    op: 'upsert',
    values: { title: 'A change that conflicts' },
  });
  await outbox.enqueue(mutation);

  const result = await outbox.flush(async () => ({
    cursorHlc: '0',
    results: [
      {
        mutationId: mutation.mutationId,
        outcome: 'conflict_review' as const,
        winningHlc: '1700000000000#0001@other',
        reason: 'another device changed it first',
      },
    ],
  }));

  assert.equal(result.conflicts, 1, 'the conflict is recorded');
  assert.equal(
    (await outbox.listPending()).length,
    0,
    'and the change is not waiting any more — it is a conflict'
  );
  assert.equal(
    (await outbox.listConflicts()).length,
    1,
    'the conflict is there to be looked at'
  );
});
