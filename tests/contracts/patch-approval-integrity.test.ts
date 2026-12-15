import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CodingAgentOrchestrator } from '../../apps/coding-agent/ts-cli/src/agentRuntime.ts';

function workspace(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'craft-patch-approval-'));
}

/**
 * A check that is not on the allowlist leaves the file alone.
 *
 * The check of a name that is not there throws — and the check runs
 * after the file has been written. So the file was changed while the
 * patch was still waiting for its approval: the change was on the disk
 * with no record that it was ever approved.
 */
test('A check that is not on the allowlist leaves the file alone', async () => {
  const root = workspace();
  const target = path.join(root, 'file.ts');
  fs.writeFileSync(target, 'ORIGINAL\n', 'utf8');

  try {
    const runtime = new CodingAgentOrchestrator({ workspaceRoot: root });
    const actor = { id: 'usr-1', role: 'Admin' };

    runtime.store.savePolicy({
      ...runtime.store.getPolicy(),
      autoVerifyOnApprove: true,
      autoVerifyChecks: ['a-check-that-is-not-there' as never],
    });

    const staged = runtime.stageDurablePatch({
      sessionId: 's-1',
      subAgent: 'coder',
      filePath: 'file.ts',
      oldSnippet: 'ORIGINAL\n',
      newSnippet: 'PATCHED\n',
      rationale: 'a change',
    });

    await assert.rejects(
      () => runtime.approveAndVerifyPatch(staged.id, actor),
      /is not in the security allowlist/,
      'the approval is refused'
    );

    assert.equal(
      fs.readFileSync(target, 'utf8'),
      'ORIGINAL\n',
      'and the file is left as it was'
    );
    assert.equal(
      runtime.store.getPatch(staged.id)?.status,
      'pending_approval',
      'and the patch is still waiting for its approval'
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/**
 * A check that throws takes the files of the batch back with it.
 *
 * The check of a name that is not on the allowlist throws — and the
 * check runs after the files have been written. So the files of the
 * batch were changed while the batch was still waiting for its
 * approval.
 */
test('A check that throws takes the files of the batch back with it', async () => {
  const root = workspace();
  const target = path.join(root, 'file.ts');
  fs.writeFileSync(target, 'ORIGINAL\n', 'utf8');

  try {
    const runtime = new CodingAgentOrchestrator({ workspaceRoot: root });
    const actor = { id: 'usr-1', role: 'Admin' };

    runtime.store.savePolicy({
      ...runtime.store.getPolicy(),
      autoVerifyOnApprove: true,
      autoVerifyChecks: ['a-check-that-is-not-there' as never],
    });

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

    await assert.rejects(
      () => runtime.approveAndVerifyPatchBatch(batch.id, actor),
      /is not in the security allowlist/,
      'the approval is refused'
    );

    assert.equal(
      fs.readFileSync(target, 'utf8'),
      'ORIGINAL\n',
      'and the file is left as it was'
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/**
 * The names of the checks are known to the sandbox.
 *
 * The check of a name that is not on the allowlist throws — so the name
 * has to be checked before anything is written.
 */
test('The names of the checks are known to the sandbox', () => {
  const root = workspace();
  try {
    const runtime = new CodingAgentOrchestrator({ workspaceRoot: root });

    assert.equal(
      runtime.sandbox.isAllowlistedCheck('a-check-that-is-not-there'),
      false,
      'a name that is not there is not a check'
    );
    assert.equal(
      runtime.sandbox.isAllowlistedCheck('lint'),
      true,
      'and a name of the allowlist is a check'
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
