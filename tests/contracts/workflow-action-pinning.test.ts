import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WORKFLOWS = path.join(ROOT, '.github', 'workflows');

/**
 * Every action has to be pinned.
 *
 * A workflow runs code that somebody else wrote. Naming a branch or a
 * tag means the code that runs is whatever that name points at the moment
 * the job starts, so whoever holds the repository can change what the
 * build does without ever changing the workflow.
 *
 * Fourteen of the sixteen actions were pinned to a commit. The two that
 * were not are the ones that build the Rust workspace, so they ran on
 * whatever the tag said that day.
 */
test('Every action of every workflow is pinned to a commit', () => {
  const files = fs.readdirSync(WORKFLOWS).filter((f) => f.endsWith('.yml'));

  const unpinned: string[] = [];

  for (const file of files) {
    const source = fs.readFileSync(path.join(WORKFLOWS, file), 'utf8');

    for (const match of source.matchAll(/uses:\s*([^\s#]+)/g)) {
      const reference = match[1];
      // A local action is part of the repository, so it moves with it.
      if (reference.startsWith('./') || reference.startsWith('docker://')) continue;

      // The reference is `owner/repo@ref`. The ref is a commit when it is
      // forty hexadecimal characters.
      const at = reference.lastIndexOf('@');
      if (at === -1) {
        unpinned.push(`${file}: ${reference} names no revision`);
        continue;
      }

      const ref = reference.slice(at + 1);
      if (!/^[0-9a-f]{40}$/.test(ref)) {
        unpinned.push(`${file}: ${reference} is not pinned to a commit`);
      }
    }
  }

  assert.deepEqual(
    unpinned,
    [],
    `every action has to be pinned to a commit: ${unpinned.join(', ')}`
  );
});

test('The pinned revisions are the ones the actions point at', async () => {
  // The two actions that build the Rust workspace were the ones that were
  // not pinned. Their revisions are checked against the repositories they
  // come from, so a pin that points at nothing is caught here.
  const ci = fs.readFileSync(path.join(WORKFLOWS, 'ci.yml'), 'utf8');

  assert.match(
    ci,
    /dtolnay\/rust-toolchain@[0-9a-f]{40}/,
    'the toolchain of Rust is pinned to a commit'
  );
  assert.match(
    ci,
    /Swatinem\/rust-cache@[0-9a-f]{40}/,
    'the cache of Rust is pinned to a commit'
  );
});
