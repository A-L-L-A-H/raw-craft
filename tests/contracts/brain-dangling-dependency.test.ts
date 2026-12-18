import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildBrainIndex } from '../../packages/brain-engine/src/index.ts';
import { runCraftDoctor } from '../../tooling/craft-doctor.ts';

/**
 * A dependency that points at a task the brain does not hold is
 * reported.
 *
 * The edge was kept, and the task that carried it was never ready —
 * because the task it waits for is never done, since it does not exist.
 * So one wrong name in the front of a task silently removed a task
 * from the ready queue, and NOTHING said so. No error, no warning, and
 * the gate of the brain said PASS.
 *
 * So the dangling dependency is reported — by the engine that compiles
 * the graph, and by the gate of the brain that reads it.
 */

/** A workspace of its own, so the real brain of the repository is never touched. */
function makeWorkspace(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'craft-brain-dangling-'));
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

/**
 * The engine reports the dependency that points at a task that is not
 * there.
 *
 * The graph is RUN — the task is written with the wrong name, and the
 * brain is compiled. The dangling dependency has to be named.
 */
test('A dependency on a task that does not exist is reported', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const tasksDir = path.join(brainDir, 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    writeTask(tasksDir, 'TASK-001', { dependsOn: '[TASK-999]' });

    const { graph } = buildBrainIndex(brainDir);

    assert.equal(
      graph.danglingDependencies.length,
      1,
      'the graph names the dependency that points at a task that is not there'
    );
    assert.deepEqual(
      graph.danglingDependencies[0],
      { from: 'TASK-001', to: 'TASK-999' },
      'and it names both the task that waits and the task that is not there'
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The task that waits for a task that is not there is not ready — and
 * the graph says why.
 *
 * The silent part of the defect was that the task simply never showed
 * up in the queue. So the gate holds both: the task is not ready, and
 * the reason it is not ready is named.
 */
test('The task that waits for a task that is not there is not ready, and the graph says why', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const tasksDir = path.join(brainDir, 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    writeTask(tasksDir, 'TASK-001', { dependsOn: '[TASK-999]' });

    const { graph } = buildBrainIndex(brainDir);

    assert.deepEqual(
      graph.readyQueue,
      [],
      'the task is not in the ready queue'
    );
    assert.ok(
      graph.danglingDependencies.some(
        (d) => d.from === 'TASK-001' && d.to === 'TASK-999'
      ),
      'and the reason it is not ready is named'
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * A dependency that points at a task that IS there is not reported.
 *
 * The gate has to tell a dangling dependency from a real one — or it
 * would cry wolf, and the crying wolf is ignored.
 */
test('A dependency on a task that exists is not reported', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const tasksDir = path.join(brainDir, 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    writeTask(tasksDir, 'TASK-001', { status: 'done' });
    writeTask(tasksDir, 'TASK-002', { dependsOn: '[TASK-001]' });

    const { graph } = buildBrainIndex(brainDir);

    assert.deepEqual(
      graph.danglingDependencies,
      [],
      'there is no dangling dependency when every dependency points at a task that exists'
    );
    assert.deepEqual(
      graph.readyQueue,
      ['TASK-002'],
      'and the task that waits for a task that is done is ready'
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * Every dangling dependency of the brain is named — not only the first.
 */
test('Every dangling dependency is named', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const tasksDir = path.join(brainDir, 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    writeTask(tasksDir, 'TASK-001', { dependsOn: '[TASK-998]' });
    writeTask(tasksDir, 'TASK-002', { dependsOn: '[TASK-997]' });
    writeTask(tasksDir, 'TASK-003', { dependsOn: '[TASK-996, TASK-998]' });

    const { graph } = buildBrainIndex(brainDir);

    const named = graph.danglingDependencies
      .map((d) => `${d.from}->${d.to}`)
      .sort();
    assert.deepEqual(
      named,
      [
        'TASK-001->TASK-998',
        'TASK-002->TASK-997',
        'TASK-003->TASK-996',
        'TASK-003->TASK-998',
      ],
      'every dependency that points at a task that is not there is named'
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The gate of the brain FAILS when the graph holds a dangling
 * dependency.
 *
 * The gate of the brain reads the graph — so a brain with a dangling
 * dependency has to be a FAIL, and not a PASS. The gate is RUN here.
 */
test('The gate of the brain fails when the graph holds a dangling dependency', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const tasksDir = path.join(brainDir, 'tasks');
    fs.mkdirSync(tasksDir, { recursive: true });

    writeTask(tasksDir, 'TASK-001', { dependsOn: '[TASK-999]' });

    // The compiled index is written, so that the gate reaches the graph
    // and not only the index.
    const { index } = buildBrainIndex(brainDir);
    fs.writeFileSync(
      path.join(brainDir, 'index.json'),
      `${JSON.stringify(index, null, 2)}\n`,
      'utf8'
    );

    const report = runCraftDoctor({ rootDir: workspace });
    const check = report.checks.find((c) => c.id === 'brain-dag');

    assert.equal(
      check?.status,
      'fail',
      `the gate of the brain FAILS a brain with a dangling dependency: ${check?.summary ?? 'no check'}`
    );
    assert.match(
      check?.summary ?? '',
      /TASK-999/,
      `the summary names the task that is not there: ${check?.summary ?? 'no check'}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The brain of the repository holds no dangling dependency.
 *
 * So the real brain is a whole one — and the gate of the brain passes
 * for the reason it should, and not because the check is blind.
 */
test('The brain of the repository holds no dangling dependency', () => {
  const brainDir = path.join(
    path.resolve(import.meta.dirname, '..', '..'),
    'brain'
  );
  const { graph } = buildBrainIndex(brainDir);

  assert.deepEqual(
    graph.danglingDependencies,
    [],
    `the brain of the repository holds no dangling dependency: ${graph.danglingDependencies
      .map((d) => `${d.from} -> ${d.to}`)
      .join(', ')}`
  );
});
