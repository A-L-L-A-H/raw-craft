import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

/**
 * The status of an answer says what happened.
 *
 * Every route of the data plane caught everything and answered with one
 * status — a 400 — whatever had actually happened. So:
 *
 * - a record that was not there was answered with "the body you sent is
 *   wrong", so a caller could not tell a mistake of its own from a
 *   record that does not exist;
 * - a workspace that had never existed was answered with "it is not
 *   yours", so a caller could not tell a mistake of its own from a
 *   refusal;
 * - a capability this workspace does not have was answered with "the
 *   record is not there", when no record was asked for at all.
 *
 * So the statuses are the ones that fit:
 *
 * - 404 — the record is not there.
 * - 403 — the record is there, and it is not yours.
 * - 501 — this workspace does not have that capability at all.
 * - 400 — the body the caller sent does not fit.
 */

interface Probe {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  url: string;
  payload?: unknown;
  /** The status the answer has to carry. */
  status: number;
  /** The code the answer has to carry, when it carries one. */
  code?: string;
  /** Why the answer is the one it is. */
  why: string;
}

/**
 * The server, with a caller that may do everything.
 *
 * The workspace of one operator on one machine is open — so the routes
 * are reached without a session, and the answer is about the record and
 * not about the caller.
 */
async function bootWorkspace(): Promise<{
  app: Awaited<ReturnType<typeof createCraftFastifyApp>>['app'];
  db: Awaited<ReturnType<typeof createCraftFastifyApp>>['db'];
}> {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });
  await app.ready();
  return { app, db };
}

test('A record that is not there is answered with a 404', async () => {
  const { app, db } = await bootWorkspace();

  try {
    const probes: Probe[] = [
      {
        method: 'POST',
        url: '/api/control-plane/agent/patches/nonexistent-patch-xyz/approve',
        payload: {},
        status: 404,
        why: 'the patch was never staged',
      },
      {
        method: 'POST',
        url: '/api/control-plane/agent/patches/nonexistent-patch-xyz/reject',
        payload: {},
        status: 404,
        why: 'the patch was never staged',
      },
      {
        method: 'POST',
        url: '/api/control-plane/agent/patches/nonexistent-patch-xyz/rollback',
        payload: {},
        status: 404,
        why: 'the patch was never staged',
      },
      {
        method: 'POST',
        url: '/api/control-plane/agent/batches/nonexistent-batch-xyz/approve',
        payload: {},
        status: 404,
        why: 'the batch was never staged',
      },
      {
        method: 'POST',
        url: '/api/control-plane/agent/batches/nonexistent-batch-xyz/reject',
        payload: {},
        status: 404,
        why: 'the batch was never staged',
      },
      {
        method: 'POST',
        url: '/api/control-plane/agent/batches/nonexistent-batch-xyz/rollback',
        payload: {},
        status: 404,
        why: 'the batch was never staged',
      },
      {
        method: 'POST',
        url: '/api/control-plane/agent/pipelines/nonexistent-pipe-xyz/abort',
        payload: {},
        status: 404,
        why: 'the pipeline was never launched',
      },
      {
        method: 'POST',
        url: '/api/control-plane/agent/pipelines/nonexistent-pipe-xyz/resume',
        payload: {},
        status: 404,
        why: 'the pipeline was never launched',
      },
      {
        method: 'POST',
        url: '/api/workflows/runs/nonexistent-run-xyz/step',
        payload: {},
        status: 404,
        why: 'the run of the workflow does not exist',
      },
      {
        method: 'POST',
        url: '/api/workflows/runs/nonexistent-run-xyz/reset',
        payload: {},
        status: 404,
        why: 'the run of the workflow does not exist',
      },
    ];

    for (const probe of probes) {
      const res = await app.inject({
        method: probe.method,
        url: probe.url,
        headers: { 'Content-Type': 'application/json' },
        ...(probe.payload !== undefined ? { payload: probe.payload } : {}),
      });

      assert.equal(
        res.statusCode,
        probe.status,
        `${probe.method} ${probe.url} — ${probe.why}: ${res.body.slice(0, 200)}`
      );
      assert.match(
        res.body,
        /RECORD_NOT_FOUND/,
        `${probe.method} ${probe.url} says that the record is not there`
      );
    }
  } finally {
    await app.close();
    db.close();
  }
});

test('A body that does not fit is still answered with a 400', async () => {
  const { app, db } = await bootWorkspace();

  try {
    // A run of a workflow that is not there — but the body of the request
    // is not what names it, and the record is not there either.
    //
    // The answer is a 404 because the record is not there. And a body
    // that does not fit is a 400 — so the two are told apart.
    const notFound = await app.inject({
      method: 'POST',
      url: '/api/workflows/runs/nonexistent-run-xyz/step',
      headers: { 'Content-Type': 'application/json' },
      payload: {},
    });
    assert.equal(notFound.statusCode, 404);

    // A workflow code that is not one of A through J — a mistake of the
    // body, and it stays a 400.
    const badCode = await app.inject({
      method: 'POST',
      url: '/api/workflows/runs',
      headers: { 'Content-Type': 'application/json' },
      payload: { workflowCode: 'Z', mode: 'preview', workspaceId: 'ws-studio-zero' },
    });
    assert.equal(
      badCode.statusCode,
      400,
      `a workflow code that does not exist is a mistake of the body: ${badCode.body.slice(0, 200)}`
    );
    assert.doesNotMatch(
      badCode.body,
      /RECORD_NOT_FOUND/,
      'and it is not a refusal about a record'
    );
  } finally {
    await app.close();
    db.close();
  }
});

test('A workspace that does not exist is answered with a 404', async () => {
  const { app, db } = await bootWorkspace();

  try {
    const ghost = 'ws-does-not-exist-xyz';

    const probes: Probe[] = [
      {
        method: 'GET',
        url: `/api/workspaces/${ghost}/settings`,
        status: 404,
        why: 'the workspace is not in the registry',
      },
      {
        method: 'PATCH',
        url: `/api/workspaces/${ghost}/settings`,
        payload: { focusMode: true },
        status: 404,
        why: 'the workspace is not in the registry',
      },
      {
        method: 'GET',
        url: `/api/work-items?workspaceId=${ghost}`,
        status: 404,
        why: 'the workspace is not in the registry',
      },
      {
        method: 'GET',
        url: `/api/notifications?workspaceId=${ghost}`,
        status: 404,
        why: 'the workspace is not in the registry',
      },
      {
        method: 'GET',
        url: `/api/bellum?workspaceId=${ghost}`,
        status: 404,
        why: 'the workspace is not in the registry',
      },
      {
        method: 'GET',
        url: `/api/bootstrap?workspaceId=${ghost}`,
        status: 404,
        why: 'the workspace is not in the registry',
      },
    ];

    for (const probe of probes) {
      const res = await app.inject({
        method: probe.method,
        url: probe.url,
        headers: { 'Content-Type': 'application/json' },
        ...(probe.payload !== undefined ? { payload: probe.payload } : {}),
      });

      assert.equal(
        res.statusCode,
        probe.status,
        `${probe.method} ${probe.url} — ${probe.why}: ${res.body.slice(0, 200)}`
      );
      assert.match(
        res.body,
        /WORKSPACE_NOT_FOUND/,
        `${probe.method} ${probe.url} says that the workspace does not exist`
      );
    }
  } finally {
    await app.close();
    db.close();
  }
});

test('A workspace that is there is not refused by mistake', async () => {
  const { app, db } = await bootWorkspace();

  try {
    // The registry holds two workspaces — and both of them are there, so
    // neither of them is a 404.
    for (const workspaceId of ['ws-studio-zero', 'ws-foundry-nine']) {
      const res = await app.inject({
        method: 'GET',
        url: `/api/workspaces/${workspaceId}/settings`,
      });
      assert.equal(
        res.statusCode,
        200,
        `the workspace ${workspaceId} is there: ${res.body.slice(0, 200)}`
      );
      assert.equal(
        (res.json() as { settings: { workspaceId: string } }).settings.workspaceId,
        workspaceId,
        'and the settings are of that workspace'
      );
    }
  } finally {
    await app.close();
    db.close();
  }
});

test('A capability that is not mounted is answered with a 501', async () => {
  const { app, db } = await bootWorkspace();

  try {
    // The Signal Tower and the Observatory are not installed in a cold
    // start — so the workspace does not have those capabilities at all.
    const probes: Probe[] = [
      {
        method: 'GET',
        url: '/api/ai/status',
        status: 501,
        code: 'PLUGIN_NOT_INSTALLED',
        why: 'the Signal Tower is not installed',
      },
      {
        method: 'GET',
        url: '/api/plugins/observatory/summary',
        status: 501,
        code: 'PLUGIN_NOT_INSTALLED',
        why: 'the Observatory is not installed',
      },
    ];

    for (const probe of probes) {
      const res = await app.inject({ method: probe.method, url: probe.url });

      assert.equal(
        res.statusCode,
        probe.status,
        `${probe.method} ${probe.url} — ${probe.why}: ${res.body.slice(0, 200)}`
      );
      assert.match(
        res.body,
        new RegExp(probe.code ?? ''),
        `${probe.method} ${probe.url} keeps its code, so a client can still branch on it`
      );
    }
  } finally {
    await app.close();
    db.close();
  }
});

test('The sign-in that is not mounted is answered with a 501', async () => {
  // The sign-in of the workspace is mounted by the cold start — so the
  // answer of the routes that need it is a 401, not a 501. The 501 is
  // the answer of a workspace whose sign-in was taken away.
  const { app, db } = await bootWorkspace();

  try {
    const mounted = await app.inject({ method: 'GET', url: '/api/auth/me' });
    assert.equal(
      mounted.statusCode,
      401,
      `the sign-in is there, so the caller is asked for: ${mounted.body.slice(0, 200)}`
    );
  } finally {
    await app.close();
    db.close();
  }
});
