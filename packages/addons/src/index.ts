import { AddonKernelRegistry, type AddonDefinition } from '@craft/kernel';
import { I18N_ADDON_MANIFEST } from '@craft/ts-addon-i18n/manifest';
import { BASE_NEXUS_ADDON, CORE_WORLD_ADDONS } from './coreAddons.ts';
import { BUSINESS_WORLD_ADDONS } from './businessAddons.ts';
import { FRONTIER_WORLD_ADDONS } from './frontierAddons.ts';
import {
  BELLUM_EXPANSION_ADDONS,
  getExpansionModelName,
} from './bellumExpansionAddons.ts';

export const STARTER_WORLD_SLUGS = ['mission-yard', 'bazaar'] as const;
export const STARTER_ADDON_IDS = [
  'craft.base',
  'addon.mission_yard',
  'addon.bazaar',
] as const;

export const ALL_CATALOG_ADDONS: readonly AddonDefinition[] = [
  BASE_NEXUS_ADDON,
  I18N_ADDON_MANIFEST,
  ...CORE_WORLD_ADDONS,
  ...BUSINESS_WORLD_ADDONS,
  ...FRONTIER_WORLD_ADDONS,
  ...BELLUM_EXPANSION_ADDONS,
];

const CATALOG_BY_ID = new Map<string, AddonDefinition>(
  ALL_CATALOG_ADDONS.map((addon) => [addon.id, addon])
);

const CATALOG_BY_WORLD_SLUG = new Map<string, AddonDefinition>(
  ALL_CATALOG_ADDONS.filter((addon) => Boolean(addon.worldSlug)).map((addon) => [
    addon.worldSlug!,
    addon,
  ])
);

export function getCatalogAddonById(id: string): AddonDefinition | undefined {
  return CATALOG_BY_ID.get(id);
}

export function getCatalogAddonByWorldSlug(slug: string): AddonDefinition | undefined {
  return CATALOG_BY_WORLD_SLUG.get(slug);
}

/**
 * Minimal Cold-Start Kernel:
 * Boots strictly with Core Nexus (`craft.base`), `mission-yard`, and `bazaar` Marketplace.
 * All other Worlds, Auth, and optional system modules install dynamically via Bazaar.
 */
export function createMinimalCraftKernel(): AddonKernelRegistry {
  const kernel = new AddonKernelRegistry();
  kernel.registerAddon(BASE_NEXUS_ADDON);

  const missionYard = CATALOG_BY_ID.get('addon.mission_yard');
  const bazaar = CATALOG_BY_ID.get('addon.bazaar');
  if (missionYard) kernel.registerAddon(missionYard);
  if (bazaar) kernel.registerAddon(bazaar);

  const missingDeps = kernel.verifyDependencies();
  if (missingDeps.length > 0) {
    throw new Error(`Minimal kernel dependency check failed: ${missingDeps.join('; ')}`);
  }

  return kernel;
}

/**
 * Full 101-Add-On Universe Kernel (27 Primary + 72 Bellum Expansion + Base + i18n).
 * Used when activating the complete 99-World bundle or full-universe parity test suites.
 */
export function createCraftKernel(): AddonKernelRegistry {
  const kernel = new AddonKernelRegistry();
  kernel.registerAddon(BASE_NEXUS_ADDON);
  kernel.registerAddon(I18N_ADDON_MANIFEST);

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

/** Singleton CRAFT Add-On Catalog Registry for static frontend view/model introspection */
export const craftKernel = createCraftKernel();

export {
  BASE_NEXUS_ADDON,
  I18N_ADDON_MANIFEST,
  CORE_WORLD_ADDONS,
  BUSINESS_WORLD_ADDONS,
  FRONTIER_WORLD_ADDONS,
  BELLUM_EXPANSION_ADDONS,
  getExpansionModelName,
};
export {
  deriveExpansionWorldModel,
  deriveExpansionWorldSchema,
  deriveExpansionWorldViews,
  type ExpansionWorldSchema,
} from './bellumWorldSchemas.ts';
