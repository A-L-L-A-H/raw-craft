import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import { SqliteControlPlaneStore } from '../../apps/api/src/bridge/controlPlaneStore.ts';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const STORE = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneStore.ts');
const ROUTES = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'routes', 'syncComputeRoutes.ts');
const SDK = path.join(ROOT, 'packages', 'sdk', 'src', 'client.ts');

/**
 * The chain of the audit is the chain of one workspace.
 *
 * The chain was the chain of every workspace — so a caller of one
 * workspace read the whole body of the chain of every other workspace:
 * who acted, on what, and what they wrote.
 */
test('The chain of the audit is the chain of one workspace', async () => {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const store = new SqliteControlPlaneStore(db.raw, db.orm);
    await store.appendAuditEntry({
      workspaceId: 'ws-studio-zero',
      actorId: 'usr-mina',
      action: 'test.studio',
      target: 'target-studio',
      payload: { marker: 'STUDIO' },
    });
    await store.appendAuditEntry({
      workspaceId: 'ws-foundry-nine',
      actorId: 'usr-other',
      action: 'test.foundry',
      target: 'target-foundry',
      payload: { marker: 'FOUNDRY' },
    });

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    const { token } = login.json() as { token: string };

    const res = await app.inject({
      method: 'GET',
      url: '/api/audit/chain?workspaceId=ws-studio-zero',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, `the chain is read: ${res.body}`);

    const { entries } = res.json() as {
      entries: Array<{ workspaceId: string; action: string; payload: string }>;
    };
    assert.ok(entries.length >= 1, 'the chain of the workspace is not empty');
    for (const entry of entries) {
      assert.equal(
        entry.workspaceId,
        'ws-studio-zero',
        `the chain of one workspace carries an entry of another: ${entry.action}`
      );
      assert.doesNotMatch(
        entry.payload,
        /FOUNDRY/,
        'the payload of another workspace is not in the chain'
      );
    }
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The status of the compute bridge is not read by anybody who says
 * nothing.
 *
 * The status carried the head of the chain of the audit — so it carried
 * who acted, on what, and what they wrote. And the route was not a
 * route of the state of a workspace — so it answered with the head of
 * the chain of every workspace.
 */
test('The status of the compute bridge is not read by anybody who says nothing', async () => {
  // The auth plugin is installed, so the workspace is not the one of a
  // single operator — and a caller that says nothing is nobody.
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    const store = new SqliteControlPlaneStore(db.raw, db.orm);
    await store.appendAuditEntry({
      workspaceId: 'ws-studio-zero',
      actorId: 'usr-mina',
      action: 'secret.action',
      target: 'payroll',
      payload: { ssn: '123-45-6789' },
    });

    const anonymous = await app.inject({ method: 'GET', url: '/api/compute/status' });
    assert.equal(
      anonymous.statusCode,
      401,
      `the status is not read without a caller: ${anonymous.body}`
    );
    assert.doesNotMatch(
      anonymous.body,
      /123-45-6789/,
      'the payload of the audit is not in the answer of an anonymous caller'
    );

    // And a caller of one workspace does not read the head of another.
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    const { token } = login.json() as { token: string };

    const other = await app.inject({
      method: 'GET',
      url: '/api/compute/status?workspaceId=ws-foundry-nine',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(other.statusCode, 200, `the status is read: ${other.body}`);
    assert.equal(
      (other.json() as { auditChainHead: unknown }).auditChainHead,
      null,
      'the head of the chain of another workspace is not the head of this one'
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The entries of the chain carry the names the contract says.
 *
 * They were read as they are stored — so the names were the names of
 * the columns of the table. But the client and the panel read the names
 * of the contract. So every name was missing and the panel showed a
 * ledger of empty cells.
 */
test('The entries of the chain carry the names the contract says', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    await store.appendAuditEntry({
      workspaceId: 'ws-studio-zero',
      actorId: 'usr-mina',
      action: 'test.action',
      target: 'target-1',
      payload: { index: 1 },
    });

    const entries = store.listAuditEntries(10, 'ws-studio-zero');
    assert.equal(entries.length, 1, 'the entry was written');

    const entry = entries[0];
    assert.equal(entry.id, '1', 'the entry has an identity');
    assert.equal(entry.seq, 1, 'and a place in the chain');
    assert.equal(entry.workspaceId, 'ws-studio-zero', 'and the workspace it is of');
    assert.equal(entry.actorId, 'usr-mina', 'and who acted');
    assert.equal(entry.action, 'test.action', 'and what they did');
    assert.equal(entry.target, 'target-1', 'and what they did it to');
    assert.equal(entry.payload, '{"index":1}', 'and what they wrote');
    assert.equal(entry.prevHash, '0'.repeat(64), 'and the entry before it');
    assert.equal(entry.entryHash.length, 64, 'and the hash of the entry');
    assert.ok(entry.createdAt.length > 0, 'and the moment it happened');

    // The names of the row of the table are not the names of the answer.
    assert.equal(
      (entry as unknown as Record<string, unknown>).entry_hash,
      undefined,
      'the names of the table are not the names of the answer'
    );
  } finally {
    db.close();
  }
});

/**
 * The chain of one workspace is still a chain.
 *
 * The head is read for the workspace the entry belongs to, so a caller
 * of one workspace cannot see the head of another — and the entries of
 * one workspace still point at the entry before them.
 */
test('The chain of one workspace is still a chain', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    for (let i = 0; i < 5; i += 1) {
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: 'usr-mina',
        action: 'test.action',
        target: `target-${i}`,
        payload: { index: i },
      });
    }

    const entries = db.raw
      .prepare(
        'SELECT seq, previous_hash, entry_hash FROM audit_hash_chain ORDER BY seq ASC'
      )
      .all() as Array<{ seq: number; previous_hash: string; entry_hash: string }>;

    let expectedPrevious = '0'.repeat(64);
    for (const entry of entries) {
      assert.equal(
        entry.previous_hash,
        expectedPrevious,
        `the entry ${entry.seq} does not point at the one before it`
      );
      expectedPrevious = entry.entry_hash;
    }
  } finally {
    db.close();
  }
});

/**
 * The list of the chain names the workspace.
 *
 * The route names it, and the client names it — and the key of the
 * query carries it, so the chain of one workspace is not served from
 * the cache of another.
 */
test('The list of the chain names the workspace', () => {
  const routes = fs.readFileSync(ROUTES, 'utf8');
  const sdk = fs.readFileSync(SDK, 'utf8');

  assert.match(
    routes,
    /audit\/chain[\s\S]*?workspaceOf\(asQuery\(req\)\.workspaceId\)/,
    'the route names the workspace'
  );
  assert.match(
    routes,
    /listAuditEntries\(limit, workspace\.workspaceId\)/,
    'and the chain is of that workspace'
  );
  assert.match(
    sdk,
    /listAuditChain: \(workspaceId: string\) =>/,
    'the client names the workspace'
  );
  assert.match(
    sdk,
    /\/api\/audit\/chain\?workspaceId=\$\{encodeURIComponent\(workspaceId\)\}/,
    'and the request carries it'
  );
});

/**
 * The store reads the chain of one workspace.
 *
 * Without a workspace the list was of every workspace — so the chain of
 * one workspace was the chain of every workspace.
 */
test('The store reads the chain of one workspace', () => {
  const store = fs.readFileSync(STORE, 'utf8');

  assert.match(
    store,
    /listAuditEntries\(limit = 50, workspaceId\?: string\)/,
    'the list of the chain names the workspace'
  );
  assert.match(
    store,
    /SELECT \* FROM audit_hash_chain WHERE workspace_id = \? ORDER BY seq DESC LIMIT \?/,
    'and the chain it reads is of that workspace'
  );
});
