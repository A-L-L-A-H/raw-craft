import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CodingAgentOrchestrator } from '../../apps/coding-agent/ts-cli/src/agentRuntime.ts';

/**
 * A rollback does not throw away the work of a person.
 *
 * The rollback of one patch refused to run when the file said something
 * else than what the patch left there. The rollback of the batch wrote
 * over whatever was there — so the work a person did after the batch was
 * applied was lost without a word.
 */
test('A rollback of a batch does not throw away the work of a person', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-batch-rollback-'));
  const target = path.join(root, 'file.ts');
  fs.writeFileSync(target, 'ORIGINAL\n', 'utf8');

  try {
    const runtime = new CodingAgentOrchestrator({ workspaceRoot: root });
    const actor = { id: 'usr-1', role: 'Admin' };

    const { batch } = runtime.stagePatchBatch({
      title: 'a batch',
      sessionId: 's-1',
      subAgent: 'coder',
      edits: [
        {
          filePath: 'file.ts',
          oldSnippet: 'ORIGINAL\n',
          newSnippet: 'PATCHED\n',
          rationale: 'a change',
        },
      ],
    });
    await runtime.approveAndVerifyPatchBatch(batch.id, actor, { skipAutoVerify: true });

    // A person edits the file after the batch was applied.
    fs.writeFileSync(target, 'PATCHED\nMORE WORK BY A PERSON\n', 'utf8');

    assert.throws(
      () => runtime.rollbackAppliedPatchBatch(batch.id, actor.id, 'rollback'),
      /changed after the patch was applied/,
      'the rollback is refused'
    );
    assert.ok(
      fs.readFileSync(target, 'utf8').includes('MORE WORK BY A PERSON'),
      'and the work of the person is still there'
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/**
 * A rollback of a batch that nobody touched still works.
 *
 * The guard of the rollback must not refuse the rollback that is asked
 * for — or the batch could never be taken back.
 */
test('A rollback of a batch that nobody touched still works', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-batch-rollback-ok-'));
  const target = path.join(root, 'file.ts');
  fs.writeFileSync(target, 'ORIGINAL\n', 'utf8');

  try {
    const runtime = new CodingAgentOrchestrator({ workspaceRoot: root });
    const actor = { id: 'usr-1', role: 'Admin' };

    const { batch } = runtime.stagePatchBatch({
      title: 'a batch',
      sessionId: 's-1',
      subAgent: 'coder',
      edits: [
        {
          filePath: 'file.ts',
          oldSnippet: 'ORIGINAL\n',
          newSnippet: 'PATCHED\n',
          rationale: 'a change',
        },
      ],
    });
    await runtime.approveAndVerifyPatchBatch(batch.id, actor, { skipAutoVerify: true });

    runtime.rollbackAppliedPatchBatch(batch.id, actor.id, 'rollback');

    assert.equal(
      fs.readFileSync(target, 'utf8'),
      'ORIGINAL\n',
      'the file is back to what it was'
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
