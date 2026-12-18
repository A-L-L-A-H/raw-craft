import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

/**
 * The body of a caller that is wrong is the caller's fault.
 *
 * Two answers said otherwise:
 *
 * A mutation without a clock was not checked — so the plane tried to
 * read the clock of it, and the clock was not there, and the whole
 * plane went down with it. The answer was a 500 that carried the
 * internals of the engine. It was the body of the caller that was
 * wrong, and the answer had to say so — a 400 that names the part of
 * the change that was wrong.
 *
 * And a skill that was not there was answered with a 400 — "the body
 * you sent is wrong" — while the sibling that changes a skill answers a
 * 404 for the very same thing. A client cannot tell the two apart.
 */

async function bootWorkspace(): Promise<{
  app: Awaited<ReturnType<typeof createCraftFastifyApp>>['app'];
  db: Awaited<ReturnType<typeof createCraftFastifyApp>>['db'];
}> {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });
  await app.ready();
  return { app, db };
}

test('A mutation that is not a mutation is answered with a 400', async () => {
  const { app, db } = await bootWorkspace();

  try {
    // A mutation with no clock at all — the shape the contract allows,
    // because the contract declares the mutations loosely.
    const withoutClock = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      payload: {
        mutations: [
          {
            mutationId: 'm-1',
            model: 'craft.work_item',
            recordId: 'r-1',
            workspaceId: 'ws-studio-zero',
            op: 'upsert',
            values: { title: 'a work item' },
            deviceId: 'device-a',
          },
        ],
      },
    });

    assert.equal(
      withoutClock.statusCode,
      400,
      `a mutation without a clock is the caller's mistake, and not a crash of the plane: ${withoutClock.body.slice(0, 300)}`
    );
    assert.match(
      withoutClock.body,
      /SYNC_MUTATION_INVALID/,
      'the answer carries the code, so a client can branch on it'
    );
    assert.match(
      withoutClock.body,
      /clock/i,
      'and it names the part of the change that was wrong'
    );

    // The answer does not carry the internals of the engine.
    assert.doesNotMatch(
      withoutClock.body,
      /trim|undefined is not|stack|at Object\./,
      'the answer does not carry the internals of the engine — the caller cannot read the code of the server'
    );
  } finally {
    await app.close();
    db.close();
  }
});

test('A mutation with a clock that is not a clock is answered with a 400', async () => {
  const { app, db } = await bootWorkspace();

  try {
    const res = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      payload: {
        mutations: [
          {
            mutationId: 'm-2',
            model: 'craft.work_item',
            recordId: 'r-2',
            workspaceId: 'ws-studio-zero',
            op: 'upsert',
            values: { title: 'a work item' },
            hlc: 'not-a-clock',
            deviceId: 'device-a',
          },
        ],
      },
    });

    assert.equal(
      res.statusCode,
      400,
      `a clock that is not a clock is the caller's mistake: ${res.body.slice(0, 300)}`
    );
    assert.match(res.body, /SYNC_MUTATION_INVALID/, 'the answer carries the code');
  } finally {
    await app.close();
    db.close();
  }
});

test('A mutation that names no workspace is answered with a 400', async () => {
  const { app, db } = await bootWorkspace();

  try {
    const res = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      payload: {
        mutations: [
          {
            mutationId: 'm-3',
            model: 'craft.work_item',
            recordId: 'r-3',
            op: 'upsert',
            values: {},
            hlc: '1700000000000#0001@device-a',
            deviceId: 'device-a',
          },
        ],
      },
    });

    assert.equal(
      res.statusCode,
      400,
      `a mutation that names no workspace is the caller's mistake: ${res.body.slice(0, 300)}`
    );
  } finally {
    await app.close();
    db.close();
  }
});

test('A skill that is not there is answered with a 404, and so is a change of it', async () => {
  const { app, db } = await bootWorkspace();

  try {
    const id = 'skill-that-was-never-there';

    const removed = await app.inject({ method: 'DELETE', url: `/api/control-plane/skills/${id}` });
    const changed = await app.inject({
      method: 'PATCH',
      url: `/api/control-plane/skills/${id}`,
      payload: { name: 'a name' },
    });

    assert.equal(
      removed.statusCode,
      404,
      `a skill that is not there is not there — and not a bad body: ${removed.body.slice(0, 300)}`
    );
    assert.equal(
      changed.statusCode,
      404,
      `and the change of it answers the same: ${changed.body.slice(0, 300)}`
    );
  } finally {
    await app.close();
    db.close();
  }
});
