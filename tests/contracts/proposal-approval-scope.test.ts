import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { createCraftKernel } from '../../packages/addons/src/index.ts';

/**
 * The approval of a proposal is a change of the workspace.
 *
 * The approval executes the tool of the proposal — so it is a change of
 * the workspace, and it passed the gate every change passes.
 *
 * The route did not ask — so a caller that was not signed in at all
 * could approve a proposal, and the tool of it was carried out.
 */
test('The approval of a proposal is a change of the workspace', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
    installPlugins: ['addon.signal_tower', 'addon.observatory'],
    kernel: createCraftKernel(),
  });

  try {
    await app.ready();

    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(claim.statusCode, 201, 'the administrator is claimed');

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'owner@craft.dev', password: 'supersecret1' },
    });
    const { token } = login.json() as { token: string };
    const authed = {
      authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    const seed = (id: string, workspaceId: string): void => {
      db.raw
        .prepare(
          `INSERT INTO agent_proposals
           (id, workspace_id, agent_persona, mission_prompt, tool_name, tool_args_json, rationale, status, created_at)
           VALUES (?,?,?,?,?,?,?,?,?)`
        )
        .run(
          id,
          workspaceId,
          'coder',
          'do something',
          'create_work_item',
          JSON.stringify({ title: 'An item', destinationSlug: 'garage' }),
          'because',
          'pending',
          '2026-12-17T00:00:00Z'
        );
    };

    // A caller that is not signed in at all.
    seed('p-anonymous', 'ws-studio-zero');
    const anonymous = await app.inject({
      method: 'POST',
      url: '/api/ai/proposals/p-anonymous/approve',
      headers: { 'Content-Type': 'application/json' },
      payload: { workspaceId: 'ws-studio-zero' },
    });
    assert.equal(
      anonymous.statusCode,
      401,
      `a caller that is not signed in cannot approve a proposal: ${anonymous.body.slice(0, 160)}`
    );

    // A caller that names another workspace.
    seed('p-other', 'ws-foundry-nine');
    const other = await app.inject({
      method: 'POST',
      url: '/api/ai/proposals/p-other/approve',
      headers: authed,
      payload: { workspaceId: 'ws-studio-zero' },
    });
    assert.equal(
      other.statusCode,
      403,
      `a proposal of another workspace is not approved: ${other.body.slice(0, 160)}`
    );

    // A caller that names no workspace at all.
    seed('p-unnamed', 'ws-studio-zero');
    const unnamed = await app.inject({
      method: 'POST',
      url: '/api/ai/proposals/p-unnamed/approve',
      headers: authed,
      payload: {},
    });
    assert.equal(
      unnamed.statusCode,
      400,
      `an approval that names no workspace is refused: ${unnamed.body.slice(0, 160)}`
    );

    // And the approval of a proposal of its own workspace is carried out.
    seed('p-own', 'ws-studio-zero');
    const own = await app.inject({
      method: 'POST',
      url: '/api/ai/proposals/p-own/approve',
      headers: authed,
      payload: { workspaceId: 'ws-studio-zero' },
    });
    assert.equal(
      own.statusCode,
      200,
      `the approval of a proposal of its own workspace is carried out: ${own.body.slice(0, 160)}`
    );
    const status = db.raw
      .prepare('SELECT status FROM agent_proposals WHERE id = ?')
      .get('p-own') as { status: string };
    assert.equal(status.status, 'executed', 'and the proposal was executed');
  } finally {
    await app.close();
    db.close();
  }
});
