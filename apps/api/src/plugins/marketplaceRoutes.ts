import type { FastifyInstance } from 'fastify';
import {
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
} from './pluginHost.ts';
import { signalTowerServerPlugin } from './signalTowerPlugin.ts';
import { CraftWasmBackendHost } from './wasmRuntimeHost.ts';
import {
  getMarketplaceArtifact,
  listMarketplaceCatalog,
  UNIVERSE_99_BUNDLE_ID,
} from './marketplaceCatalog.ts';

function defaultWs(val: unknown): string {
  return typeof val === 'string' && val.trim() ? val.trim() : 'ws-studio-zero';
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
      await wasmHost.registerVerifiedModule(artifact.id, artifact.wasmBytes, artifact.sha256);
    }
    mountServerCompanionPlugin(rec.id, pluginHost);
  }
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
  if (!artifact) {
    throw new Error(`Unknown plugin "${pluginId}" in Bazaar Marketplace.`);
  }

  // Verify SHA-256 & WebAssembly binary validity, then load into WASM host
  await wasmHost.registerVerifiedModule(artifact.id, artifact.wasmBytes, artifact.sha256);

  if (artifact.id === LOCAL_AUTH_PLUGIN_ID) {
    mountLocalAuthPlugin(db, { seedDemoOperators: true });
  } else if (artifact.addonManifest) {
    db.kernel.registerAddon(artifact.addonManifest, { replace: true });
    if (!options.skipResync) {
      db.resyncSchemaAndSeeds();
    }
    mountServerCompanionPlugin(artifact.id, pluginHost);
  }

  const record = db.persistInstalledPlugin({
    id: artifact.id,
    name: artifact.name,
    version: artifact.version,
    kind: artifact.kind,
    worldSlug: artifact.worldSlug,
    enabled: true,
    coreProtected: artifact.coreProtected,
    sha256: artifact.sha256,
    sizeBytes: artifact.sizeBytes,
  });

  if (artifact.worldSlug && !options.skipResync) {
    const settings = db.getWorkspaceSettings(workspaceId);
    if (isValidWorldSlug(artifact.worldSlug)) {
      const nextWorlds = Array.from(new Set([...settings.enabledWorlds, artifact.worldSlug]));
      db.updateWorkspaceSettings(workspaceId, { enabledWorlds: nextWorlds });
    } else if (getExpansionWorldBySlug(artifact.worldSlug)) {
      const nextSubs = Array.from(
        new Set([...(settings.enabledSubWorlds ?? []), artifact.worldSlug])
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

  const { enforceMutationAuth } = createRequestRbacHelpers(db);

  fastify.get('/api/marketplace/catalog', (_request, reply) => {
    const catalog = listMarketplaceCatalog(db);
    return reply.send({
      catalog,
      identity: db.getIdentityStatus(),
      installedPlugins: db.listInstalledPlugins(),
    });
  });

  fastify.post('/api/marketplace/install', async (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    try {
      const body = (request.body ?? {}) as { pluginId?: unknown; workspaceId?: unknown };
      const pluginId = typeof body.pluginId === 'string' ? body.pluginId.trim() : '';
      const workspaceId = defaultWs(body.workspaceId);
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
          installed: installedRecords[0] ?? null,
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
            await wasmHost.registerVerifiedModule(artifact.id, artifact.wasmBytes, artifact.sha256);
          }
          mountLocalAuthPlugin(db, { seedDemoOperators: true });
        } else {
          unmountLocalAuthPlugin(db, false);
          wasmHost.unregisterModule(pluginId);
        }
      } else {
        const artifact = getMarketplaceArtifact(pluginId);
        if (nextEnabled && artifact) {
          await wasmHost.registerVerifiedModule(artifact.id, artifact.wasmBytes, artifact.sha256);
          if (artifact.addonManifest) {
            db.kernel.registerAddon(artifact.addonManifest, { replace: true });
            db.resyncSchemaAndSeeds();
            mountServerCompanionPlugin(pluginId, pluginHost);
          }
        } else {
          unmountServerCompanionPlugin(pluginId, pluginHost);
          wasmHost.unregisterModule(pluginId);
          db.kernel.unregisterAddon(pluginId);
        }

        if (artifact?.worldSlug) {
          const settings = db.getWorkspaceSettings(workspaceId);
          if (isValidWorldSlug(artifact.worldSlug)) {
            const nextWorlds = nextEnabled
              ? Array.from(new Set([...settings.enabledWorlds, artifact.worldSlug]))
              : settings.enabledWorlds.filter((s) => s !== artifact.worldSlug);
            db.updateWorkspaceSettings(workspaceId, { enabledWorlds: nextWorlds });
          } else if (getExpansionWorldBySlug(artifact.worldSlug)) {
            const subs = settings.enabledSubWorlds ?? [];
            const nextSubs = nextEnabled
              ? Array.from(new Set([...subs, artifact.worldSlug]))
              : subs.filter((s) => s !== artifact.worldSlug);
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

      const artifact = getMarketplaceArtifact(pluginId);
      if (pluginId === LOCAL_AUTH_PLUGIN_ID) {
        unmountLocalAuthPlugin(db, purgeData);
      } else {
        unmountServerCompanionPlugin(pluginId, pluginHost);
      }
      wasmHost.unregisterModule(pluginId);

      const removed = db.removeInstalledPlugin(pluginId, { purgeData });
      if (!removed) {
        return reply.code(404).send({ error: `Plugin "${pluginId}" is not installed.` });
      }

      if (artifact?.worldSlug) {
        const settings = db.getWorkspaceSettings(workspaceId);
        if (isValidWorldSlug(artifact.worldSlug)) {
          db.updateWorkspaceSettings(workspaceId, {
            enabledWorlds: settings.enabledWorlds.filter((s) => s !== artifact.worldSlug),
          });
        } else if (getExpansionWorldBySlug(artifact.worldSlug)) {
          db.updateWorkspaceSettings(workspaceId, {
            enabledSubWorlds: (settings.enabledSubWorlds ?? []).filter(
              (s) => s !== artifact.worldSlug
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
      capabilities: mod.capabilities,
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

    if (!Number.isFinite(opcode)) {
      return reply.code(400).send({ error: 'Numeric opcode is required.' });
    }

    if (opcode >= 300 && !enforceMutationAuth(request, reply)) {
      return;
    }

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
      });

      return reply.send({
        pluginId,
        opcode,
        resultCode: exec.resultCode,
        syscall: exec.syscall,
        abiVersion: exec.handle.abiVersion,
        capabilities: exec.handle.capabilities,
        descriptor: exec.handle.descriptor,
      });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'WASM invocation failed' });
    }
  });
}
