import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';

/**
 * The interface language of a workspace is stored with the workspace.
 *
 * The switcher sent the language to the settings endpoint, but the endpoint
 * dropped it, so the choice only ever lived in the browser's local storage
 * and the catalogue claimed a persistence that did not exist.
 */
test('The interface language of a workspace is stored and read back', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    const workspaceId = 'ws-studio-zero';

    const initial = await app.inject({
      method: 'GET',
      url: `/api/workspaces/${workspaceId}/settings`,
    });
    assert.equal(initial.statusCode, 200);
    assert.equal(
      (initial.json() as { settings: { locale?: string } }).settings.locale,
      'en',
      'a workspace starts in English'
    );

    const updated = await app.inject({
      method: 'PATCH',
      url: `/api/workspaces/${workspaceId}/settings`,
      payload: { locale: 'id' },
    });
    assert.equal(updated.statusCode, 200);
    assert.equal(
      (updated.json() as { settings: { locale?: string } }).settings.locale,
      'id',
      'the language is stored with the workspace'
    );

    // Read it back through a fresh read, so the value has to come from the
    // database rather than from the request that wrote it.
    const reread = await app.inject({
      method: 'GET',
      url: `/api/workspaces/${workspaceId}/settings`,
    });
    assert.equal(reread.statusCode, 200);
    assert.equal(
      (reread.json() as { settings: { locale?: string } }).settings.locale,
      'id',
      'the stored language is read back'
    );

    const row = db.raw
      .prepare('SELECT "locale" FROM "craft_workspace_settings" WHERE "workspace_id" = ?')
      .get(workspaceId) as { locale: string } | undefined;
    assert.ok(row, 'the settings row must exist');
    assert.equal(row.locale, 'id', 'the language is stored in the record');

    // Switching back restores the first language.
    const reverted = await app.inject({
      method: 'PATCH',
      url: `/api/workspaces/${workspaceId}/settings`,
      payload: { locale: 'en' },
    });
    assert.equal(reverted.statusCode, 200);
    assert.equal(
      (reverted.json() as { settings: { locale?: string } }).settings.locale,
      'en'
    );
  } finally {
    await app.close();
    db.close();
  }
});

test('An unknown language leaves the stored one alone', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    const workspaceId = 'ws-studio-zero';

    await app.inject({
      method: 'PATCH',
      url: `/api/workspaces/${workspaceId}/settings`,
      payload: { locale: 'id' },
    });

    // The endpoint rejects a language it does not know, so the stored value
    // stays as it was.
    const rejected = await app.inject({
      method: 'PATCH',
      url: `/api/workspaces/${workspaceId}/settings`,
      payload: { locale: 'fr' },
    });
    assert.equal(rejected.statusCode, 400);

    const row = db.raw
      .prepare('SELECT "locale" FROM "craft_workspace_settings" WHERE "workspace_id" = ?')
      .get(workspaceId) as { locale: string } | undefined;
    assert.equal(row?.locale, 'id');
  } finally {
    await app.close();
    db.close();
  }
});
