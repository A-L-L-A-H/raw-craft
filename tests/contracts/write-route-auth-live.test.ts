import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

/**
 * A route that acts refuses a caller it does not know.
 *
 * The gate of the write read the source of every route and looked for
 * the call of the gate. So it passed as long as the call was written
 * down — and a route that asked nobody passed it too, if the call was
 * somewhere else in the file.
 *
 * So the routes are asked here — as a caller that is nobody — and every
 * one of them has to refuse.
 */

/**
 * The routes that are open by design.
 *
 * They are the routes of the sign in and of the token — the caller is
 * not known yet, because the caller is what those routes ask for.
 */
const OPEN_BY_DESIGN: Array<{ route: string; why: string }> = [
  { route: '/api/auth/claim-admin', why: 'the caller claims the workspace' },
  { route: '/api/auth/login', why: 'the caller signs in' },
  { route: '/api/auth/register', why: 'the caller registers' },
  { route: '/api/auth/demo-login', why: 'the caller signs in with a demo account' },
  { route: '/api/auth/logout', why: 'the caller signs out' },
];

/** The routes that act, with the body they need. */
const WRITE_ROUTES: Array<{ method: string; route: string; body?: unknown }> = [
  { method: 'POST', route: '/api/addons/:slug/toggle', body: {} },
  { method: 'POST', route: '/api/orm/craft.work_item', body: {} },
  { method: 'PATCH', route: '/api/orm/craft.work_item/wi-1', body: {} },
  { method: 'DELETE', route: '/api/orm/craft.work_item/wi-1' },
  { method: 'POST', route: '/api/orm/craft.work_item/wi-1/action/advance_stage', body: {} },
  { method: 'PATCH', route: '/api/workspaces/ws-studio-zero/settings', body: {} },
  {
    method: 'POST',
    route: '/api/work-items',
    body: { destinationSlug: 'mission-yard', title: 'A work item' },
  },
  { method: 'PATCH', route: '/api/work-items/wi-1', body: {} },
  { method: 'DELETE', route: '/api/work-items/wi-1' },
  { method: 'POST', route: '/api/work-items/wi-1/handoff', body: {} },
  {
    method: 'POST',
    route: '/api/nexus/events',
    body: { fromWorldSlug: 'mission-yard', toWorldSlug: 'network', summary: 'An event' },
  },
  { method: 'PATCH', route: '/api/notifications/nt-1/read', body: {} },
  { method: 'POST', route: '/api/notifications/read-all', body: {} },
  { method: 'POST', route: '/api/workflows/runs', body: {} },
  { method: 'POST', route: '/api/workflows/runs/run-1/step', body: {} },
  { method: 'POST', route: '/api/workflows/runs/run-1/reset', body: {} },
  { method: 'POST', route: '/api/ai/stream', body: { prompt: 'A question' } },
  { method: 'POST', route: '/api/ai/agent-plan', body: { missionPrompt: 'A mission' } },
  { method: 'POST', route: '/api/ai/proposals/p-1/approve', body: {} },
  { method: 'POST', route: '/api/ai/proposals/p-1/reject', body: {} },
  { method: 'POST', route: '/api/marketplace/install', body: { pluginId: 'addon.signal_tower' } },
  {
    method: 'POST',
    route: '/api/marketplace/upload',
    body: {
      pluginId: 'addon.uploaded',
      wasmBase64: 'AGFzbQEAAAA=',
      sha256: 'a'.repeat(64),
    },
  },
  { method: 'POST', route: '/api/marketplace/addon.signal_tower/toggle', body: {} },
  { method: 'DELETE', route: '/api/marketplace/addon.signal_tower' },
  // The call of a module — the opcode says whether it changes the
  // workspace. Below three hundred it is a read, so it asks no caller.
  { method: 'POST', route: '/api/plugins/addon.signal_tower/wasm/invoke', body: { opcode: 300 } },
];

test('A route that acts refuses a caller it does not know', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
    installPlugins: ['addon.signal_tower', 'addon.observatory'],
  });

  try {
    await app.ready();

    // The workspace is claimed — so the mode is not the solo local one.
    //
    // In the solo local mode the workspace of one operator on one
    // machine is open on purpose: there is no session to ask for, and
    // the operator is the only one at the machine. So the routes are
    // asked after the claim — when a caller that is nobody is nobody,
    // and has to be refused.
    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(claim.statusCode, 201, 'the administrator is claimed');

    const accepted: string[] = [];
    const refusedWithoutAnswer: string[] = [];

    for (const probe of WRITE_ROUTES) {
      const response = await app.inject({
        method: probe.method,
        url: probe.route,
        payload: probe.body,
      });

      // A route that asks nobody answers with something that is not a
      // refusal — 200, 201, or 202.
      if (response.statusCode >= 200 && response.statusCode < 300) {
        accepted.push(`${probe.method} ${probe.route} -> ${response.statusCode}`);
      }
      // A route that asks nobody may also answer with a refusal that is
      // about something else — a bad body, or a record that is not
      // there. That refusal is a refusal of the body, not of the caller.
      if (response.statusCode === 400 || response.statusCode === 404) {
        refusedWithoutAnswer.push(`${probe.method} ${probe.route} -> ${response.statusCode}`);
      }
    }

    assert.deepEqual(
      accepted,
      [],
      `every route that acts refuses a caller it does not know: ${accepted.join(', ')}`
    );

    // And the refusal of the caller comes before the refusal of the
    // body — so a route that refuses the body of a caller it does not
    // know is a route that asked nobody.
    //
    // The routes that name a record that is not there refuse with a 404
    // whatever the caller is, so they are not asked about it.
    const withoutRecord = WRITE_ROUTES.filter(
      (probe) => !/wi-1|nt-1|run-1|p-1/.test(probe.route)
    );
    const refusedAsBody: string[] = [];
    for (const probe of withoutRecord) {
      const response = await app.inject({
        method: probe.method,
        url: probe.route,
        payload: probe.body,
      });
      if (response.statusCode === 400 || response.statusCode === 404) {
        refusedAsBody.push(`${probe.method} ${probe.route} -> ${response.statusCode}`);
      }
    }

    assert.deepEqual(
      refusedAsBody,
      [],
      `the refusal of the caller comes first: ${refusedAsBody.join(', ')}`
    );
  } finally {
    await app.close();
  }
});

/**
 * The routes of the sign in are open — they are what asks who the
 * caller is.
 *
 * So the gate above does not hold them to the rule of the others — and
 * this gate says they are open, so the exception does not grow by
 * accident.
 */
test('The routes of the sign in are open', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    for (const probe of OPEN_BY_DESIGN) {
      const response = await app.inject({
        method: 'POST',
        url: probe.route,
        payload: {},
      });
      assert.notEqual(
        response.statusCode,
        401,
        `${probe.route} is open — ${probe.why} — and it is not a refusal of the caller`
      );
      assert.notEqual(
        response.statusCode,
        403,
        `${probe.route} is open — ${probe.why} — and it is not a refusal of the caller`
      );
    }
  } finally {
    await app.close();
  }
});
