import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildBrainIndex,
  computeBrainIndexChecksum,
  type BrainIndexDocument,
} from '../../packages/brain-engine/src/index.ts';
import { runCraftDoctor } from '../../tooling/craft-doctor.ts';

/**
 * The digest of the index has to cover the whole RECORD of a task.
 *
 * The digest was made of the id and the digest of the CONTENT of every
 * task — so it was a digest of the FILES of the brain, and not of the
 * record the index holds. So a record that was edited — a status that
 * was stale, a dependency that was wrong, a title that was not the one
 * of the file — carried the digest of the fresh index, and every gate
 * that compared the digest said that everything was in place.
 *
 * So the digest is made of the record, and it can be recomputed from
 * the record alone. That is checked here by RUNNING it: the record is
 * edited — nothing else — and the digest has to move.
 */

/** A workspace of its own, so the real brain of the repository is never touched. */
function makeWorkspace(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'craft-brain-checksum-'));
}

/** A task file, written as the engine writes it. */
function writeTask(
  dir: string,
  id: string,
  overrides: Record<string, string> = {}
): string {
  const fields: Record<string, string> = {
    id,
    title: `The task ${id}`,
    status: 'ready',
    priority: 'P1',
    domain: 'platform',
    worldSlug: 'mission-yard',
    owner: 'coding-agent',
    dependsOn: '[]',
    tags: '[]',
    filesTouched: '[]',
    hlc: '1797063000000#0001@coding-agent',
    updatedAt: '2026-12-12T00:00:00Z',
    ...overrides,
  };
  const front = Object.entries(fields)
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n');
  const file = path.join(dir, `${id}.md`);
  fs.writeFileSync(file, `---\n${front}\n---\n\nThe body of ${id}.\n`, 'utf8');
  return file;
}

/** The digest of a record, recomputed from the record alone. */
function digestOf(index: BrainIndexDocument): string {
  return computeBrainIndexChecksum({
    tasks: index.tasks,
    decisions: index.decisions,
    contextPacks: index.contextPacks,
  });
}

/**
 * The digest of the index IS the digest of the record it holds.
 *
 * So a record that was edited cannot carry the digest of the fresh
 * index — the digest has to be recomputed, and the recomputation has to
 * give the same answer.
 */
test('The digest of the index is the digest of the record it holds', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const tasksDir = path.join(brainDir, 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    writeTask(tasksDir, 'TASK-001');

    const { index } = buildBrainIndex(brainDir);

    assert.equal(
      digestOf(index),
      index.checksum,
      'the digest of the index is recomputable from the record alone'
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * Changing ONLY a metadata field of the record changes the digest.
 *
 * The content of the file is not touched — only the field of the
 * compiled record. So the digest has to move, or the field is not
 * covered by it.
 */
test('Changing only a metadata field of the record changes the digest', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const tasksDir = path.join(brainDir, 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    writeTask(tasksDir, 'TASK-001');

    const { index } = buildBrainIndex(brainDir);
    const before = index.checksum;

    // One field of the RECORD is changed — and nothing else. The content
    // of the file, and with it the digest of the content, is the same.
    const fields: Array<{ name: string; value: unknown }> = [
      { name: 'title', value: 'A different title' },
      { name: 'status', value: 'done' },
      { name: 'priority', value: 'P0' },
      { name: 'domain', value: 'rust-compute' },
      { name: 'worldSlug', value: 'crew-district' },
      { name: 'owner', value: 'platform-team' },
      { name: 'dependsOn', value: ['TASK-002'] },
      { name: 'tags', value: ['alpha', 'beta'] },
      { name: 'filesTouched', value: ['packages/brain-engine/src/index.ts'] },
      { name: 'hlc', value: '1797063000001#0002@coding-agent' },
      { name: 'updatedAt', value: '2026-12-13T00:00:00Z' },
      { name: 'bodySummary', value: 'A summary that says something else.' },
      { name: 'filePath', value: 'tasks/RENAMED.md' },
    ];

    for (const field of fields) {
      const edited = JSON.parse(JSON.stringify(index)) as BrainIndexDocument;
      (edited.tasks[0] as unknown as Record<string, unknown>)[field.name] =
        field.value;

      const after = digestOf(edited);
      assert.notEqual(
        after,
        before,
        `the digest moved when the field ${field.name} of the record changed`
      );

      // And the field that was not changed still gives the same digest.
      const untouched = JSON.parse(JSON.stringify(index)) as BrainIndexDocument;
      assert.equal(
        digestOf(untouched),
        before,
        'the digest of a record that was not changed did not move'
      );
    }
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The gate of the brain FAILS when the index holds a stale status.
 *
 * The gate compared the digest alone — and the digest did not cover the
 * record. So an index that said a done task was ready was reported as
 * fresh, and the gate of the brain said PASS.
 *
 * So the gate is RUN here, against a workspace whose index has been
 * made stale — and it has to say that it is not fresh.
 */
test('The gate of the brain fails when the index holds a stale status', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const tasksDir = path.join(brainDir, 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    // A task that is DONE on the disk.
    writeTask(tasksDir, 'TASK-001', { status: 'done' });

    // The index as it was compiled — so it is fresh to begin with.
    const { index } = buildBrainIndex(brainDir);
    fs.writeFileSync(
      path.join(brainDir, 'index.json'),
      `${JSON.stringify(index, null, 2)}\n`,
      'utf8'
    );

    // The gate of the brain is asked about a workspace that is whole.
    const fresh = runCraftDoctor({ rootDir: workspace });
    const freshCheck = fresh.checks.find((c) => c.id === 'brain-dag');
    assert.equal(
      freshCheck?.status,
      'pass',
      `the gate of the brain passes a fresh index: ${freshCheck?.summary ?? 'no check'}`
    );

    // Now the task on the disk becomes READY — and the index on the disk
    // still says it is DONE. The index is stale, and the metadata of the
    // task is what drifted.
    writeTask(tasksDir, 'TASK-001', { status: 'ready' });

    const stale = runCraftDoctor({ rootDir: workspace });
    const staleCheck = stale.checks.find((c) => c.id === 'brain-dag');

    assert.equal(
      staleCheck?.status,
      'fail',
      `the gate of the brain FAILS a stale index: ${staleCheck?.summary ?? 'no check'}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The gate of the brain FAILS when the index holds a stale dependency.
 *
 * The dependency is a field of the record — and it was not covered by
 * the digest the gate compared. So an index that pointed at the wrong
 * task was reported as fresh.
 */
test('The gate of the brain fails when the index holds a stale dependency', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const tasksDir = path.join(brainDir, 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    writeTask(tasksDir, 'TASK-001', { status: 'done' });
    writeTask(tasksDir, 'TASK-002', { status: 'done', dependsOn: '[TASK-001]' });

    const { index } = buildBrainIndex(brainDir);
    fs.writeFileSync(
      path.join(brainDir, 'index.json'),
      `${JSON.stringify(index, null, 2)}\n`,
      'utf8'
    );

    // The dependency changes on the disk, and the index still holds the
    // old one.
    writeTask(tasksDir, 'TASK-002', { status: 'done', dependsOn: '[]' });

    const report = runCraftDoctor({ rootDir: workspace });
    const check = report.checks.find((c) => c.id === 'brain-dag');

    assert.equal(
      check?.status,
      'fail',
      `the gate of the brain FAILS a stale index: ${check?.summary ?? 'no check'}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The gate of the brain FAILS when the record of the index was edited.
 *
 * This is the defect itself: the index on the disk holds a record that
 * was edited by hand — the status says `ready` and the task on the
 * disk is `done` — and the digest of the index is the digest of the
 * fresh index. So the gate that compared the digest said PASS.
 *
 * So the gate is RUN here against that index, and it has to refuse it.
 */
test('The gate of the brain fails when the record of the index was edited', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const tasksDir = path.join(brainDir, 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    writeTask(tasksDir, 'TASK-001', { status: 'done' });

    const { index } = buildBrainIndex(brainDir);

    // The record of the compiled index is edited — and the digest of the
    // index is left exactly as it was.
    const edited = JSON.parse(JSON.stringify(index)) as BrainIndexDocument;
    (edited.tasks[0] as unknown as Record<string, unknown>).status = 'ready';
    assert.equal(
      edited.checksum,
      index.checksum,
      'the edited index still carries the digest of the fresh index'
    );
    fs.writeFileSync(
      path.join(brainDir, 'index.json'),
      `${JSON.stringify(edited, null, 2)}\n`,
      'utf8'
    );

    const report = runCraftDoctor({ rootDir: workspace });
    const check = report.checks.find((c) => c.id === 'brain-dag');

    assert.equal(
      check?.status,
      'fail',
      `the gate of the brain FAILS an index whose record was edited: ${check?.summary ?? 'no check'}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The gate of the brain compares the whole file and not the digest alone.
 *
 * The digest was the only thing the gate compared — so a file that was
 * rewritten in another shape, but that carried the digest of the fresh
 * index, was reported as fresh. The gate is RUN here against such a
 * file, and it has to refuse it.
 */
test('The gate of the brain compares the whole file and not the digest alone', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const tasksDir = path.join(brainDir, 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    writeTask(tasksDir, 'TASK-001');

    const { index } = buildBrainIndex(brainDir);
    const indexPath = path.join(brainDir, 'index.json');
    fs.writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`, 'utf8');

    // The digest of the index is the digest of the fresh index — but the
    // FILE was rewritten in another shape. The gate compares the file,
    // so it has to notice.
    fs.writeFileSync(indexPath, `${JSON.stringify(index, null, 4)}\n`, 'utf8');

    const report = runCraftDoctor({ rootDir: workspace });
    const check = report.checks.find((c) => c.id === 'brain-dag');
    assert.equal(
      check?.status,
      'fail',
      `the gate of the brain FAILS an index that was rewritten in another shape: ${check?.summary ?? 'no check'}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});
