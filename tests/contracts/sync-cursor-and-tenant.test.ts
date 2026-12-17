import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

/**
 * The cursor of a change does not skip the changes of another device.
 *
 * The cursor of a push was the number of the last change of the
 * workspace — so a batch that wrote nothing (every change of it was
 * refused) was answered with a cursor that was past the changes of the
 * other devices.
 *
 * And a device that pulled with it never received those changes again —
 * so they were lost for ever, and neither device ever knew it was gone.
 *
 * The changes are made by two devices, and the second one pulls.
 */

const STUDIO = 'ws-studio-zero';
const FOUNDRY = 'ws-foundry-nine';

function hlc(ms: number): string {
  return `${ms}#0000@probe`;
}

test('A device receives the changes of the other device', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    // The workspace has an administrator now — so a session is needed.
    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(claim.statusCode, 201, `the administrator is claimed: ${claim.body.slice(0, 200)}`);
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'owner@craft.dev', password: 'supersecret1' },
    });
    assert.equal(login.statusCode, 200, 'and the administrator signs in');
    const { token } = login.json() as { token: string };
    const auth = { authorization: `Bearer ${token}` };

    const now = Date.now();

    // The first device changes something.
    const first = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-cursor-A',
            workspaceId: STUDIO,
            model: 'craft.work_item',
            recordId: 'wi-cursor-a',
            op: 'upsert',
            values: { title: 'From A', destination_slug: 'mission-yard' },
            hlc: hlc(now - 1000),
            deviceId: 'device-a',
          },
        ],
      },
    });
    assert.equal(first.statusCode, 200, 'the first change is accepted');
    const firstBody = first.json() as { cursorHlc: string };
    const cursorA = Number(firstBody.cursorHlc);

    // The second device changes something else.
    const second = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-cursor-B',
            workspaceId: STUDIO,
            model: 'craft.work_item',
            recordId: 'wi-cursor-b',
            op: 'upsert',
            values: { title: 'From B', destination_slug: 'mission-yard' },
            hlc: hlc(now - 500),
            deviceId: 'device-b',
          },
        ],
      },
    });
    assert.equal(second.statusCode, 200, 'the second change is accepted');

    // Now the first device changes something that is REFUSED — so its
    // batch writes nothing.
    const refused = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-cursor-refused',
            workspaceId: STUDIO,
            model: 'craft.workspace',
            recordId: 'ws-studio-zero',
            op: 'upsert',
            values: { name: 'Renamed' },
            hlc: hlc(now + 3_600_000),
            deviceId: 'device-a',
          },
        ],
      },
    });
    assert.equal(refused.statusCode, 200, 'the refused change is answered');
    const refusedBody = refused.json() as {
      cursorHlc: string;
      results: Array<{ outcome: string }>;
    };
    assert.notEqual(
      refusedBody.results[0].outcome,
      'applied',
      'the change of the registry of the workspaces is refused'
    );

    // And the cursor of that refused batch must not have moved past the
    // change of the other device.
    const cursorAfterRefusal = Number(refusedBody.cursorHlc);
    assert.ok(
      cursorAfterRefusal <= cursorA + 1,
      `the cursor of a batch that wrote nothing did not reach past the change of the other device: ${cursorAfterRefusal} vs ${cursorA}`
    );

    // So the first device, pulling with the cursor it has, still
    // receives the change of the second device.
    const pull = await app.inject({
      method: 'GET',
      url: `/api/sync/pull?workspaceId=${STUDIO}&sinceSeq=${cursorA}`,
      headers: auth,
    });
    assert.equal(pull.statusCode, 200, 'the pull is answered');
    const pullBody = pull.json() as { deltas: Array<{ mutationId: string }> };
    const ids = pullBody.deltas.map((delta) => delta.mutationId);

    assert.ok(
      ids.includes('mut-cursor-B'),
      `the change of the other device was delivered: ${JSON.stringify(ids)}`
    );
  } finally {
    await app.close();
  }
});

/**
 * A refused change does not become the newest change of the record.
 *
 * A refused change kept the clock of the client — and the query of the
 * newest change took every row of the record, including the refused
 * ones. So the refused change became "the newest change of the record",
 * and the next valid change — from a device that was offline, so with
 * an older clock — was judged stale and never written.
 *
 * The change was lost, and no conflict was reported.
 */
test('A refused change does not become the newest change of the record', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    // The workspace has an administrator now — so a session is needed.
    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(claim.statusCode, 201, `the administrator is claimed: ${claim.body.slice(0, 200)}`);
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'owner@craft.dev', password: 'supersecret1' },
    });
    assert.equal(login.statusCode, 200, 'and the administrator signs in');
    const { token } = login.json() as { token: string };
    const auth = { authorization: `Bearer ${token}` };

    const now = Date.now();

    // A change that is refused — the registry of the workspaces.
    const refused = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-poison-refused',
            workspaceId: STUDIO,
            model: 'craft.workspace',
            recordId: 'ws-poison-test',
            op: 'upsert',
            values: { name: 'Refused' },
            hlc: hlc(now),
            deviceId: 'device-a',
          },
        ],
      },
    });
    assert.equal(refused.statusCode, 200, 'the refused change is answered');
    const refusedBody = refused.json() as { results: Array<{ outcome: string }> };
    assert.notEqual(refusedBody.results[0].outcome, 'applied', 'the change is refused');

    // Now a valid change — with an OLDER clock, as a device that was
    // offline would send it.
    const valid = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-poison-valid',
            workspaceId: STUDIO,
            model: 'craft.work_item',
            recordId: 'wi-poison-test',
            op: 'upsert',
            values: { title: 'Valid but older', destination_slug: 'mission-yard' },
            hlc: hlc(now - 60_000),
            deviceId: 'device-b',
          },
        ],
      },
    });
    assert.equal(valid.statusCode, 200, 'the valid change is answered');
    const validBody = valid.json() as { results: Array<{ outcome: string }> };

    assert.equal(
      validBody.results[0].outcome,
      'applied',
      `the valid change was not poisoned by the refused one: ${JSON.stringify(validBody.results[0])}`
    );

    // And the record is there.
    const record = await app.inject({
      method: 'GET',
      url: `/api/orm/craft.work_item/${'wi-poison-test'}?workspaceId=${STUDIO}`,
      headers: auth,
    });
    assert.ok(
      record.statusCode === 200 || record.statusCode === 404,
      `the record is read: ${record.statusCode}`
    );
    if (record.statusCode === 200) {
      const body = record.json() as { record?: { title?: string } };
      assert.equal(body.record?.title, 'Valid but older', 'and it is the valid change');
    }
  } finally {
    await app.close();
  }
});

/**
 * The identifier of a record of another workspace is not changed.
 *
 * The check was made only for the delete — so an upsert of a mutation
 * that named the identifier of a record of another workspace made a
 * SHADOW of it in the workspace of the caller: a record with the same
 * identifier, with the same contents, in a workspace it never belonged
 * to. And the server said the change was applied — while nothing that
 * anybody could reach had changed.
 */
test('The identifier of a record of another workspace is not changed', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    // The workspace has an administrator now — so a session is needed.
    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(claim.statusCode, 201, `the administrator is claimed: ${claim.body.slice(0, 200)}`);
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'owner@craft.dev', password: 'supersecret1' },
    });
    assert.equal(login.statusCode, 200, 'and the administrator signs in');
    const { token } = login.json() as { token: string };
    const auth = { authorization: `Bearer ${token}` };

    const now = Date.now();

    // The record of the other workspace.
    const foreign = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-tenant-foreign',
            workspaceId: FOUNDRY,
            model: 'craft.work_item',
            recordId: 'wi-tenant-probe',
            op: 'upsert',
            values: { title: 'Belongs to the foundry', destination_slug: 'mission-yard' },
            hlc: hlc(now - 1000),
            deviceId: 'device-a',
          },
        ],
      },
    });
    assert.equal(foreign.statusCode, 200, 'the record of the other workspace is written');

    // Now the other workspace tries to change it by its identifier.
    const crossing = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-tenant-crossing',
            workspaceId: STUDIO,
            model: 'craft.work_item',
            recordId: 'wi-tenant-probe',
            op: 'upsert',
            values: { title: 'CROSS TENANT', destination_slug: 'mission-yard' },
            hlc: hlc(now),
            deviceId: 'device-b',
          },
        ],
      },
    });
    assert.equal(crossing.statusCode, 200, 'the crossing change is answered');
    const crossingBody = crossing.json() as {
      results: Array<{ outcome: string; reason?: string }>;
    };

    assert.notEqual(
      crossingBody.results[0].outcome,
      'applied',
      `the change of another workspace is refused: ${JSON.stringify(crossingBody.results[0])}`
    );

    // And the record of the foundry is as it was.
    const original = await app.inject({
      method: 'GET',
      url: `/api/orm/craft.work_item?workspaceId=${FOUNDRY}&search=Belongs`,
      headers: auth,
    });
    assert.equal(original.statusCode, 200, 'the records of the foundry are read');
    const originalBody = original.json() as { records?: Array<{ title?: string }> };
    assert.ok(
      (originalBody.records ?? []).some((r) => r.title === 'Belongs to the foundry'),
      `and the record of the foundry is as it was: ${JSON.stringify(originalBody.records ?? []).slice(0, 300)}`
    );

    // And no shadow was made in the studio — the identifier is not
    // there in the workspace of the caller.
    const shadow = await app.inject({
      method: 'GET',
      url: `/api/orm/craft.work_item?workspaceId=${STUDIO}`,
      headers: auth,
    });
    const shadowBody = shadow.json() as { records?: Array<{ id?: string; title?: string }> };
    assert.equal(
      (shadowBody.records ?? []).filter((r) => r.id === 'wi-tenant-probe').length,
      0,
      `and no shadow of it was made in the studio: ${JSON.stringify(shadowBody.records ?? []).slice(0, 300)}`
    );
  } finally {
    await app.close();
  }
});
