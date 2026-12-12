import type { FastifyInstance } from 'fastify';
import { createCraftKernel } from '@craft/addons';
import { CraftDatabase } from '../../../apps/api/src/db.ts';

/**
 * Marketplace add-ons that contract suites need mounted.
 *
 * The zero-bloat solo-local cold start installs only the starter bundle, so
 * optional server companions (`addon.signal_tower`, `addon.observatory`) and the
 * local auth plugin (`auth.local`) stay opt-in. Contract suites that assert the
 * full contracted API surface opt in explicitly via these options.
 */
export const CONTRACT_TEST_PLUGINS = ['addon.signal_tower', 'addon.observatory'] as const;

/**
 * Server options for contract suites that assert the complete contracted API
 * surface: the full 99-world add-on kernel plus the local auth plugin.
 */
export const CONTRACT_TEST_SERVER_OPTIONS = {
  installAuth: true,
  installPlugins: [...CONTRACT_TEST_PLUGINS],
  kernel: createCraftKernel(),
} as const;

/**
 * Build a `CraftDatabase` backed by the complete add-on kernel.
 *
 * The default cold start intentionally mounts only the starter bundle, so any
 * suite that asserts the full world catalogue (99 worlds, every ORM model)
 * must opt into the complete kernel explicitly.
 */
export function createFullKernelDatabase(dbPath = ':memory:'): CraftDatabase {
  return new CraftDatabase(dbPath, createCraftKernel(), { installAuth: true });
}

/**
 * Install a marketplace plugin through the public HTTP contract.
 *
 * Preferred over reaching into the database so the test exercises the same
 * install path a real client uses.
 */
export async function installMarketplacePlugin(
  app: FastifyInstance,
  pluginId: string,
  workspaceId = 'ws-studio-zero'
): Promise<void> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/marketplace/install',
    payload: { pluginId, workspaceId },
  });
  if (res.statusCode >= 400) {
    throw new Error(`Failed to install ${pluginId}: ${res.statusCode} ${res.body.slice(0, 200)}`);
  }
}
