import { AddonKernelRegistry } from '../registry.ts';
import { BASE_NEXUS_ADDON, CORE_WORLD_ADDONS } from './coreAddons.ts';
import {
  buildStandardWorldAddons,
  COMMERCE_HARBOR_ADDON,
} from './businessAndFrontierAddons.ts';

export function createCraftKernel(): AddonKernelRegistry {
  const kernel = new AddonKernelRegistry();
  kernel.registerAddon(BASE_NEXUS_ADDON);

  for (const addon of CORE_WORLD_ADDONS) {
    kernel.registerAddon(addon);
  }

  kernel.registerAddon(COMMERCE_HARBOR_ADDON);

  for (const addon of buildStandardWorldAddons()) {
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
