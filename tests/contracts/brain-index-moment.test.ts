import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildBrainIndex } from '../../packages/brain-engine/src/index.ts';

/**
 * The index reports the newest moment of the tasks it holds.
 *
 * The moments were compared as text. A moment that carries its
 * milliseconds is newer than one that does not — but it is shorter as
 * text, so the text said the older moment was the newer one. So the
 * index reported a moment that was older than the task it was derived
 * from.
 */
test('The index reports the newest moment of the tasks it holds', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-brain-moment-'));
  try {
    fs.mkdirSync(path.join(dir, 'tasks'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'tasks', 'TASK-A.md'),
      '---\nid: TASK-A\ntitle: A\nstatus: ready\npriority: P1\nupdatedAt: 2026-12-12T00:00:00.500Z\n---\n\nbody a\n'
    );
    fs.writeFileSync(
      path.join(dir, 'tasks', 'TASK-B.md'),
      '---\nid: TASK-B\ntitle: B\nstatus: ready\npriority: P1\nupdatedAt: 2026-12-12T00:00:00Z\n---\n\nbody b\n'
    );

    const { index } = buildBrainIndex(dir);

    assert.equal(
      new Date(index.generatedAt).getTime(),
      new Date('2026-12-12T00:00:00.500Z').getTime(),
      'the index reports the newest moment of the tasks'
    );
    assert.ok(
      index.tasks.every(
        (task) =>
          new Date(index.generatedAt).getTime() >= new Date(task.updatedAt).getTime()
      ),
      'and it is not older than any of them'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * The index reports the same thing every time.
 *
 * The gate of the brain compares the compiled files byte for byte, so a
 * stamp that moved with the clock would fail the gate on every run — and
 * a stamp that moved with the shape of the text would fail it the moment
 * a task carried its milliseconds.
 */
test('The index reports the same thing every time', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-brain-stable-'));
  try {
    fs.mkdirSync(path.join(dir, 'tasks'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'tasks', 'TASK-A.md'),
      '---\nid: TASK-A\ntitle: A\nstatus: ready\npriority: P1\nupdatedAt: 2026-12-12T00:00:00.500Z\n---\n\nbody a\n'
    );

    const first = buildBrainIndex(dir);
    const second = buildBrainIndex(dir);

    assert.equal(
      first.index.generatedAt,
      second.index.generatedAt,
      'the moment of the index does not move'
    );
    assert.equal(
      first.index.checksum,
      second.index.checksum,
      'and neither does the digest of the index'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
