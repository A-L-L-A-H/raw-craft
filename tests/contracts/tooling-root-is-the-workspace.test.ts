import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The tools of the workspace write to the workspace.
 *
 * The tools took the folder the command was run from as the root of the
 * workspace. So a command that was run from a subfolder wrote its
 * output into that subfolder — the contracts of the workspace were
 * written into `packages/contracts/`, and the bundles of the Go planes
 * were written into `packages/crates/`, a folder that was never in the
 * workspace at all.
 *
 * And the check of the drift looked for the contracts in that same
 * folder — so it reported a workspace that was whole as one that was.
 *
 * So the tools are run FROM a subfolder here, and everything they write
 * must land in the workspace — and not in the subfolder.
 */

test('The contracts of the workspace are written to the workspace', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-toolroot-'));
  const subfolder = path.join(dir, 'packages', 'somewhere');
  fs.mkdirSync(subfolder, { recursive: true });

  try {
    const result = spawnSync(
      'npx',
      ['tsx', path.join(ROOT, 'tooling', 'sync-contracts.ts'), '--check'],
      {
        cwd: subfolder,
        encoding: 'utf8',
        timeout: 240_000,
        env: { ...process.env, TSX_TSCONFIG_PATH: path.join(ROOT, 'tsconfig.json') },
      }
    );

    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;

    // The tool RAN — it did not fall over because of the folder it was
    // run from. The modules of the workspace are resolved from the
    // workspace, and not from the folder of the command.
    assert.equal(
      result.status,
      0,
      `the check runs to the end when it is run from a subfolder: ${output}`
    );

    // The check looked in the workspace — so it found the contracts of
    // the workspace there, and it did not say that they are missing.
    //
    // It looked in the subfolder once — and it found nothing there, and
    // it reported every contract of the workspace as missing, and it
    // said the workspace was broken when it was whole.
    assert.doesNotMatch(
      output,
      /the contract is missing/,
      `the check looked for the contracts of the workspace in the workspace: ${output}`
    );
    assert.doesNotMatch(
      output,
      /the copy of the contract is missing/,
      `and for the bundles that embed them: ${output}`
    );

    assert.ok(
      fs.existsSync(path.join(ROOT, 'contracts', 'models.json')),
      'the contracts of the workspace are where they belong'
    );
    assert.equal(
      fs.existsSync(path.join(dir, 'packages', 'contracts')),
      false,
      'and not in the folder the command was run from'
    );
    assert.equal(
      fs.existsSync(path.join(dir, 'packages', 'crates')),
      false,
      'and the bundles of the Go planes are not in the folder the command was run from either'
    );

    // The check itself still works — it looks in the workspace.
    assert.notEqual(
      result.status,
      null,
      `the check runs: ${result.stderr ?? ''}`
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('The graph of the workspace is written to the workspace', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-graphroot-'));
  const subfolder = path.join(dir, 'packages', 'somewhere');
  fs.mkdirSync(subfolder, { recursive: true });

  try {
    const result = spawnSync('npx', ['tsx', path.join(ROOT, 'tooling', 'graph-index.ts')], {
      cwd: subfolder,
      encoding: 'utf8',
      timeout: 240_000,
    });

    assert.equal(
      fs.existsSync(path.join(dir, 'packages', 'brain')),
      false,
      'the graph of the workspace is not written into the folder the command was run from'
    );
    assert.equal(
      fs.existsSync(path.join(ROOT, 'brain', 'knowledge-graph.json')),
      true,
      'and it is in the workspace'
    );
    assert.notEqual(result.status, null, `the indexer runs: ${result.stderr ?? ''}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('The doctor of the workspace looks at the workspace', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-doctorroot-'));
  const subfolder = path.join(dir, 'packages', 'somewhere');
  fs.mkdirSync(subfolder, { recursive: true });

  try {
    const result = spawnSync('npx', ['tsx', path.join(ROOT, 'tooling', 'craft-doctor.ts')], {
      cwd: subfolder,
      encoding: 'utf8',
      timeout: 240_000,
    });

    // The doctor of a folder that is not the workspace finds nothing —
    // so it says nothing about the workspace. The report of the doctor
    // must name the checks it actually ran.
    assert.notEqual(result.status, null, `the doctor runs: ${result.stderr ?? ''}`);
    assert.match(
      result.stdout,
      /Workspace Aliases/i,
      'the doctor looked at the workspace — the folder the command was run from holds no aliases of the workspace'
    );
    assert.match(
      result.stdout,
      /Layer Boundaries/i,
      'and it looked at the layers of the workspace'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('The tools of the workspace name the workspace, and not the folder they were run from', () => {
  // The rule of the tools is one rule — so it is checked in one place.
  for (const tool of [
    'tooling/sync-contracts.ts',
    'tooling/boundary-check.ts',
    'tooling/brain-index.ts',
    'tooling/craft-doctor.ts',
    'tooling/graph-index.ts',
  ]) {
    const source = fs.readFileSync(path.join(ROOT, tool), 'utf8');

    assert.doesNotMatch(
      source,
      /process\.cwd\(\)/,
      `${tool} must not take the folder the command was run from as the root of the workspace — that folder is not the workspace`
    );
  }
});
