import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CodingToolSandbox } from '../../apps/coding-agent/ts-cli/src/toolSandbox.ts';
import {
  evaluatePatchPolicy,
  DEFAULT_POLICY_GUARD_CONFIG,
} from '../../apps/coding-agent/ts-cli/src/policyGuard.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const STORE = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'forgeStore.ts');

function workspace(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'craft-sandbox-'));
}

/**
 * A symlink that points out of the workspace is refused.
 *
 * A symlink whose target does not exist yet could not be resolved — so
 * it was taken as it was, and a write through it landed wherever the
 * link pointed. So a staged patch could write outside the workspace.
 */
test('A symlink that points out of the workspace is refused', () => {
  const root = workspace();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-outside-'));

  try {
    // The target of the link does not exist yet.
    const planted = path.join(outside, 'planted.txt');
    fs.symlinkSync(planted, path.join(root, 'link.txt'));

    const sandbox = new CodingToolSandbox(root);

    assert.throws(
      () => sandbox.resolveSafePath('link.txt'),
      /symlink to .* outside the workspace root/,
      'the link is refused'
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

/**
 * A symlink of a folder that points out of the workspace is refused.
 *
 * The link was checked at the leaf — but a path whose folder is a link
 * that points out of the workspace never reaches the leaf. So the file
 * under it was outside the workspace, and the guard of the workspace let
 * it through.
 */
test('A symlink of a folder that points out of the workspace is refused', () => {
  const root = workspace();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-outside-'));

  try {
    // A real file outside the workspace.
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'SECRET\n', 'utf8');
    // A link inside the workspace that points to the folder outside it.
    fs.symlinkSync(outside, path.join(root, 'escape'), 'dir');

    const sandbox = new CodingToolSandbox(root);

    for (const target of ['escape/secret.txt', 'escape']) {
      assert.throws(
        () => sandbox.resolveSafePath(target),
        /resolves outside the workspace root|symlink to .* outside the workspace root/,
        `${target} is refused — it is outside the workspace`
      );
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

/**
 * A symlink that stays inside the workspace is allowed.
 *
 * The guard is about the workspace and not about the symlink — so a
 * symlink of the workspace is still a path of the workspace.
 */
test('A symlink that stays inside the workspace is allowed', () => {
  const root = workspace();

  try {
    fs.mkdirSync(path.join(root, 'real'), { recursive: true });
    fs.writeFileSync(path.join(root, 'real', 'file.txt'), 'HELLO', 'utf8');
    fs.symlinkSync(path.join(root, 'real', 'file.txt'), path.join(root, 'link.txt'));

    const sandbox = new CodingToolSandbox(root);
    const resolved = sandbox.resolveSafePath('link.txt');
    assert.equal(resolved.relPath, 'link.txt', 'the link is allowed');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/**
 * The ceiling of the policy can be reached.
 *
 * The count of the change was taken from the preview — and the preview
 * is cut short at eighty lines. So the count never went past eighty,
 * and the ceiling could never be reached: a change of any size was
 * approved, and the person who reviewed it was shown a preview that hid
 * the rest of the change.
 */
test('The ceiling of the policy can be reached', () => {
  const evaluation = evaluatePatchPolicy(DEFAULT_POLICY_GUARD_CONFIG, {
    filePath: 'src/file.ts',
    unifiedDiff:
      '--- a/src/file.ts\n+++ b/src/file.ts\n... (diff truncated at 80 changed lines)',
    // The count of the change, and not the count of the preview.
    diffLineCount: 5000,
    actorRole: 'Admin',
    requireRole: true,
  });

  assert.equal(evaluation.allowed, false, 'the change is refused');
  assert.ok(
    evaluation.violations.some((violation) =>
      violation.includes('exceeds maxDiffLinesPerPatch')
    ),
    `the ceiling is named in the reason: ${evaluation.violations.join(' | ')}`
  );
});

/**
 * The types of the contract are protected.
 *
 * The rules of the guard protected the folder of the contract but not
 * the package of the types — and the types are the contract, because
 * the planes of Rust and of Go are made from them.
 */
test('The types of the contract are protected', () => {
  for (const glob of ['packages/contracts/**', 'packages/sdk/src/**', 'crates/**']) {
    assert.ok(
      DEFAULT_POLICY_GUARD_CONFIG.adminOnlyWriteGlobs.includes(glob),
      `the rule of '${glob}' is there`
    );
  }
});

/**
 * The rules of the guard are not taken away by a policy that is saved.
 *
 * They used to be replaced by whatever was saved — so a policy with no
 * protected paths and no paths that need an administrator could be
 * installed, and the guard was disarmed for the whole workspace.
 */
test('The rules of the guard are not taken away by a policy that is saved', () => {
  const source = fs.readFileSync(STORE, 'utf8');

  assert.match(
    source,
    /DEFAULT_POLICY_GUARD_CONFIG\.protectedReadOnlyGlobs/,
    'the protected paths of the default are kept'
  );
  assert.match(
    source,
    /DEFAULT_POLICY_GUARD_CONFIG\.adminOnlyWriteGlobs/,
    'and so are the paths that need an administrator'
  );
});
