import { AddonKernelRegistry } from '@craft/kernel';
import { BASE_NEXUS_ADDON, CORE_WORLD_ADDONS } from './coreAddons.ts';
import { BUSINESS_WORLD_ADDONS } from './businessAddons.ts';
import { FRONTIER_WORLD_ADDONS } from './frontierAddons.ts';
import {
  BELLUM_EXPANSION_ADDONS,
  getExpansionModelName,
} from './bellumExpansionAddons.ts';

export function createCraftKernel(): AddonKernelRegistry {
  const kernel = new AddonKernelRegistry();
  kernel.registerAddon(BASE_NEXUS_ADDON);

  for (const addon of CORE_WORLD_ADDONS) {
    kernel.registerAddon(addon);
  }

  for (const addon of BUSINESS_WORLD_ADDONS) {
    kernel.registerAddon(addon);
  }

  for (const addon of FRONTIER_WORLD_ADDONS) {
    kernel.registerAddon(addon);
  }

  for (const addon of BELLUM_EXPANSION_ADDONS) {
    kernel.registerAddon(addon);
  }

  const missingDeps = kernel.verifyDependencies();
  if (missingDeps.length > 0) {
    throw new Error(`Add-On dependency check failed: ${missingDeps.join('; ')}`);
  }

  return kernel;
}

/** Singleton CRAFT Add-On Kernel Registry shared by Frontend View Engine & Backend ORM */
export const craftKernel = createCraftKernel();

export {
  BASE_NEXUS_ADDON,
  CORE_WORLD_ADDONS,
  BUSINESS_WORLD_ADDONS,
  FRONTIER_WORLD_ADDONS,
  BELLUM_EXPANSION_ADDONS,
  getExpansionModelName,
};
