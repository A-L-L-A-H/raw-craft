import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildBrainIndex,
  upsertBrainTaskMarkdown,
  writeBrainCompiledFiles,
} from '../../packages/brain-engine/src/index.ts';

/**
 * The brain is a boundary, and a symbolic link is a way out of it.
 *
 * The guard of the brain resolved the path it was given LEXICALLY — so
 * `path.resolve` removed the `..` of a path but it did not follow a
 * symbolic link. So `brain/tasks/TASK-999.md` could be a link to a file
 * that lives OUTSIDE of the brain, and:
 *
 *   - the guard said the path was inside the brain (it was, lexically),
 *   - the read followed the link and read the file that was outside,
 *   - and that content became the title, the summary and the digest of a
 *     task of `brain/index.json` and `brain/graph.json`.
 *
 * So the guard guarded nothing against a link. It is checked here by
 * RUNNING it — a link is made, and the build has to refuse it.
 */

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** A workspace of its own, so the real brain of the repository is never touched. */
function makeWorkspace(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'craft-brain-symlink-'));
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
 * A link inside the brain that points at a file outside of it is refused.
 *
 * The engine is RUN — the link is made, and the build is asked to
 * compile the brain. It has to refuse, and the refusal has to name the
 * file of the brain — and never the path of the machine.
 */
test('A link inside the brain to a file outside of it is refused', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const outsideDir = path.join(workspace, 'outside');
    fs.mkdirSync(path.join(brainDir, 'tasks'), { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });

    // A real task of the brain, so the brain is not empty.
    writeTask(path.join(brainDir, 'tasks'), 'TASK-001');

    // The secret that lives OUTSIDE of the brain.
    const secret = path.join(outsideDir, 'SECRET.md');
    fs.writeFileSync(
      secret,
      '---\nid: TASK-999\ntitle: SECRET FROM OUTSIDE\nstatus: done\npriority: P0\nupdatedAt: 2026-12-12T00:00:00Z\n---\n\nThe content that is not the brain.\n',
      'utf8'
    );

    // And the link that points at it from INSIDE the brain.
    fs.symlinkSync(secret, path.join(brainDir, 'tasks', 'TASK-999.md'));

    // The build has to refuse — not to compile a task of the secret.
    let refused = false;
    let message = '';
    try {
      buildBrainIndex(brainDir);
    } catch (err) {
      refused = true;
      message = err instanceof Error ? err.message : String(err);
    }

    assert.ok(
      refused,
      'the build refused a task file that is a link to a file outside of the brain'
    );
    assert.match(
      message,
      /escapes brain boundary/,
      `the refusal says what is wrong: ${message}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The content that is outside of the brain never reaches the index.
 *
 * The refusal is not enough on its own — a build that refused AND
 * compiled the secret into the index would still have leaked it. So the
 * index is asked what it holds, and it has to hold nothing of the
 * secret.
 */
test('The content outside of the brain never reaches the index', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const outsideDir = path.join(workspace, 'outside');
    fs.mkdirSync(path.join(brainDir, 'tasks'), { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });

    writeTask(path.join(brainDir, 'tasks'), 'TASK-001');

    const secret = path.join(outsideDir, 'SECRET.md');
    fs.writeFileSync(
      secret,
      '---\nid: TASK-999\ntitle: SECRET FROM OUTSIDE\nstatus: done\npriority: P0\nupdatedAt: 2026-12-12T00:00:00Z\n---\n\nThe content that is not the brain.\n',
      'utf8'
    );
    fs.symlinkSync(secret, path.join(brainDir, 'tasks', 'TASK-999.md'));

    // Whatever happens, the compiled files must not carry the secret.
    let compiled: { index: { tasks: unknown[] } } | undefined;
    try {
      compiled = buildBrainIndex(brainDir);
    } catch {
      // The refusal is the expected outcome.
    }

    const serialized = compiled ? JSON.stringify(compiled) : '';
    assert.doesNotMatch(
      serialized,
      /SECRET FROM OUTSIDE/,
      'the title of the file outside of the brain is not in the compiled index'
    );
    assert.doesNotMatch(
      serialized,
      /TASK-999/,
      'the task of the file outside of the brain is not in the compiled index'
    );

    // And the compiled file on disk — if one was written — is clean too.
    const indexPath = path.join(brainDir, 'index.json');
    if (fs.existsSync(indexPath)) {
      const onDisk = fs.readFileSync(indexPath, 'utf8');
      assert.doesNotMatch(
        onDisk,
        /SECRET FROM OUTSIDE|TASK-999/,
        'the compiled index on disk holds nothing of the file outside of the brain'
      );
    }
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The compiled files are not written through a link either.
 *
 * The guard is used when the compiled files are written — so a
 * `brain/index.json` that is a link to a file outside of the brain would
 * put the compiled index somewhere else entirely. The write has to be
 * refused, and the file outside has to be left alone.
 */
test('The compiled files are not written through a link', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    fs.mkdirSync(path.join(brainDir, 'tasks'), { recursive: true });
    writeTask(path.join(brainDir, 'tasks'), 'TASK-001');

    const outside = path.join(workspace, 'outside-index.json');
    fs.writeFileSync(outside, '{"never":"written"}\n', 'utf8');
    fs.symlinkSync(outside, path.join(brainDir, 'index.json'));

    let refused = false;
    try {
      writeBrainCompiledFiles(brainDir);
    } catch (err) {
      refused = true;
      assert.match(
        err instanceof Error ? err.message : String(err),
        /escapes brain boundary/,
        'the refusal says what is wrong'
      );
    }

    assert.ok(refused, 'the write of the compiled index was refused');
    assert.equal(
      fs.readFileSync(outside, 'utf8'),
      '{"never":"written"}\n',
      'the file outside of the brain was not written to'
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * A brain that is itself a link is not the brain of the workspace.
 *
 * The guard checked the boundary of the brain against itself — so a
 * `brain/` that was a link to a folder outside of the repository made
 * that folder the boundary, and everything under it was "inside". So the
 * content of another place was compiled into the index of this one.
 */
test('A brain that is a link to another place is refused', () => {
  const workspace = makeWorkspace();
  try {
    const realBrain = path.join(workspace, 'real-brain');
    fs.mkdirSync(path.join(realBrain, 'tasks'), { recursive: true });
    writeTask(path.join(realBrain, 'tasks'), 'TASK-001');

    const linkedBrain = path.join(workspace, 'brain');
    fs.symlinkSync(realBrain, linkedBrain);

    let refused = false;
    try {
      buildBrainIndex(linkedBrain);
    } catch (err) {
      refused = true;
      assert.match(
        err instanceof Error ? err.message : String(err),
        /symbolic link/,
        'the refusal says that the brain is a link'
      );
    }

    assert.ok(refused, 'a brain that is a link to another place is refused');
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * A folder of the brain that is a link is refused as well.
 *
 * The boundary was the folder that was read — so a `brain/tasks/` that
 * was a link to a folder outside of the brain made that folder the
 * boundary, and every file under it was inside it. So the whole content
 * of the other folder was compiled into the index of the brain.
 */
test('A folder of the brain that is a link is refused', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const outsideDir = path.join(workspace, 'outside');
    fs.mkdirSync(brainDir, { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });
    writeTask(outsideDir, 'TASK-999', { title: 'SECRET FROM OUTSIDE' });
    fs.symlinkSync(outsideDir, path.join(brainDir, 'tasks'));

    let refused = false;
    try {
      buildBrainIndex(brainDir);
    } catch (err) {
      refused = true;
      assert.match(
        err instanceof Error ? err.message : String(err),
        /escapes brain boundary/,
        'the refusal says what is wrong'
      );
    }

    assert.ok(refused, 'a folder of the brain that is a link is refused');
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * A task that is written is not written through a link either.
 *
 * The upsert writes the file of the task — so a task file that was a
 * link to a file outside of the brain would have that file rewritten
 * with the task of the brain. The write has to be refused.
 */
test('A task is not written through a link', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    fs.mkdirSync(path.join(brainDir, 'tasks'), { recursive: true });

    const outside = path.join(workspace, 'outside-task.md');
    fs.writeFileSync(outside, 'the content that is not the brain\n', 'utf8');
    fs.symlinkSync(outside, path.join(brainDir, 'tasks', 'TASK-001.md'));

    let refused = false;
    try {
      upsertBrainTaskMarkdown(brainDir, {
        id: 'TASK-001',
        title: 'A task',
        status: 'backlog',
        priority: 'P2',
        domain: 'platform',
        worldSlug: 'mission-yard',
        owner: 'coding-agent',
        dependsOn: [],
        tags: [],
      });
    } catch (err) {
      refused = true;
      assert.match(
        err instanceof Error ? err.message : String(err),
        /escapes brain boundary/,
        'the refusal says what is wrong'
      );
    }

    assert.ok(refused, 'the write of the task was refused');
    assert.equal(
      fs.readFileSync(outside, 'utf8'),
      'the content that is not the brain\n',
      'the file outside of the brain was not written to'
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The refusal does not carry the path of the machine.
 *
 * The answer of a refusal names the file of the brain it is about — and
 * never the folder the machine keeps its files in.
 */
test('The refusal does not carry the path of the machine', () => {
  const workspace = makeWorkspace();
  try {
    const brainDir = path.join(workspace, 'brain');
    const outsideDir = path.join(workspace, 'outside');
    fs.mkdirSync(path.join(brainDir, 'tasks'), { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });
    fs.writeFileSync(path.join(outsideDir, 'SECRET.md'), 'secret\n', 'utf8');
    fs.symlinkSync(
      path.join(outsideDir, 'SECRET.md'),
      path.join(brainDir, 'tasks', 'TASK-999.md')
    );

    let message = '';
    try {
      buildBrainIndex(brainDir);
    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
    }

    assert.ok(message.length > 0, 'the build refused');
    assert.doesNotMatch(
      message,
      /\/tmp\/|mkdtemp|ENOENT|no such file or directory/i,
      `the refusal does not carry the path of the machine: ${message}`
    );
    assert.doesNotMatch(
      message,
      /outside/,
      `the refusal names the file of the brain, and not the place outside: ${message}`
    );
    assert.match(message, /TASK-999\.md/, 'the refusal names the file it is about');
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The brain of the repository itself holds no link.
 *
 * So the guard of the brain is the guard of a brain that is a real
 * folder — and the check below is not about a workspace of its own.
 */
test('The brain of the repository holds no link', () => {
  const brainDir = path.join(ROOT, 'brain');
  const links: string[] = [];

  const walk = (dir: string): void => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) links.push(path.relative(brainDir, full));
      else if (entry.isDirectory()) walk(full);
    }
  };
  walk(brainDir);

  assert.deepEqual(
    links,
    [],
    `the brain of the repository holds no symbolic link: ${links.join(', ')}`
  );
});
