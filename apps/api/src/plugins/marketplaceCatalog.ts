import {
  buildCraftWasmBinary,
  getWorldBySlug,
  WASM_CAPABILITY_EVENT_EMIT,
  WASM_CAPABILITY_IDENTITY,
  WASM_CAPABILITY_ORM_READ,
  WASM_CAPABILITY_ORM_WRITE,
  WASM_CAPABILITY_UI_RENDER,
  type AddonDefinition,
  type CraftWasmDescriptor,
  type CraftWasmPluginKind,
  type MarketplacePluginCatalogItem,
} from '@craft/kernel';
import { ALL_CATALOG_ADDONS, STARTER_ADDON_IDS } from '@craft/addons';
import type { CraftDatabase } from '../db.ts';
import {
  buildLocalAuthWasmArtifact,
  LOCAL_AUTH_ADDON_MANIFEST,
  LOCAL_AUTH_PLUGIN_ID,
} from './localAuthPlugin.ts';
import { computeWasmSha256Hex } from './wasmRuntimeHost.ts';

export const UNIVERSE_99_BUNDLE_ID = 'bundle.universe_99';

export interface MarketplaceCatalogArtifact {
  id: string;
  name: string;
  version: string;
  kind: CraftWasmPluginKind;
  worldSlug: string | null;
  continent: string | null;
  category: string;
  description: string;
  depends: string[];
  coreProtected: boolean;
  addonManifest?: AddonDefinition;
  descriptor: CraftWasmDescriptor;
  wasmBytes: Uint8Array;
  sha256: string;
  sizeBytes: number;
  capabilityLabels: string[];
}

function capabilityNames(mask: number): string[] {
  const labels: string[] = [];
  if (mask & WASM_CAPABILITY_UI_RENDER) labels.push('ui:render');
  if (mask & WASM_CAPABILITY_ORM_READ) labels.push('orm:read');
  if (mask & WASM_CAPABILITY_ORM_WRITE) labels.push('orm:write');
  if (mask & WASM_CAPABILITY_EVENT_EMIT) labels.push('event:emit');
  if (mask & WASM_CAPABILITY_IDENTITY) labels.push('identity:rbac');
  return labels;
}

function buildWorldWasmArtifact(addon: AddonDefinition, isStarter: boolean): MarketplaceCatalogArtifact {
  const worldMeta = addon.worldSlug ? getWorldBySlug(addon.worldSlug) : undefined;
  const modelsCount = addon.models?.length ?? 0;
  const slotsCount = addon.slots?.length ?? 0;
  const capabilities =
    WASM_CAPABILITY_UI_RENDER |
    WASM_CAPABILITY_ORM_READ |
    (modelsCount > 0 ? WASM_CAPABILITY_ORM_WRITE : 0) |
    WASM_CAPABILITY_EVENT_EMIT;

  const modelRows = (addon.models ?? []).map((m) => ({
    model: m.name,
    table: m.tableName,
    fields: Object.keys(m.fields).length,
    scoped: m.workspaceScoped ? 'workspace' : 'global',
  }));

  const descriptor: CraftWasmDescriptor = {
    abiVersion: 1,
    pluginId: addon.id,
    name: addon.name,
    version: addon.version,
    kind: addon.worldSlug ? 'world' : addon.id === 'craft.addon_i18n' ? 'system-i18n' : 'bundle',
    worldSlug: addon.worldSlug ?? null,
    summary:
      worldMeta?.description ??
      `${addon.name} declarative CRAFT add-on compiled into verifiable WebAssembly Component bytecode.`,
    capabilities,
    intents: [
      {
        intent: 'inspect_orm_health',
        opcode: 201,
        label: 'Inspect ORM Schema via WASM',
        description: 'Queries host ORM model count through capability-gated wasm_syscall(201).',
      },
      {
        intent: 'emit_nexus_pulse',
        opcode: 401,
        label: 'Emit Nexus Pulse',
        description: 'Emits a signed Nexus EventBus pulse from inside WASM sandbox.',
      },
    ],
    view: {
      kind: 'panel',
      title: `${addon.name} · WASM Component`,
      subtitle: worldMeta?.visualIdentity.summary ?? `Verified WebAssembly module · ${addon.id}`,
      badge: addon.worldSlug ? `WORLD · ${addon.worldSlug}` : 'SYSTEM MODULE',
      children: [
        {
          kind: 'metric-strip',
          metrics: [
            { label: 'Models Synced', value: String(modelsCount), accent: 'signal' },
            { label: 'UI Slots', value: String(slotsCount), accent: 'acid' },
            { label: 'Layout Preset', value: addon.layoutPreset, accent: 'ink' },
          ],
        },
        ...(modelRows.length > 0
          ? [
              {
                kind: 'table' as const,
                columns: [
                  { key: 'model', label: 'ORM Model' },
                  { key: 'table', label: 'SQLite Table' },
                  { key: 'fields', label: 'Fields' },
                  { key: 'scoped', label: 'Scope' },
                ],
                rows: modelRows,
              },
            ]
          : [
              {
                kind: 'kv-list' as const,
                items: [
                  { key: 'Plugin ID', value: addon.id },
                  { key: 'Depends On', value: addon.depends.join(', ') || 'None' },
                  { key: 'Hooks Route', value: addon.hooks?.routePrefix ?? 'Declarative ORM only' },
                ],
              },
            ]),
        {
          kind: 'button',
          label: 'Run WASM ORM Probe (Syscall 201)',
          intent: 'inspect_orm_health',
          opcode: 201,
          variant: 'acid',
        },
      ],
    },
  };

  const wasmBytes = buildCraftWasmBinary(descriptor);
  const sha256 = computeWasmSha256Hex(wasmBytes);

  const category =
    addon.id === 'craft.addon_i18n'
      ? 'System & Localization'
      : addon.continent === 'the-core'
        ? 'Central Operations'
        : addon.continent === 'the-business'
          ? 'Business & Revenue'
          : addon.continent === 'the-frontier'
            ? 'Frontier & AI'
            : addon.id.includes('bellum')
              ? '99-World Expansion'
              : 'Core Kernel';

  return {
    id: addon.id,
    name: addon.name,
    version: addon.version,
    kind: descriptor.kind,
    worldSlug: addon.worldSlug ?? null,
    continent: addon.continent ?? null,
    category,
    description: descriptor.summary,
    depends: [...addon.depends],
    coreProtected: isStarter,
    addonManifest: addon,
    descriptor,
    wasmBytes,
    sha256,
    sizeBytes: wasmBytes.byteLength,
    capabilityLabels: capabilityNames(capabilities),
  };
}

function buildUniverse99BundleArtifact(): MarketplaceCatalogArtifact {
  const capabilities = WASM_CAPABILITY_UI_RENDER | WASM_CAPABILITY_ORM_READ | WASM_CAPABILITY_EVENT_EMIT;
  const descriptor: CraftWasmDescriptor = {
    abiVersion: 1,
    pluginId: UNIVERSE_99_BUNDLE_ID,
    name: 'CRAFT 99-World Universe Pack',
    version: '2.5.0',
    kind: 'bundle',
    worldSlug: null,
    summary:
      'Installs every remaining Primary World and all 72 Bellum Expansion Worlds in one atomic schema sync.',
    capabilities,
    intents: [
      {
        intent: 'inspect_bundle_footprint',
        opcode: 202,
        label: 'Inspect Full 99-World Footprint',
        description: 'Queries host kernel for total synced World modules.',
      },
    ],
    view: {
      kind: 'panel',
      title: 'CRAFT 99-World Expansion Bundle (WASM)',
      subtitle: 'Zero-to-Full Enterprise Operating System Bundle',
      badge: 'BUNDLE · 97 WORLDS',
      children: [
        {
          kind: 'metric-strip',
          metrics: [
            { label: 'Included Worlds', value: '97 Add-ons', accent: 'signal' },
            { label: 'Continents', value: '3 Continents', accent: 'acid' },
            { label: 'Cold-Start Delta', value: 'On-Demand', accent: 'ink' },
          ],
        },
        {
          kind: 'text',
          body: 'Use this bundle when you want the complete 99-World CRX5 ecosystem active instead of hand-picking individual Worlds.',
        },
      ],
    },
  };

  const wasmBytes = buildCraftWasmBinary(descriptor);
  const sha256 = computeWasmSha256Hex(wasmBytes);

  return {
    id: UNIVERSE_99_BUNDLE_ID,
    name: descriptor.name,
    version: descriptor.version,
    kind: 'bundle',
    worldSlug: null,
    continent: null,
    category: 'Bundles',
    description: descriptor.summary,
    depends: ['craft.base', 'addon.mission_yard'],
    coreProtected: false,
    descriptor,
    wasmBytes,
    sha256,
    sizeBytes: wasmBytes.byteLength,
    capabilityLabels: capabilityNames(capabilities),
  };
}

let cachedArtifacts: Map<string, MarketplaceCatalogArtifact> | null = null;

export function getMarketplaceArtifacts(): Map<string, MarketplaceCatalogArtifact> {
  if (cachedArtifacts) {
    return cachedArtifacts;
  }

  const map = new Map<string, MarketplaceCatalogArtifact>();
  const starterSet = new Set<string>(STARTER_ADDON_IDS);

  // 1. Optional Auth Plugin (auth.local)
  const authArtifact = buildLocalAuthWasmArtifact();
  map.set(LOCAL_AUTH_PLUGIN_ID, {
    id: LOCAL_AUTH_PLUGIN_ID,
    name: LOCAL_AUTH_ADDON_MANIFEST.name,
    version: LOCAL_AUTH_ADDON_MANIFEST.version,
    kind: 'system-auth',
    worldSlug: null,
    continent: null,
    category: 'System & Auth',
    description: authArtifact.descriptor.summary,
    depends: [...LOCAL_AUTH_ADDON_MANIFEST.depends],
    coreProtected: false,
    addonManifest: LOCAL_AUTH_ADDON_MANIFEST,
    descriptor: authArtifact.descriptor,
    wasmBytes: authArtifact.wasmBytes,
    sha256: authArtifact.sha256,
    sizeBytes: authArtifact.wasmBytes.byteLength,
    capabilityLabels: capabilityNames(authArtifact.descriptor.capabilities),
  });

  // 2. Full 99-World Bundle
  const universeBundle = buildUniverse99BundleArtifact();
  map.set(universeBundle.id, universeBundle);

  // 3. Core, i18n, Primary Worlds & 72 Expansion Worlds
  for (const addon of ALL_CATALOG_ADDONS) {
    const isStarter = starterSet.has(addon.id);
    const artifact = buildWorldWasmArtifact(addon, isStarter);
    map.set(artifact.id, artifact);
  }

  cachedArtifacts = map;
  return map;
}

export function getMarketplaceArtifact(pluginId: string): MarketplaceCatalogArtifact | undefined {
  return getMarketplaceArtifacts().get(pluginId);
}

export function listMarketplaceCatalog(db: CraftDatabase): MarketplacePluginCatalogItem[] {
  const artifacts = getMarketplaceArtifacts();
  const installedMap = new Map(db.listInstalledPlugins().map((p) => [p.id, p]));
  const totalCatalogWorldsCount = Array.from(artifacts.values()).filter(
    (a) => a.kind === 'world' && !a.coreProtected
  ).length;
  const installedWorldsCount = Array.from(artifacts.values()).filter(
    (a) => a.kind === 'world' && !a.coreProtected && installedMap.get(a.id)?.enabled
  ).length;

  const items: MarketplacePluginCatalogItem[] = [];
  for (const art of artifacts.values()) {
    const installedRec = installedMap.get(art.id);
    const isBundleInstalled =
      art.id === UNIVERSE_99_BUNDLE_ID
        ? installedWorldsCount >= totalCatalogWorldsCount
        : Boolean(installedRec);
    const isEnabled =
      art.id === UNIVERSE_99_BUNDLE_ID
        ? isBundleInstalled
        : Boolean(installedRec?.enabled);

    items.push({
      id: art.id,
      name: art.name,
      version: art.version,
      kind: art.kind,
      worldSlug: art.worldSlug,
      continent: art.continent,
      category: art.category,
      description: art.description,
      depends: art.depends,
      coreProtected: art.coreProtected,
      installed: isBundleInstalled,
      enabled: isEnabled,
      sha256: art.sha256,
      sizeBytes: art.sizeBytes,
      abiVersion: 1,
      modelsCount: art.addonManifest?.models?.length ?? 0,
      slotsCount: art.addonManifest?.slots?.length ?? 0,
      capabilities: art.capabilityLabels,
    });
  }

  // A module somebody uploaded is not in the shipped catalogue, so it is
  // listed from what was installed.
  for (const rec of installedMap.values()) {
    if (artifacts.has(rec.id)) continue;
    items.push({
      id: rec.id,
      name: rec.name,
      version: rec.version,
      kind: rec.kind,
      worldSlug: rec.worldSlug,
      continent: null,
      category: 'Uploaded Modules',
      description: `A module that was uploaded and verified against its SHA-256 digest.`,
      depends: [],
      coreProtected: rec.coreProtected,
      installed: true,
      enabled: rec.enabled,
      sha256: rec.sha256,
      sizeBytes: rec.sizeBytes,
      abiVersion: 1,
      modelsCount: 0,
      slotsCount: 0,
      capabilities: [],
    });
  }

  return items;
}
