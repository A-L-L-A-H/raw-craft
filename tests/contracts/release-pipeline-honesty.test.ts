import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const AWAIT_SCRIPT = path.join(ROOT, '.github', 'scripts', 'release-await-ci.mjs');
const PROMOTE_WORKFLOW = path.join(ROOT, '.github', 'workflows', 'promote.yml');
const CI_WORKFLOW = path.join(ROOT, '.github', 'workflows', 'ci.yml');

/**
 * The pipeline of the release says what it does.
 *
 * Two lies were in it, and both of them were quiet.
 *
 * The first: a check that was SKIPPED was read as a check that passed.
 * So a gate that did not run — because the workflow of it was skipped,
 * or because a condition of it was not met — was counted as a green
 * gate, and the release went on. A gate that never ran is not a gate
 * that passed.
 *
 * The second: the branch of the development was brought up to date with
 * the branch of the release with the "ours" strategy of the merge. That
 * strategy records the other branch as a parent without touching a
 * single file. So a fix that was committed on the release branch and
 * never made it to the development branch was MARKED as merged — and it
 * was never on the development branch, and it was never in anything that
 * was released after it. The next release took the development branch
 * without the fix.
 */

/**
 * Runs the waiter of the gates with a fake `gh` that answers with the
 * check-runs it is given.
 *
 * The script is run for real — because the thing that is read is the
 * answer of the script, and not a copy of its logic.
 */
function runWaiter(checkRuns: unknown[]): { status: number; stdout: string; stderr: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-await-'));
  try {
    const bin = path.join(dir, 'gh');
    // The waiter asks for the check-runs with a query that shapes them
    // into lines of four values — so the fake answers in that shape.
    const lines = (checkRuns as Array<Record<string, unknown>>)
      .map(
        (run) =>
          [
            run.name,
            run.status,
            run.conclusion ?? '',
            run.started_at ?? '',
            String(run.id ?? ''),
          ].join('\t')
      )
      .join('\n');
    fs.writeFileSync(
      bin,
      `#!/usr/bin/env node\n` +
        `process.stdout.write(${JSON.stringify(lines)} + '\\n');\n` +
        `process.exit(0);\n`,
      { mode: 0o755 }
    );

    const result = spawnSync(
      process.execPath,
      [
        AWAIT_SCRIPT,
        '--sha',
        'deadbeef',
        '--repo',
        'A-L-L-A-H/raw-craft',
        '--checks',
        JSON.stringify(['verify']),
        '--timeout-seconds',
        '2',
        '--interval-seconds',
        '1',
      ],
      { encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH ?? ''}` } }
    );

    return {
      status: result.status ?? -1,
      stdout: result.stdout ?? '',
      stderr: result.stderr ?? '',
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('A gate that was skipped is not a gate that passed', () => {
  // A check that completed with the conclusion "skipped" — a gate that
  // did not run.
  const result = runWaiter([
    {
      name: 'verify',
      status: 'completed',
      conclusion: 'skipped',
      started_at: '2026-12-18T00:00:00Z',
      id: '1',
    },
  ]);

  assert.notEqual(
    result.status,
    0,
    'the waiter refuses a gate that was skipped — a gate that never ran holds nothing, and it is not a gate that passed'
  );
  assert.match(
    result.stderr,
    /skipped/i,
    'and it says which gate was skipped'
  );
});

test('A gate that was cancelled is not a gate that passed', { timeout: 60_000 }, () => {
  const result = runWaiter([
    {
      name: 'verify',
      status: 'completed',
      conclusion: 'cancelled',
      started_at: '2026-12-18T00:00:00Z',
      id: '1',
    },
  ]);

  assert.notEqual(result.status, 0, 'the waiter refuses a gate that was cancelled');
});

test('A gate that passed is a gate that passed', () => {
  const result = runWaiter([
    {
      name: 'verify',
      status: 'completed',
      conclusion: 'success',
      started_at: '2026-12-18T00:00:00Z',
      id: '1',
    },
  ]);

  assert.equal(result.status, 0, 'the waiter lets a gate that passed through');
});

test('The waiter waits for a gate that has no answer yet', { timeout: 60_000 }, () => {
  // The conclusion is empty while the gate is still going — so it is
  // "in progress", and not a failure.
  const result = runWaiter([
    {
      name: 'verify',
      status: 'in_progress',
      conclusion: '',
      started_at: '2026-12-18T00:00:00Z',
      id: '1',
    },
  ]);

  assert.notEqual(result.status, 0, 'the waiter does not let a gate that is still going through');
  assert.match(result.stderr, /Timed out|pending/i, 'and it says it is still pending');
});

test('The branch of the development takes the content of the branch of the release', () => {
  const workflow = fs.readFileSync(PROMOTE_WORKFLOW, 'utf8');

  // The merge that brings the development branch up to date must carry
  // the CONTENT of the other branch.
  //
  // The "ours" strategy of the merge records the other branch as a
  // parent of this one WITHOUT touching a single file. So a fix that
  // was committed on the branch of the release and never made it to the
  // branch of the development was marked as merged — and it was never
  // in the branch of the development, so it was never in anything that
  // was released after it.
  const oursMerges = [...workflow.matchAll(/git merge -s ours[^\n]*/g)].map((m) => m[0]);

  assert.deepEqual(
    oursMerges,
    [],
    `the development branch must take the CONTENT of the branch of the release — a merge that keeps its own files marks the other branch as merged without its content: ${oursMerges.join(' | ')}`
  );
});

test('A merge that keeps its own files loses the fix of the other branch', () => {
  // The behaviour of the merge — shown, and not only read.
  //
  // The strategy is read out of the workflow of the promotion — so the
  // merge that is run here is the merge the pipeline runs. A gate that
  // merges with its own strategy proves nothing about the pipeline.
  const workflow = fs.readFileSync(PROMOTE_WORKFLOW, 'utf8');
  const mergeCommand = /git merge((?: [^\n\\]*?)?) "\$EXPECTED_MAIN_SHA"/.exec(workflow);
  assert.ok(
    mergeCommand,
    'the workflow of the promotion merges the branch of the release into the branch of the development'
  );

  // The flags of the merge — and the strategy, when there is one.
  const flags = (mergeCommand[1] ?? '')
    .split(/\s+/)
    .map((flag) => flag.trim())
    .filter(Boolean);
  const strategyIndex = flags.indexOf('-s');
  const strategy = strategyIndex >= 0 ? flags[strategyIndex + 1] : null;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-merge-'));
  try {
    const git = (...args: string[]) =>
      spawnSync('git', args, { cwd: dir, encoding: 'utf8' });

    git('init', '-q', '-b', 'main', '.');
    git('config', 'user.email', 'gate@craft.dev');
    git('config', 'user.name', 'gate');
    fs.writeFileSync(path.join(dir, 'shared.txt'), 'base\n');
    git('add', '-A');
    git('commit', '-qm', 'base');

    // The branch of the development has a commit of its own.
    git('checkout', '-qb', 'dev');
    fs.writeFileSync(path.join(dir, 'the-work.txt'), 'the work of the development branch\n');
    git('add', '-A');
    git('commit', '-qm', 'feat: the work of the development branch');

    // The branch of the release gets a fix.
    git('checkout', '-q', 'main');
    fs.writeFileSync(path.join(dir, 'the-fix.txt'), 'THE FIX\n');
    git('add', '-A');
    git('commit', '-qm', 'fix: the fix that is committed on the release branch');

    // The branch of the development is brought up to date with it —
    // with the very merge the pipeline runs.
    git('checkout', '-q', 'dev');
    const merge = git(
      'merge',
      ...(strategy ? ['-s', strategy] : []),
      '--no-edit',
      '-m',
      'chore(sync): merge main into dev',
      'main'
    );

    assert.equal(
      merge.status,
      0,
      `the merge of the release branch into the development branch goes through: ${merge.stderr}`
    );

    assert.ok(
      fs.existsSync(path.join(dir, 'the-fix.txt')),
      'the fix of the release branch is on the development branch — it is only in a release if it is on the branch that is released'
    );
    assert.ok(
      fs.existsSync(path.join(dir, 'the-work.txt')),
      'and the work of the development branch is still there'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('The branch of the development is brought up to date with a merge that carries the content', () => {
  const workflow = fs.readFileSync(PROMOTE_WORKFLOW, 'utf8');

  // So the merge that brings the development branch up to date is a
  // merge that keeps the content of the other branch — and a conflict
  // stops it, and not a silent overwrite.
  const merges = [...workflow.matchAll(/git merge[^\n]*/g)].map((m) => m[0]);

  assert.ok(
    merges.length > 0,
    'the workflow brings the branch of the development up to date somehow'
  );
  for (const merge of merges) {
    assert.doesNotMatch(
      merge,
      /-s ours/,
      `the merge carries the content of the other branch: ${merge}`
    );
  }
});

test('Every gate of the release is a gate that runs', () => {
  const workflow = fs.readFileSync(CI_WORKFLOW, 'utf8');
  const promote = fs.readFileSync(PROMOTE_WORKFLOW, 'utf8');

  // The gates the release waits for are named in the workflow of the
  // promotion — and each of them has to be a job of the pipeline that
  // runs.
  const match = /--checks '(\[[^\]]*\])'/.exec(promote);
  assert.ok(match, 'the promotion names the gates it waits for');
  const required = JSON.parse(match[1]) as string[];

  assert.ok(required.length >= 5, 'the release waits for more than one gate');

  for (const name of required) {
    assert.match(
      workflow,
      new RegExp(`name:\\s*${name}\\b`),
      `the gate ${name} is a job of the pipeline that runs`
    );
  }
});

test('A gate that is held for approval is not a gate that passed', { timeout: 60_000 }, () => {
  const result = runWaiter([
    {
      name: 'verify',
      status: 'completed',
      conclusion: 'action_required',
      started_at: '2026-12-18T00:00:00Z',
      id: '1',
    },
  ]);

  assert.notEqual(
    result.status,
    0,
    'the waiter refuses a gate that is held for approval — it never ran'
  );
});
