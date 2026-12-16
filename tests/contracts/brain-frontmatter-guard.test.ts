import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { upsertBrainTaskMarkdown } from '../../packages/brain-engine/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ENGINE = path.join(ROOT, 'packages', 'brain-engine', 'src', 'index.ts');

/**
 * A field of a task cannot write a field of its own.
 *
 * The title was flattened — but the other fields were not. So a field
 * that carried a line break carried a field of its own into the front of
 * the file: an owner of "agent\nstatus: done" wrote a task that was read
 * back as done. So a caller could write a field that was not asked for,
 * and the file said it.
 */
test('A field of a task cannot write a field of its own', () => {
  const brainDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-brain-'));
  try {
    fs.mkdirSync(path.join(brainDir, 'tasks'), { recursive: true });

    const saved = upsertBrainTaskMarkdown(brainDir, {
      id: 'TASK-INJECT',
      title: 'A task',
      status: 'backlog',
      priority: 'P2',
      domain: 'platform',
      worldSlug: 'mission-yard',
      // A field that carries a line break and a field of its own.
      owner: 'agent\nstatus: done',
      dependsOn: [],
      tags: [],
    });

    const file = fs.readFileSync(
      path.join(brainDir, 'tasks', 'TASK-INJECT.md'),
      'utf8'
    );
    const frontmatter = file.split(/^---$/m)[1] ?? '';

    // The front of the file holds the fields it declares, and nothing
    // else — so the injected field is not a field of its own.
    const keys = frontmatter
      .split('\n')
      .map((line) => line.split(':')[0]?.trim())
      .filter(Boolean);
    assert.deepEqual(
      keys,
      [
        'id',
        'title',
        'status',
        'priority',
        'domain',
        'worldSlug',
        'owner',
        'dependsOn',
        'tags',
        'updatedAt',
      ],
      `the front of the file holds the fields it declares: ${keys.join(', ')}`
    );

    // And the task is read back as it was written.
    assert.equal(saved.task.status, 'backlog', 'the status of the task was not overwritten');
    assert.equal(
      saved.task.owner,
      'agent status: done',
      `the owner is one value: ${saved.task.owner}`
    );
  } finally {
    fs.rmSync(brainDir, { recursive: true, force: true });
  }
});

/**
 * Every field of the front of the file is flattened.
 *
 * So a field that is added later holds to the same rule.
 */
test('Every field of the front of the file is flattened', () => {
  const source = fs.readFileSync(ENGINE, 'utf8');

  assert.match(
    source,
    /function frontmatterValue\(raw: string\): string \{/,
    'there is one rule for a value of the front of the file'
  );
  assert.match(
    source,
    /replace\(\/\\r\?\\n\/g, ' '\)/,
    'and it flattens the line breaks'
  );

  // And every field that goes into the front of the file goes through it.
  const frontmatter = source.slice(
    source.indexOf("const md = ["),
    source.indexOf("].join('\\n');", source.indexOf("const md = ["))
  );
  for (const field of ['title', 'domain', 'worldSlug', 'owner']) {
    assert.match(
      frontmatter,
      new RegExp(`${field}: \\$\\{${field}\\}`),
      `the field ${field} is written as it was flattened`
    );
  }
  assert.match(
    source,
    /const title = frontmatterValue\(input\.title\);/,
    'and the title is flattened before it is written'
  );
});
