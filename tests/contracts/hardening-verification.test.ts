import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { claimedWorkspace } from './helpers/claimedWorkspace.ts';
import { createCraftKernel } from '../../packages/addons/src/index.ts';
import { SqliteControlPlaneStore } from '../../apps/api/src/bridge/controlPlaneStore.ts';
import { countChangedLines } from '../../apps/coding-agent/ts-cli/src/toolSandbox.ts';
import { CRAFT_I18N_CATALOGS } from '../../packages/ts-addon-i18n/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The hardening of the workspace holds.
 *
 * Every one of these was a way into the state of the workspace, or a way
 * to make the workspace say something it did not mean. The gate proves
 * they are all closed — so a change that opens one of them is reported
 * by the suite, and not by a person who finds it later.
 */
test('The hardening of the workspace holds', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
    installPlugins: ['addon.signal_tower', 'addon.observatory'],
    kernel: createCraftKernel(),
  });

  try {
    await app.ready();

    await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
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

    const store = new SqliteControlPlaneStore(db.raw, db.orm);

    // The state of the workspace is read by a caller that says who it is.
    const anonymous = await app.inject({
      method: 'GET',
      url: '/api/work-items?workspaceId=ws-studio-zero',
    });
    assert.equal(
      anonymous.statusCode,
      401,
      `an anonymous caller does not read the work items: ${anonymous.body.slice(0, 160)}`
    );

    // A workspace of no workspace is refused — and it is a 404, because
    // the workspace does not exist.
    const ghost = await app.inject({
      method: 'GET',
      url: '/api/work-items?workspaceId=ws-ghost',
    });
    assert.equal(
      ghost.statusCode,
      404,
      `a workspace of no workspace is refused: ${ghost.body.slice(0, 160)}`
    );
    assert.match(ghost.body, /WORKSPACE_NOT_FOUND/);

    // The chain of the audit answers with the names of the contract.
    await store.appendAuditEntry({
      workspaceId: 'ws-studio-zero',
      actorId: 'usr-owner',
      action: 'probe.action',
      target: 'probe',
      payload: { marker: 'PROBE' },
    });
    const chain = await app.inject({
      method: 'GET',
      url: '/api/audit/chain?workspaceId=ws-studio-zero',
      headers: authed,
    });
    const { entries } = chain.json() as {
      entries: Array<{ entryHash: string; prevHash: string; actorId: string }>;
    };
    assert.ok(entries.length > 0, 'the chain holds the entry that was written');
    for (const entry of entries) {
      assert.ok(entry.entryHash, 'the entry carries the hash of it');
      assert.ok(entry.prevHash, 'and the hash of the one before it');
      assert.ok(entry.actorId, 'and who acted');
    }

    // A clock that is too far ahead is refused.
    const drift = await store.applyLocalFirstMutations([
      {
        mutationId: 'm-future',
        model: 'craft.notification',
        recordId: 'n-future',
        workspaceId: 'ws-studio-zero',
        op: 'upsert',
        values: { title: 'x', body: 'b' },
        hlc: `${Date.now() + 3_600_000}#0001@web`,
        deviceId: 'web',
        baseRev: 0,
      },
    ]);
    assert.equal(
      drift.results[0].outcome,
      'rejected',
      `a clock that is too far ahead is refused: ${drift.results[0].reason ?? ''}`
    );

    // A change of one line is a change of one line.
    const before = Array.from({ length: 100 }, (_, i) => `line ${i + 1}`).join('\n');
    assert.equal(
      countChangedLines(before, before.replace('line 50', 'line 50\nline 50b')),
      1,
      'a line that was added is one line'
    );
    assert.equal(
      countChangedLines(before, before.replace('line 50', 'line fifty')),
      2,
      'a line that was changed is two lines'
    );

    // A site that is not part of the workspace is not answered.
    const stranger = await app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { origin: 'https://evil.example.com' },
    });
    assert.equal(
      stranger.headers['access-control-allow-origin'],
      undefined,
      'a site that was not named is not answered'
    );

    // The approval of a proposal is a change of the workspace.
    const proposalId = `p-hardening-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    db.raw
      .prepare(
        `INSERT INTO agent_proposals
         (id, workspace_id, agent_persona, mission_prompt, tool_name, tool_args_json, rationale, status, created_at)
         VALUES (?,?,?,?,?,?,?,?,?)`
      )
      .run(
        proposalId,
        'ws-foundry-nine',
        'coder',
        'do',
        'create_work_item',
        JSON.stringify({ title: 'x', destinationSlug: 'garage' }),
        'because',
        'pending',
        '2026-12-17T00:00:00Z'
      );
    const approve = await app.inject({
      method: 'POST',
      url: `/api/ai/proposals/${proposalId}/approve`,
      headers: authed,
      payload: { workspaceId: 'ws-studio-zero' },
    });
    assert.equal(
      approve.statusCode,
      403,
      `a proposal of another workspace is not approved: ${approve.body.slice(0, 160)}`
    );

    // The two locales hold the same keys.
    assert.equal(
      Object.keys(CRAFT_I18N_CATALOGS.en).length,
      Object.keys(CRAFT_I18N_CATALOGS.id).length,
      'the two locales hold the same keys'
    );
  } finally {
    await app.close();
    db.close();
  }
});
