import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftKernel } from '@craft/addons';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

/**
 * The sync protocol has to tell the truth.
 *
 * Four defects lived here, and each of them made the workspace believe
 * something that was not so:
 *
 * - a change the server refused became the clock of the record, so the
 *   next valid change — from a device that was offline — was judged
 *   stale and never written;
 * - the pull declared a cursor the protocol names and ignored it, so a
 *   client that follows the contract received the whole backlog on every
 *   pull;
 * - the same mutation id for another record was judged "already
 *   applied", so the second change was lost;
 * - a conflict was never seen by a person — there was no endpoint that
 *   listed it, the pull never delivered it, and the chain of the audit
 *   held no entry of it.
 *
 * The gate boots the API in the process and drives it over HTTP, so
 * every assertion is made against the answer the server really gives.
 */

const STUDIO = 'ws-studio-zero';

function hlc(ms: number, device = 'probe'): string {
  return `${ms}#0000@${device}`;
}

/**
 * The workspace has an administrator, and a token for it.
 *
 * The workspace of one operator on one machine answers everybody — so a
 * gate that asks whether a route REFUSES a caller has to ask it of a
 * workspace that has been claimed.
 */
async function claimedApp() {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
    kernel: createCraftKernel(),
  });
  await app.ready();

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
  return { app, db, auth: { authorization: `Bearer ${token}` } };
}

interface PushResult {
  outcome: string;
  winningHlc?: string;
  reason?: string;
  serverHlc?: string;
}

/**
 * A refused change does not become the clock of the record.
 *
 * The registry of the workspaces is refused by policy — it belongs to
 * the server and not to any device of it. So a change of it is refused.
 *
 * And a refused change used to keep the clock of the client — so it
 * became "the newest change of the record", and the next valid change,
 * from a device that was offline and so had an older clock, was judged
 * stale and never written. The change was lost, and no conflict was
 * reported.
 */
test('A refused change does not become the clock of the record', async () => {
  const { app, db, auth } = await claimedApp();

  try {
    const now = Date.now();

    // The change the server refuses — the registry of the workspaces is
    // not of a workspace, so a device may not change it.
    const refused = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-refused-clock',
            workspaceId: STUDIO,
            model: 'craft.workspace',
            recordId: 'ws-refused-clock',
            op: 'upsert',
            values: { slug: 'refused-clock', name: 'Refused' },
            hlc: hlc(now, 'device-a'),
            deviceId: 'device-a',
          },
        ],
      },
    });
    assert.equal(refused.statusCode, 200, 'the refused change is answered');
    const refusedResults = (refused.json() as { results: PushResult[] }).results;
    assert.notEqual(
      refusedResults[0].outcome,
      'applied',
      `the change of the registry of the workspaces is refused: ${JSON.stringify(refusedResults[0])}`
    );

    // Now a VALID change — with a clock that is sixty seconds OLDER, as a
    // device that was offline would send it.
    const valid = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-valid-after-refusal',
            workspaceId: STUDIO,
            model: 'craft.work_item',
            recordId: 'wi-after-refusal',
            op: 'upsert',
            values: { title: 'Valid but older', destination_slug: 'mission-yard' },
            hlc: hlc(now - 60_000, 'device-b'),
            deviceId: 'device-b',
          },
        ],
      },
    });
    assert.equal(valid.statusCode, 200, 'the valid change is answered');
    const validResults = (valid.json() as { results: PushResult[] }).results;

    assert.equal(
      validResults[0].outcome,
      'applied',
      `the valid change was not poisoned by the refused one: ${JSON.stringify(validResults[0])}`
    );

    // And the record is really there.
    const record = db.orm.read('craft.work_item', 'wi-after-refusal', STUDIO);
    assert.ok(record, 'the record was really written');
    assert.equal(record?.title, 'Valid but older', 'and it is the valid change');

    // The refused row must not hold the clock of the client as the clock
    // of the record.
    //
    // It used to — so a refused change became "the newest change of the
    // record", and the next valid change, from a device that was offline
    // and so had an older clock, was judged stale and never written. The
    // change was lost, and no conflict was reported.
    const refusedRow = db.raw
      .prepare(
        'SELECT hlc, outcome FROM local_first_sync_log WHERE workspace_id = ? AND mutation_id = ?'
      )
      .get(STUDIO, 'mut-refused-clock') as { hlc: string; outcome: string } | undefined;

    assert.ok(refusedRow, 'the refused change is in the log');
    assert.equal(refusedRow?.outcome, 'rejected', 'and it is refused');
    assert.notEqual(
      refusedRow?.hlc,
      hlc(now, 'device-a'),
      'a refused row does not hold the clock of the client as the clock of the record'
    );
    assert.equal(refusedRow?.hlc, '', 'it holds no clock of a client at all');
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The pull honours the cursor the protocol names.
 *
 * The protocol declares the pull to take a `sinceHlc` — and the
 * implementation read it as a number. A clock is not a number, so it
 * became "NaN", and the pull always started from the beginning. So a
 * client that follows the contract received the five OLDEST mutations of
 * the workspace on every pull.
 */
test('The pull honours the cursor the protocol names', async () => {
  const { app, db, auth } = await claimedApp();

  try {
    const now = Date.now();

    // Three changes, each one later than the one before it.
    for (const index of [0, 1, 2]) {
      const pushed = await app.inject({
        method: 'POST',
        url: '/api/sync/push',
        headers: { 'content-type': 'application/json', ...auth },
        payload: {
          mutations: [
            {
              mutationId: `mut-cursor-${index}`,
              workspaceId: STUDIO,
              model: 'craft.notification',
              recordId: `notif-cursor-${index}`,
              op: 'upsert',
              values: { title: `Notification ${index}`, body: 'b', kind: 'info' },
              hlc: hlc(now + index * 1000, 'device-a'),
              deviceId: 'device-a',
            },
          ],
        },
      });
      assert.equal(pushed.statusCode, 200, 'the change is accepted');
    }

    // The pull with the clock of the SECOND change must not hand back the
    // change that came before it.
    const pull = await app.inject({
      method: 'GET',
      url: `/api/sync/pull?workspaceId=${STUDIO}&sinceHlc=${encodeURIComponent(hlc(now + 1000, 'device-a'))}&limit=5`,
      headers: auth,
    });
    assert.equal(pull.statusCode, 200, `the pull is answered: ${pull.body.slice(0, 200)}`);

    const deltas = (pull.json() as { deltas: Array<{ mutationId: string }> }).deltas;
    const ids = deltas.map((delta) => delta.mutationId);

    assert.equal(
      ids.includes('mut-cursor-0'),
      false,
      `the change before the cursor was not delivered again: ${JSON.stringify(ids)}`
    );
    assert.equal(
      ids.includes('mut-cursor-1'),
      false,
      `the change of the cursor itself was not delivered again: ${JSON.stringify(ids)}`
    );
    assert.equal(
      ids.includes('mut-cursor-2'),
      true,
      `the change after the cursor was delivered: ${JSON.stringify(ids)}`
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * A cursor that is neither a number nor a clock is refused.
 *
 * The parameter used to be read as a number — and a cursor that is
 * neither became "NaN", which was not a number, so the pull started from
 * the beginning without saying so. A parameter that is not recognized is
 * never ignored in silence.
 */
test('A cursor that is neither a number nor a clock is refused', async () => {
  const { app, db, auth } = await claimedApp();

  try {
    const pull = await app.inject({
      method: 'GET',
      url: `/api/sync/pull?workspaceId=${STUDIO}&sinceHlc=not-a-cursor`,
      headers: auth,
    });

    assert.equal(
      pull.statusCode,
      400,
      `a cursor that is not a cursor is refused: ${pull.statusCode} ${pull.body.slice(0, 200)}`
    );
    const body = pull.json() as { code?: string };
    assert.equal(body.code, 'SYNC_CURSOR_INVALID', 'and it says why');
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The same mutation id for another record is a collision.
 *
 * The check for "already applied" compared only the mutation id and the
 * outcome — so the same mutation id for a DIFFERENT record was judged
 * "already applied", and the second change was never written. And the
 * client was told "ignored_stale", which is misleading: nothing was
 * stale, the id was taken.
 */
test('The same mutation id for another record is a collision', async () => {
  const { app, db, auth } = await claimedApp();

  try {
    const now = Date.now();

    const first = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-collision',
            workspaceId: STUDIO,
            model: 'craft.work_item',
            recordId: 'wi-collision-1',
            op: 'upsert',
            values: { title: 'One', destination_slug: 'mission-yard' },
            hlc: hlc(now, 'device-a'),
            deviceId: 'device-a',
          },
        ],
      },
    });
    assert.equal(first.statusCode, 200, 'the first change is answered');
    const firstResults = (first.json() as { results: PushResult[] }).results;
    assert.equal(firstResults[0].outcome, 'applied', 'the first change is applied');

    // The SAME mutation id — but for another record, with another clock.
    const second = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-collision',
            workspaceId: STUDIO,
            model: 'craft.work_item',
            recordId: 'wi-collision-2',
            op: 'upsert',
            values: { title: 'Two', destination_slug: 'mission-yard' },
            hlc: hlc(now + 1000, 'device-a'),
            deviceId: 'device-a',
          },
        ],
      },
    });
    assert.equal(second.statusCode, 200, 'the second change is answered');
    const secondResults = (second.json() as { results: PushResult[] }).results;

    assert.equal(
      secondResults[0].outcome,
      'rejected',
      `the collision is refused as a collision, not judged stale: ${JSON.stringify(secondResults[0])}`
    );
    assert.match(
      secondResults[0].reason ?? '',
      /collision/i,
      'and the refusal says that it is a collision'
    );

    // The second record was never written — and the reason is not
    // "stale".
    const record = db.orm.read('craft.work_item', 'wi-collision-2', STUDIO);
    assert.equal(record, null, 'the second record was never written');

    // And the same mutation id for the SAME change is still a repeat.
    const repeat = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-collision',
            workspaceId: STUDIO,
            model: 'craft.work_item',
            recordId: 'wi-collision-1',
            op: 'upsert',
            values: { title: 'One', destination_slug: 'mission-yard' },
            hlc: hlc(now, 'device-a'),
            deviceId: 'device-a',
          },
        ],
      },
    });
    const repeatResults = (repeat.json() as { results: PushResult[] }).results;
    assert.equal(
      repeatResults[0].outcome,
      'ignored_stale',
      'the same change under the same id is still a repeat'
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * A conflict is seen by a person.
 *
 * The world of the treasury is held by the server — the contract of the
 * access says it is of a restricted tier, and the protocol sends a stale
 * change of such a world to a person.
 *
 * The world of the model used to be taken from the NAME of the model —
 * and the name of the model of the treasury is "treasury.invoice", not
 * "bellum.treasury_invoice" — so the world was never one of the ones
 * the protocol holds by the server, and the outcome that sends a change
 * to a person was never reached.
 */
test('A conflict is seen by a person', async () => {
  const { app, db, auth } = await claimedApp();

  try {
    // The first change of the record — it is applied.
    const first = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-conflict-first',
            workspaceId: STUDIO,
            model: 'treasury.invoice',
            recordId: 'tr-conflict-1',
            op: 'upsert',
            values: {
              invoice_no: 'INV-CONFLICT',
              customer: 'Kuroda Robotics KK',
              amount: '$84,000',
              due_date: '2026-06-15',
              status: 'Draft',
            },
            hlc: '1740000000005#0001@web',
            deviceId: 'web',
            baseRev: 0,
          },
        ],
      },
    });
    assert.equal(first.statusCode, 200, 'the first change is answered');
    const firstResults = (first.json() as { results: PushResult[] }).results;
    assert.equal(firstResults[0].outcome, 'applied', 'the first change is applied');

    // The second change — with a revision that is older than the one the
    // record holds. The world is held by the server, so it goes to a
    // person.
    const second = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json', ...auth },
      payload: {
        mutations: [
          {
            mutationId: 'mut-conflict-second',
            workspaceId: STUDIO,
            model: 'treasury.invoice',
            recordId: 'tr-conflict-1',
            op: 'upsert',
            values: {
              invoice_no: 'INV-CONFLICT',
              customer: 'Kuroda Robotics KK',
              amount: '$99,000',
              due_date: '2026-06-16',
              status: 'Sent',
            },
            hlc: '1740000000010#0001@desktop',
            deviceId: 'desktop',
            baseRev: 0,
          },
        ],
      },
    });
    assert.equal(second.statusCode, 200, 'the second change is answered');
    const secondResults = (second.json() as { results: PushResult[] }).results;
    assert.equal(
      secondResults[0].outcome,
      'conflict_review',
      `the change of a world the server holds goes to a person: ${JSON.stringify(secondResults[0])}`
    );

    // The endpoint that lists the conflicts of the workspace.
    const conflicts = await app.inject({
      method: 'GET',
      url: `/api/sync/conflicts?workspaceId=${STUDIO}`,
      headers: auth,
    });
    assert.equal(conflicts.statusCode, 200, `the conflicts are listed: ${conflicts.body.slice(0, 300)}`);
    const listed = (
      conflicts.json() as {
        conflicts: Array<{ mutationId: string; outcome: string; model: string; recordId: string }>;
      }
    ).conflicts;
    assert.ok(
      listed.some((conflict) => conflict.mutationId === 'mut-conflict-second'),
      `the conflict is in the list: ${JSON.stringify(listed)}`
    );
    assert.equal(
      listed.find((conflict) => conflict.mutationId === 'mut-conflict-second')?.outcome,
      'conflict_review',
      'and it carries the outcome it has'
    );

    // The pull delivers the conflict as well — with its outcome.
    const pull = await app.inject({
      method: 'GET',
      url: `/api/sync/pull?workspaceId=${STUDIO}&limit=50`,
      headers: auth,
    });
    assert.equal(pull.statusCode, 200, 'the pull is answered');
    const deltas = (
      pull.json() as { deltas: Array<{ mutationId: string; outcome?: string }> }
    ).deltas;
    const delivered = deltas.find((delta) => delta.mutationId === 'mut-conflict-second');
    assert.ok(delivered, `the conflict is delivered by the pull: ${JSON.stringify(deltas)}`);
    assert.equal(delivered?.outcome, 'conflict_review', 'and it carries its outcome');

    // And the chain of the audit holds an entry of it — the protocol
    // declares that the authoritative policy emits an audit event.
    const audit = await app.inject({
      method: 'GET',
      url: `/api/audit/chain?workspaceId=${STUDIO}&limit=50`,
      headers: auth,
    });
    assert.equal(audit.statusCode, 200, `the chain is read: ${audit.body.slice(0, 200)}`);
    const entries = (
      audit.json() as { entries: Array<{ action: string; target: string; payload: string }> }
    ).entries;
    const entry = entries.find((item) => item.action === 'sync.conflict_review');
    assert.ok(entry, `the chain holds an entry of the conflict: ${JSON.stringify(entries.map((e) => e.action))}`);
    assert.match(entry?.target ?? '', /treasury\.invoice\/tr-conflict-1/, 'and it names the record');
  } finally {
    await app.close();
    db.close();
  }
});
