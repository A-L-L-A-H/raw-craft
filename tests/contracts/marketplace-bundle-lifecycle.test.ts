import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { UNIVERSE_99_BUNDLE_ID } from '../../apps/api/src/plugins/marketplaceCatalog.ts';

/**
 * The bundle of the worlds is a plugin of its own.
 *
 * It used to be written only as the plugins it holds, so the catalogue
 * reported it as installed while there was no record of it — and it could
 * neither be uninstalled nor toggled.
 */
test('The bundle of the worlds is a plugin of its own', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const installed = await app.inject({
      method: 'POST',
      url: '/api/marketplace/install',
      headers: { 'Content-Type': 'application/json' },
      payload: { pluginId: UNIVERSE_99_BUNDLE_ID, workspaceId: 'ws-studio-zero' },
    });
    assert.equal(installed.statusCode, 201, 'the bundle is installed');

    // It is a record of its own: the catalogue says it is installed, and
    // the module of it is loaded.
    const catalogue = await app.inject({ method: 'GET', url: '/api/marketplace/catalog' });
    const listed = (await catalogue.json()) as {
      catalog: Array<{ id: string; installed: boolean; enabled: boolean }>;
    };
    const bundle = listed.catalog.find((entry) => entry.id === UNIVERSE_99_BUNDLE_ID);
    assert.ok(bundle, 'the bundle is in the catalogue');
    assert.equal(bundle?.installed, true, 'the bundle is installed');
    assert.equal(bundle?.enabled, true, 'the bundle is enabled');

    const plugins = await app.inject({ method: 'GET', url: '/api/plugins' });
    const modules = (await plugins.json()) as {
      wasmModules: Array<{ pluginId: string }>;
    };
    assert.ok(
      modules.wasmModules.some((module) => module.pluginId === UNIVERSE_99_BUNDLE_ID),
      'the module of the bundle is loaded'
    );

    // And it can be uninstalled.
    const removed = await app.inject({
      method: 'DELETE',
      url: `/api/marketplace/${UNIVERSE_99_BUNDLE_ID}?workspaceId=ws-studio-zero`,
    });
    assert.equal(
      removed.statusCode,
      200,
      `the bundle is uninstalled: ${removed.body}`
    );
  } finally {
    await app.close();
  }
});
