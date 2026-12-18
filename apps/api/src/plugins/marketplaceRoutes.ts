import type { FastifyInstance } from 'fastify';
import {
  decodeWasmBase64,
  encodeWasmBase64,
  isValidWorldSlug,
  getExpansionWorldBySlug,
  type InstalledPluginRecord,
} from '@craft/kernel';
import { ALL_CATALOG_ADDONS } from '@craft/addons';
import type { CraftDatabase } from '../db.ts';
import { craftEventBus } from '../realtime/eventBus.ts';
import {
  LOCAL_AUTH_PLUGIN_ID,
  mountLocalAuthPlugin,
  unmountLocalAuthPlugin,
} from './localAuthPlugin.ts';
import { observatoryServerPlugin } from './observatoryPlugin.ts';
import {
  CraftServerPluginHost,
  createRequestRbacHelpers,
  extractBearerToken,
} from './pluginHost.ts';
import { signalTowerServerPlugin } from './signalTowerPlugin.ts';
import { CraftWasmBackendHost, computeWasmSha256Hex } from './wasmRuntimeHost.ts';
import {
  getMarketplaceArtifact,
  listMarketplaceCatalog,
  UNIVERSE_99_BUNDLE_ID,
} from './marketplaceCatalog.ts';

function defaultWs(val: unknown): string {
  return typeof val === 'string' && val.trim() ? val.trim() : 'ws-studio-zero';
}

/**
 * The workspace a caller may reach.
 *
 * The Bazaar installs a module into a workspace and enables the worlds of
 * it — so the name of the workspace has to be one that is there. Without
 * that check a caller could put a module into a workspace of its own
 * making, and the settings of that workspace would be written — so the
 * workspace came into being by asking for the Bazaar of it, and every
 * record of it would be a record of a workspace that nothing else
 * reaches.
 */
function isKnownWorkspace(db: CraftDatabase, workspaceId: string): boolean {
  return db.listWorkspaces().some((workspace) => workspace.id === workspaceId);
}

/**
 * The routes of the companion plugins are bound.
 *
 * The route of a plugin is a route of the workspace — and it is bound
 * whether the plugin is installed or not, so the answer of it can say
 * that the capability is missing.
 */
function bindCompanionRoutes(pluginHost: CraftServerPluginHost): void {
  pluginHost.bindRoutes(observatoryServerPlugin);
  pluginHost.bindRoutes(signalTowerServerPlugin);
}

function mountServerCompanionPlugin(
  addonId: string,
  pluginHost: CraftServerPluginHost
): void {
  if (addonId === 'addon.signal_tower') {
    pluginHost.register(signalTowerServerPlugin);
  } else if (addonId === 'addon.observatory') {
    pluginHost.register(observatoryServerPlugin);
  }
}

function unmountServerCompanionPlugin(
  addonId: string,
  pluginHost: CraftServerPluginHost
): void {
  if (addonId === 'addon.signal_tower') {
    pluginHost.unregister(signalTowerServerPlugin.id);
  } else if (addonId === 'addon.observatory') {
    pluginHost.unregister(observatoryServerPlugin.id);
  }
}

export async function hydrateMarketplaceRuntime(
  db: CraftDatabase,
  pluginHost: CraftServerPluginHost,
  wasmHost: CraftWasmBackendHost
): Promise<void> {
  const installed = db.listInstalledPlugins();
  for (const rec of installed) {
    if (!rec.enabled) continue;
    const artifact = getMarketplaceArtifact(rec.id);
    if (artifact) {
      // The catalogue is shipped by the server, so the module keeps the
      // capabilities it declares.
      await wasmHost.registerVerifiedModule(artifact.id, artifact.wasmBytes, artifact.sha256, {
        trusted: true,
      });
    } else {
      // A module that was uploaded is not in the catalogue, so its bytes are
      // read back from the database and put into the host again.
      //
      // It is not trusted: it names its own capabilities, and an uploader
      // would have granted itself the right to write the workspace.
      const uploadedBytes = db.readInstalledPluginModule(rec.id);
      if (uploadedBytes) {
        await wasmHost.registerVerifiedModule(rec.id, uploadedBytes, rec.sha256, {
          trusted: false,
        });
      }
    }
    mountServerCompanionPlugin(rec.id, pluginHost);
  }

  // The routes of the plugins are BOUND — and not only when the plugin
  // is installed.
  //
  // They were bound with the plugin — so a workspace that never
  // installed the Observatory had no route of it at all, and the
  // request was answered with a 404. But the contract of the routes
  // names it, so a client that follows the contract asks a route that
  // does not exist, and it is told "the record is not there" for a
  // capability that the workspace simply does not have.
  //
  // So the route is there, and it says that the capability is missing
  // — a 501 with the code of it, so a client can tell the difference
  // between "not there" and "not installed".
  bindCompanionRoutes(pluginHost);
}

/**
 * The bytes of an installed plugin, whether it shipped or was uploaded.
 *
 * A plugin from the catalogue carries its module in the server, so the
 * artefact holds the bytes. An uploaded plugin carries its module in the
 * database, so the bytes are read back from there.
 */
async function resolvePluginModule(
  pluginId: string,
  db: CraftDatabase,
  wasmHost: CraftWasmBackendHost
): Promise<{ sha256: string; wasmBytes: Uint8Array } | null> {
  const artifact = getMarketplaceArtifact(pluginId);
  if (artifact) {
    return { sha256: artifact.sha256, wasmBytes: artifact.wasmBytes };
  }
  const uploaded = db.readInstalledPluginModule(pluginId);
  if (uploaded) {
    const record = db.listInstalledPlugins().find((p) => p.id === pluginId);
    return { sha256: record?.sha256 ?? '', wasmBytes: uploaded };
  }
  return null;
}

async function installSinglePlugin(
  pluginId: string,
  workspaceId: string,
  db: CraftDatabase,
  pluginHost: CraftServerPluginHost,
  wasmHost: CraftWasmBackendHost,
  options: { skipResync?: boolean } = {}
): Promise<InstalledPluginRecord> {
  const artifact = getMarketplaceArtifact(pluginId);
  const module = await resolvePluginModule(pluginId, db, wasmHost);
  if (!artifact && !module) {
    throw new Error(`Unknown plugin "${pluginId}" in Bazaar Marketplace.`);
  }

  // Verify SHA-256 & WebAssembly binary validity, then load into WASM host
  if (module) {
    // Only the catalogue of the server is trusted, because the server
    // ships it. A module that was uploaded names its own capabilities, so
    // it is given none — otherwise an uploader granted itself the right
    // to write the workspace by installing what it had uploaded.
    await wasmHost.registerVerifiedModule(pluginId, module.wasmBytes, module.sha256, {
      trusted: artifact !== undefined,
    });
  }

  if (pluginId === LOCAL_AUTH_PLUGIN_ID) {
    mountLocalAuthPlugin(db, { seedDemoOperators: true });
  } else if (artifact?.addonManifest) {
    db.kernel.registerAddon(artifact.addonManifest, { replace: true });
    if (!options.skipResync) {
      db.resyncSchemaAndSeeds();
    }
    mountServerCompanionPlugin(pluginId, pluginHost);
  }

  const existingRecord = db.listInstalledPlugins().find((p) => p.id === pluginId);
  const record = db.persistInstalledPlugin({
    id: pluginId,
    name: artifact?.name ?? existingRecord?.name ?? pluginId,
    version: artifact?.version ?? existingRecord?.version ?? '0.0.0',
    kind: artifact?.kind ?? existingRecord?.kind ?? 'third-party',
    worldSlug: artifact?.worldSlug ?? existingRecord?.worldSlug ?? null,
    enabled: true,
    coreProtected: artifact?.coreProtected ?? false,
    sha256: module?.sha256 ?? existingRecord?.sha256 ?? '',
    sizeBytes: module?.wasmBytes.byteLength ?? existingRecord?.sizeBytes ?? 0,
    wasmBytes: module?.wasmBytes,
    source: artifact ? 'catalog' : 'upload',
  });

  const worldSlug = artifact?.worldSlug ?? existingRecord?.worldSlug ?? null;
  if (worldSlug && !options.skipResync) {
    const settings = db.getWorkspaceSettings(workspaceId);
    if (isValidWorldSlug(worldSlug)) {
      const nextWorlds = Array.from(new Set([...settings.enabledWorlds, worldSlug]));
      db.updateWorkspaceSettings(workspaceId, { enabledWorlds: nextWorlds });
    } else if (getExpansionWorldBySlug(worldSlug)) {
      const nextSubs = Array.from(
        new Set([...(settings.enabledSubWorlds ?? []), worldSlug])
      );
      db.updateWorkspaceSettings(workspaceId, { enabledSubWorlds: nextSubs });
    }
  }

  return record;
}

export function registerMarketplaceRoutes(
  fastify: FastifyInstance,
  db: CraftDatabase,
  pluginHost: CraftServerPluginHost,
  wasmHost: CraftWasmBackendHost
): void {
  pluginHost.bindRoutes(signalTowerServerPlugin);
  pluginHost.bindRoutes(observatoryServerPlugin);

  const { enforceMutationAuth, enforceReadAuth } = createRequestRbacHelpers(db);

  fastify.get('/api/marketplace/catalog', (_request, reply) => {
    const catalog = listMarketplaceCatalog(db);
    return reply.send({
      catalog,
      identity: db.getIdentityStatus(),
      installedPlugins: db.listInstalledPlugins(),
    });
  });

  /**
   * Installs a module somebody uploaded.
   *
   * The Bazaar only knew the plugins that shipped with the workspace, so a
   * module built elsewhere could not be installed at all. The module is
   * offered as bytes together with the digest of those bytes, and the digest
   * is checked before anything is loaded, so a module that was changed on the
   * way here is refused rather than run.
   */
  fastify.post('/api/marketplace/upload', async (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    try {
      const body = (request.body ?? {}) as {
        pluginId?: unknown;
        name?: unknown;
        version?: unknown;
        wasmBase64?: unknown;
        sha256?: unknown;
        worldSlug?: unknown;
        workspaceId?: unknown;
      };

      const pluginId = typeof body.pluginId === 'string' ? body.pluginId.trim() : '';
      const wasmBase64 = typeof body.wasmBase64 === 'string' ? body.wasmBase64.trim() : '';
      const expectedSha256 = typeof body.sha256 === 'string' ? body.sha256.trim().toLowerCase() : '';
      const workspaceId = defaultWs(body.workspaceId);
      // The workspace has to be one of this workspace.
      //
      // The Bazaar did not ask — so a caller could put a module into a
      // workspace of its own making, and the settings of that workspace
      // would be written.
      if (!isKnownWorkspace(db, workspaceId)) {
        // The workspace is not in the registry — so it does not exist,
        // and the answer says so with a 404.
        //
        // It used to be a 403, which says "it is not yours" — and a
        // caller that named a workspace that had never existed could not
        // tell a mistake of its own from a refusal.
        return reply.code(404).send({
          error: `The workspace "${workspaceId}" does not exist.`,
          code: 'WORKSPACE_NOT_FOUND',
        });
      }

      if (!pluginId) {
        return reply.code(400).send({ error: 'pluginId is required.' });
      }
      if (!wasmBase64) {
        return reply.code(400).send({ error: 'wasmBase64 is required.' });
      }
      if (!/^[a-f0-9]{64}$/.test(expectedSha256)) {
        return reply.code(400).send({
          error: 'sha256 must be the 64 character hex digest of the module.',
          code: 'WASM_DIGEST_REQUIRED',
        });
      }
      if (!/^addon\.[a-z0-9._-]+$/i.test(pluginId) && !/^[a-z0-9][a-z0-9._-]*$/i.test(pluginId)) {
        return reply.code(400).send({ error: 'pluginId has an unusable form.', code: 'WASM_BAD_PLUGIN_ID' });
      }
      if (getMarketplaceArtifact(pluginId)) {
        return reply.code(409).send({
          error: `Plugin "${pluginId}" is part of the shipped catalogue and cannot be replaced by an upload.`,
          code: 'WASM_PLUGIN_ID_RESERVED',
        });
      }

      const wasmBytes = decodeWasmBase64(wasmBase64);
      if (wasmBytes.byteLength === 0) {
        return reply.code(400).send({ error: 'The uploaded module is empty.', code: 'WASM_EMPTY' });
      }

      // The digest is checked before the module is looked at, so a module
      // that was changed on the way here never reaches the host.
      const actualSha256 = computeWasmSha256Hex(wasmBytes);
      if (actualSha256 !== expectedSha256) {
        return reply.code(400).send({
          error: `SHA-256 mismatch: the module hashes to ${actualSha256}.`,
          code: 'WASM_DIGEST_MISMATCH',
        });
      }

      // The host verifies the digest again and refuses a binary that is not
      // a valid WebAssembly module.
      // The module is not trusted: it names its own capabilities, and an
      // uploader would have granted itself the right to write the
      // workspace and to publish on the bus. The right is given by the
      // server, so an uploaded module starts with nothing.
      const module = await wasmHost.registerVerifiedModule(pluginId, wasmBytes, expectedSha256, {
        trusted: false,
      });

      const worldSlug =
        typeof body.worldSlug === 'string' && body.worldSlug.trim()
          ? body.worldSlug.trim()
          : module.descriptor.worldSlug ?? null;

      const installed = db.persistInstalledPlugin({
        id: pluginId,
        name:
          typeof body.name === 'string' && body.name.trim()
            ? body.name.trim()
            : module.descriptor.name,
        version:
          typeof body.version === 'string' && body.version.trim()
            ? body.version.trim()
            : module.descriptor.version,
        kind: 'third-party',
        worldSlug,
        enabled: true,
        coreProtected: false,
        sha256: actualSha256,
        sizeBytes: wasmBytes.byteLength,
        wasmBytes,
        source: 'upload',
      });

      craftEventBus.publish({
        type: 'nexus:event',
        workspaceId,
        summary: `Bazaar installed uploaded module ${installed.name} (${actualSha256.slice(0, 12)})`,
      });

      return reply.code(201).send({
        installed,
        plugin: {
          pluginId: module.pluginId,
          sha256: module.sha256,
          sizeBytes: module.sizeBytes,
          abiVersion: module.abiVersion,
          capabilities: module.capabilities,
          descriptor: module.descriptor,
        },
        settings: db.getWorkspaceSettings(workspaceId),
        identity: db.getIdentityStatus(),
        installedPlugins: db.listInstalledPlugins(),
        catalog: listMarketplaceCatalog(db),
      });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Module upload failed' });
    }
  });

  fastify.post('/api/marketplace/install', async (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    try {
      const body = (request.body ?? {}) as { pluginId?: unknown; workspaceId?: unknown };
      const pluginId = typeof body.pluginId === 'string' ? body.pluginId.trim() : '';
      const workspaceId = defaultWs(body.workspaceId);
      // The workspace has to be one of this workspace.
      if (!isKnownWorkspace(db, workspaceId)) {
        // The workspace is not in the registry — so it does not exist,
        // and the answer says so with a 404.
        //
        // It used to be a 403, which says "it is not yours" — and a
        // caller that named a workspace that had never existed could not
        // tell a mistake of its own from a refusal.
        return reply.code(404).send({
          error: `The workspace "${workspaceId}" does not exist.`,
          code: 'WORKSPACE_NOT_FOUND',
        });
      }
      if (!pluginId) {
        return reply.code(400).send({ error: 'pluginId is required.' });
      }

      if (pluginId === UNIVERSE_99_BUNDLE_ID) {
        const installedRecords: InstalledPluginRecord[] = [];
        const newPrimaryWorlds: string[] = [];
        const newSubWorlds: string[] = [];

        for (const addon of ALL_CATALOG_ADDONS) {
          if (addon.id === 'craft.base') continue;
          const rec = await installSinglePlugin(addon.id, workspaceId, db, pluginHost, wasmHost, {
            skipResync: true,
          });
          installedRecords.push(rec);
          if (addon.worldSlug) {
            if (isValidWorldSlug(addon.worldSlug)) {
              newPrimaryWorlds.push(addon.worldSlug);
            } else if (getExpansionWorldBySlug(addon.worldSlug)) {
              newSubWorlds.push(addon.worldSlug);
            }
          }
        }

        db.resyncSchemaAndSeeds();

        // The bundle is a plugin of its own, and it is written as one.
        //
        // It used to be written only as the plugins it holds, so the
        // catalogue reported it as installed while there was no record of
        // it — and it could neither be uninstalled nor toggled.
        const bundleArtifact = getMarketplaceArtifact(UNIVERSE_99_BUNDLE_ID);
        const bundleRecord = db.persistInstalledPlugin({
          id: UNIVERSE_99_BUNDLE_ID,
          name: bundleArtifact?.name ?? 'Full 99-World Universe Bundle',
          version: bundleArtifact?.version ?? '1.0.0',
          kind: 'bundle',
          worldSlug: null,
          enabled: true,
          coreProtected: false,
          sha256: bundleArtifact?.sha256 ?? '',
          sizeBytes: bundleArtifact?.wasmBytes?.byteLength ?? 0,
          wasmBytes: bundleArtifact?.wasmBytes,
          source: 'catalog',
        });
        if (bundleArtifact) {
          await wasmHost.registerVerifiedModule(
            UNIVERSE_99_BUNDLE_ID,
            bundleArtifact.wasmBytes,
            bundleArtifact.sha256,
            { trusted: true }
          );
        }

        const currentSettings = db.getWorkspaceSettings(workspaceId);
        const settings = db.updateWorkspaceSettings(workspaceId, {
          enabledWorlds: Array.from(new Set([...currentSettings.enabledWorlds, ...newPrimaryWorlds])),
          enabledSubWorlds: Array.from(
            new Set([...(currentSettings.enabledSubWorlds ?? []), ...newSubWorlds])
          ),
          progressiveMode: 'full-99',
        });

        craftEventBus.publish({
          type: 'nexus:event',
          workspaceId,
          summary: `Bazaar installed full 99-World Universe bundle (${installedRecords.length} plugins verified via SHA-256 WASM).`,
        });

        return reply.code(201).send({
          installed: bundleRecord,
          installedCount: installedRecords.length,
          settings,
          identity: db.getIdentityStatus(),
          installedPlugins: db.listInstalledPlugins(),
          catalog: listMarketplaceCatalog(db),
        });
      }

      const installed = await installSinglePlugin(pluginId, workspaceId, db, pluginHost, wasmHost);
      craftEventBus.publish({
        type: 'nexus:event',
        workspaceId,
        summary: `Bazaar installed WASM plugin ${installed.name} (${installed.sha256.slice(0, 12)})`,
      });

      return reply.code(201).send({
        installed,
        settings: db.getWorkspaceSettings(workspaceId),
        identity: db.getIdentityStatus(),
        installedPlugins: db.listInstalledPlugins(),
        catalog: listMarketplaceCatalog(db),
      });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Plugin installation failed' });
    }
  });

  fastify.post('/api/marketplace/:pluginId/toggle', async (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    try {
      const params = (request.params ?? {}) as { pluginId?: string };
      const body = (request.body ?? {}) as { enabled?: unknown; workspaceId?: unknown };
      const pluginId = String(params.pluginId ?? '').trim();
      const workspaceId = defaultWs(body.workspaceId);
      // The workspace has to be one of this workspace.
      if (!isKnownWorkspace(db, workspaceId)) {
        // The workspace is not in the registry — so it does not exist,
        // and the answer says so with a 404.
        //
        // It used to be a 403, which says "it is not yours" — and a
        // caller that named a workspace that had never existed could not
        // tell a mistake of its own from a refusal.
        return reply.code(404).send({
          error: `The workspace "${workspaceId}" does not exist.`,
          code: 'WORKSPACE_NOT_FOUND',
        });
      }
      const existing = db.listInstalledPlugins().find((p) => p.id === pluginId);
      if (!existing) {
        return reply.code(404).send({ error: `Plugin "${pluginId}" is not installed.` });
      }
      const nextEnabled = typeof body.enabled === 'boolean' ? body.enabled : !existing.enabled;
      const updated = db.setInstalledPluginEnabled(pluginId, nextEnabled);
      if (!updated) {
        return reply.code(404).send({ error: `Plugin "${pluginId}" not found.` });
      }

      if (pluginId === LOCAL_AUTH_PLUGIN_ID) {
        if (nextEnabled) {
          const artifact = getMarketplaceArtifact(pluginId);
          if (artifact) {
            // The catalogue is shipped by the server, so the module keeps
            // the capabilities it declares.
            await wasmHost.registerVerifiedModule(
              artifact.id,
              artifact.wasmBytes,
              artifact.sha256,
              { trusted: true }
            );
          }
          mountLocalAuthPlugin(db, { seedDemoOperators: true });
        } else {
          unmountLocalAuthPlugin(db, false);
          wasmHost.unregisterModule(pluginId);
        }
      } else {
        const artifact = getMarketplaceArtifact(pluginId);
        if (nextEnabled) {
          // An uploaded module is read back from the database, so enabling it
          // works the same way for a shipped and an uploaded plugin.
          const module = await resolvePluginModule(pluginId, db, wasmHost);
          if (module) {
            // The catalogue of the server keeps the capabilities it
            // declares; a module that was uploaded is given none.
            //
            // The capabilities used to be dropped whichever module it was,
            // so a plugin that was disabled and enabled again was listed
            // as active while every call of it was refused.
            await wasmHost.registerVerifiedModule(pluginId, module.wasmBytes, module.sha256, {
              trusted: artifact !== undefined,
            });
          }
          if (artifact?.addonManifest) {
            db.kernel.registerAddon(artifact.addonManifest, { replace: true });
            db.resyncSchemaAndSeeds();
            mountServerCompanionPlugin(pluginId, pluginHost);
          }
        } else {
          unmountServerCompanionPlugin(pluginId, pluginHost);
          wasmHost.unregisterModule(pluginId);
          db.kernel.unregisterAddon(pluginId);
        }

        const toggledWorldSlug = artifact?.worldSlug ?? existing.worldSlug ?? null;
        if (toggledWorldSlug) {
          const settings = db.getWorkspaceSettings(workspaceId);
          if (isValidWorldSlug(toggledWorldSlug)) {
            const nextWorlds = nextEnabled
              ? Array.from(new Set([...settings.enabledWorlds, toggledWorldSlug]))
              : settings.enabledWorlds.filter((s) => s !== toggledWorldSlug);
            db.updateWorkspaceSettings(workspaceId, { enabledWorlds: nextWorlds });
          } else if (getExpansionWorldBySlug(toggledWorldSlug)) {
            const subs = settings.enabledSubWorlds ?? [];
            const nextSubs = nextEnabled
              ? Array.from(new Set([...subs, toggledWorldSlug]))
              : subs.filter((s) => s !== toggledWorldSlug);
            db.updateWorkspaceSettings(workspaceId, { enabledSubWorlds: nextSubs });
          }
        }
      }

      return reply.send({
        plugin: updated,
        settings: db.getWorkspaceSettings(workspaceId),
        identity: db.getIdentityStatus(),
        installedPlugins: db.listInstalledPlugins(),
        catalog: listMarketplaceCatalog(db),
      });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Unable to toggle plugin' });
    }
  });

  fastify.delete('/api/marketplace/:pluginId', (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    try {
      const params = (request.params ?? {}) as { pluginId?: string };
      const query = (request.query ?? {}) as { purgeData?: unknown; workspaceId?: unknown };
      const pluginId = String(params.pluginId ?? '').trim();
      const purgeData = query.purgeData === 'true' || query.purgeData === true;
      const workspaceId = defaultWs(query.workspaceId);
      // The workspace has to be one of this workspace.
      if (!isKnownWorkspace(db, workspaceId)) {
        // The workspace is not in the registry — so it does not exist,
        // and the answer says so with a 404.
        //
        // It used to be a 403, which says "it is not yours" — and a
        // caller that named a workspace that had never existed could not
        // tell a mistake of its own from a refusal.
        return reply.code(404).send({
          error: `The workspace "${workspaceId}" does not exist.`,
          code: 'WORKSPACE_NOT_FOUND',
        });
      }

      const artifact = getMarketplaceArtifact(pluginId);
      const installedRecord = db.listInstalledPlugins().find((p) => p.id === pluginId);

      // The record is removed first, and the module is unmounted only when
      // the removal happened.
      //
      // The module used to be unmounted before the removal was tried, so a
      // removal that was refused — a plugin of the kernel of the workspace
      // — still unmounted the module. The plugin was then listed as
      // installed and enabled, while every call of it was refused until
      // the server was started again.
      const removed = db.removeInstalledPlugin(pluginId, { purgeData });
      if (!removed) {
        return reply.code(404).send({ error: `Plugin "${pluginId}" is not installed.` });
      }

      if (pluginId === LOCAL_AUTH_PLUGIN_ID) {
        unmountLocalAuthPlugin(db, purgeData);
      } else {
        unmountServerCompanionPlugin(pluginId, pluginHost);
      }
      wasmHost.unregisterModule(pluginId);

      const removedWorldSlug = artifact?.worldSlug ?? installedRecord?.worldSlug ?? null;
      if (removedWorldSlug) {
        const settings = db.getWorkspaceSettings(workspaceId);
        if (isValidWorldSlug(removedWorldSlug)) {
          db.updateWorkspaceSettings(workspaceId, {
            enabledWorlds: settings.enabledWorlds.filter((s) => s !== removedWorldSlug),
          });
        } else if (getExpansionWorldBySlug(removedWorldSlug)) {
          db.updateWorkspaceSettings(workspaceId, {
            enabledSubWorlds: (settings.enabledSubWorlds ?? []).filter(
              (s) => s !== removedWorldSlug
            ),
          });
        }
      }

      craftEventBus.publish({
        type: 'nexus:event',
        workspaceId,
        summary: `Bazaar uninstalled plugin ${pluginId}${purgeData ? ' (data purged)' : ''}`,
      });

      return reply.send({
        uninstalled: true,
        pluginId,
        purgeData,
        settings: db.getWorkspaceSettings(workspaceId),
        identity: db.getIdentityStatus(),
        installedPlugins: db.listInstalledPlugins(),
        catalog: listMarketplaceCatalog(db),
      });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Uninstall failed' });
    }
  });

  fastify.get('/api/plugins/:pluginId/wasm/bundle', (request, reply) => {
    const params = (request.params ?? {}) as { pluginId?: string };
    const pluginId = String(params.pluginId ?? '').trim();
    // The module is the code the workspace runs, and the capabilities it
    // was given — so it is the state of the workspace.
    //
    // The route asked nobody — so anybody who could reach the server
    // fetched it: the bytes of every module that was installed.
    if (!enforceReadAuth(request, reply)) return;
    const mod = wasmHost.getModule(pluginId);
    if (!mod) {
      return reply.code(404).send({
        error: `WASM module "${pluginId}" is not active.`,
        code: 'WASM_MODULE_NOT_ACTIVE',
      });
    }
    return reply.send({
      pluginId: mod.pluginId,
      sha256: mod.sha256,
      sizeBytes: mod.sizeBytes,
      abiVersion: mod.abiVersion,
      // The right of the module is the one the server gave it.
      capabilities: mod.capabilities,
      // The claim of the module is shown as a claim — under a name of its
      // own, so it cannot be read as a right.
      declaredCapabilities: mod.declaredCapabilities,
      descriptor: mod.descriptor,
      wasmBase64: encodeWasmBase64(mod.wasmBytes),
    });
  });

  fastify.post('/api/plugins/:pluginId/wasm/invoke', async (request, reply) => {
    const params = (request.params ?? {}) as { pluginId?: string };
    const body = (request.body ?? {}) as {
      opcode?: unknown;
      arg?: unknown;
      workspaceId?: unknown;
    };
    const pluginId = String(params.pluginId ?? '').trim();
    const opcode = Number(body.opcode ?? 101);
    const arg = Number(body.arg ?? 0);
    const workspaceId = defaultWs(body.workspaceId);

    // The call that changes the workspace needs a caller that may change
    // it, and the route asks for it before it does anything else.
    if (opcode >= 300 && !enforceMutationAuth(request, reply)) {
      return;
    }

    // The workspace has to be one of this workspace.
    if (!isKnownWorkspace(db, workspaceId)) {
      // The workspace is not in the registry — so it does not exist, and
      // the answer says so with a 404.
      return reply.code(404).send({
        error: `The workspace "${workspaceId}" does not exist.`,
        code: 'WORKSPACE_NOT_FOUND',
      });
    }

    if (!Number.isFinite(opcode)) {
      return reply.code(400).send({ error: 'Numeric opcode is required.' });
    }

    // The argument of the call is a number too.
    //
    // It was not checked — so an argument that was not a number became a
    // number that is not a number, and it was handed to the module of the
    // plugin as it was.
    if (!Number.isFinite(arg)) {
      return reply.code(400).send({ error: 'Numeric arg is required.' });
    }

    // The caller is asked again about every call the module really
    // makes.
    //
    // The intent was the only thing that was asked about, so a module
    // that was asked for a read could write the workspace and publish on
    // the bus — and the caller that was not signed in never heard of it.
    const callerIsSignedIn = (): boolean => {
      const identity = db.getIdentityStatus();
      if (!identity.claimed) return true;
      const token = extractBearerToken(request.headers.authorization);
      return db.resolveSession(token) !== null;
    };
    const callerMayChange = (): boolean => {
      const token = extractBearerToken(request.headers.authorization);
      const session = db.resolveSession(token);
      const role = session?.user.role ?? 'Operator';
      return ['Admin', 'Director', 'Engineer', 'Operator'].includes(role);
    };

    const mod = wasmHost.getModule(pluginId);
    if (!mod) {
      return reply.code(404).send({
        error: `WASM module "${pluginId}" is not active.`,
        code: 'WASM_MODULE_NOT_ACTIVE',
      });
    }

    try {
      const exec = await wasmHost.invokeModuleIntent(pluginId, opcode, arg, (sysOp) => {
        if (sysOp >= 200 && sysOp < 300) {
          const addon = db.kernel.getAddon(pluginId);
          if (addon?.models?.length) {
            return addon.models.reduce(
              (acc, m) => acc + db.orm.count(m.name, m.workspaceScoped ? workspaceId : undefined),
              0
            );
          }
          return db.kernel.listModels().length;
        }
        if (sysOp >= 400 && sysOp < 500) {
          craftEventBus.publish({
            type: 'nexus:event',
            workspaceId,
            summary: `WASM plugin ${pluginId} emitted EventBus pulse (opcode ${sysOp})`,
          });
          return 1;
        }
        if (sysOp >= 500 && sysOp < 600) {
          return db.getIdentityStatus().claimed ? 2 : 1;
        }
        return 1;
      },
      (sysOp) => {
        // A call that changes the workspace needs a caller that may
        // change it, and a caller that is signed in at all.
        if (sysOp >= 300 && sysOp < 400) {
          return callerIsSignedIn() && callerMayChange();
        }
        if (sysOp >= 200 && sysOp < 300) {
          return callerIsSignedIn();
        }
        return true;
      });

      return reply.send({
        pluginId,
        opcode,
        resultCode: exec.resultCode,
        syscall: exec.syscall,
        abiVersion: exec.handle.abiVersion,
        // The right of the module is the one the server gave it — not the
        // one the module claims for itself.
        //
        // It used to be the one the module claims, so a module that was
        // uploaded said it had the right to write the workspace and to
        // publish on the bus, while the bundle of the same module said
        // it had none. So the two answers of the server disagreed, and
        // the one of the call was the one that lied.
        capabilities: mod.capabilities,
        // The claim of the module is shown as a claim — under a name of
        // its own, so it cannot be read as a right.
        declaredCapabilities: mod.declaredCapabilities,
        descriptor: exec.handle.descriptor,
      });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'WASM invocation failed' });
    }
  });
}
