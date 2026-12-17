import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

/**
 * The workspace always has its auth.
 *
 * The auth of the workspace was mounted only when the registry held a
 * row for it, or when the caller of the server asked for it.
 *
 * So a deployment that never installed it had no auth at all — and the
 * workspace behaved as though nobody had claimed it, whatever the
 * database said. Every route of the workspace answered whoever asked.
 *
 * The auth of the workspace is not an add-on that may be left out. It is
 * part of the workspace.
 */

test('The workspace has its auth without being asked for it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-auth-'));
  const databasePath = path.join(dir, 'craft.sqlite');

  try {
    // No `installAuth` — and a registry that holds no row for the auth.
    const db = new CraftDatabase(databasePath);
    try {
      // The mode says whether a password has been set — and not whether
      // the auth is mounted, because it always is.
      //
      // The workspace has no administrator yet, so it is the workspace of
      // one operator on one machine.
      assert.equal(
        db.identityMode,
        'solo-local',
        'the workspace is the workspace of one operator — it has no administrator yet'
      );

      const status = db.getIdentityStatus();
      assert.equal(status.authPluginInstalled, true, 'the auth of the workspace is there');
      assert.equal(status.activeAuthPluginId, 'auth.local', 'and it is the local one');
      assert.equal(status.claimed, false, 'and nobody has claimed it yet');
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * A workspace that has been claimed is not the workspace of one operator.
 *
 * The claim lives in the database. And the workspace used to believe it
 * was still the workspace of one operator on one machine whenever the
 * auth was not mounted — so the administrator of a claimed workspace was
 * never asked for a password.
 */
test('A workspace that has been claimed is not the workspace of one operator', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-claimed-'));
  const databasePath = path.join(dir, 'craft.sqlite');

  try {
    // The administrator is claimed.
    const first = new CraftDatabase(databasePath);
    try {
      assert.equal(first.identityMode, 'solo-local', 'the workspace has no administrator yet');
      assert.equal(first.getIdentityStatus().authPluginInstalled, true, 'and the auth is there');
      assert.equal(first.getIdentityStatus().claimed, false, 'and nobody has claimed it yet');

      const claim = first.auth?.claimAdmin({
        email: 'owner@craft.dev',
        name: 'Owner',
        password: 'supersecret1',
      });
      assert.ok(claim, 'the administrator is claimed');
    } finally {
      first.close();
    }

    // The workspace is opened again — and it knows it has been claimed.
    const second = new CraftDatabase(databasePath);
    try {
      const status = second.getIdentityStatus();
      assert.equal(status.claimed, true, 'the workspace knows it has been claimed');
      assert.equal(status.mode, 'auth-plugin', 'and it is not the solo local one');
    } finally {
      second.close();
    }

    // And the routes that hold the state of the workspace ask who the
    // caller is — because the workspace has an administrator.
    const { app } = await createCraftFastifyApp({
      dbPath: databasePath,
      serveWeb: false,
    });
    try {
      await app.ready();

      const workspaces = await app.inject({ method: 'GET', url: '/api/workspaces' });
      assert.equal(
        workspaces.statusCode,
        401,
        `the state of the workspace is asked of a caller that names nobody: ${workspaces.body.slice(0, 200)}`
      );
    } finally {
      await app.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * A workspace that nobody has claimed is the workspace of one operator.
 *
 * The solo local mode is the workspace of one operator on one machine —
 * and it is right that the routes are open then. But only THEN.
 */
test('A workspace that nobody has claimed is the workspace of one operator', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-unclaimed-'));
  const databasePath = path.join(dir, 'craft.sqlite');

  try {
    const { app } = await createCraftFastifyApp({
      dbPath: databasePath,
      serveWeb: false,
    });
    try {
      await app.ready();

      const status = await app.inject({ method: 'GET', url: '/api/auth/status' });
      assert.equal(status.statusCode, 200, 'the state of the auth is asked');
      const body = status.json() as {
        mode: string;
        claimed: boolean;
        authPluginInstalled: boolean;
      };
      assert.equal(body.claimed, false, 'nobody has claimed it');
      assert.equal(body.mode, 'solo-local', 'so it is the workspace of one operator');
      assert.equal(body.authPluginInstalled, true, 'and the auth of it is there');

      // And the routes are open — because there is one operator on this
      // machine, and no password has been set.
      const workspaces = await app.inject({ method: 'GET', url: '/api/workspaces' });
      assert.equal(
        workspaces.statusCode,
        200,
        `the workspace of one operator answers: ${workspaces.body.slice(0, 200)}`
      );
    } finally {
      await app.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
