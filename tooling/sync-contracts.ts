import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buildAddonsContract, buildModelsContract } from './build-model-contract.ts';
import {
  BELLUM_EXPANSION_WORLDS,
  CONTINENTS,
  NEXUS_CAPABILITIES,
  SUBWORLD_WORKFLOW_CHAINS,
  UNIVERSE_WORLDS,
  getBellumStats,
  getWorldAccessPolicy,
} from '@craft/kernel';

const ROOT = process.cwd();
const CONTRACTS_DIR = path.join(ROOT, 'contracts');
const GO_CONTRACT_BUNDLE_DIR = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'contracts',
  'bundle'
);
/**
 * The bundle of the shared Go package.
 *
 * The package declares that it embeds the contracts, so the bundle has to
 * be there — otherwise it cannot be built at all.
 */
const SHARED_GO_CONTRACT_BUNDLE_DIR = path.join(ROOT, 'packages', 'go-contracts', 'bundle');

const STATIC_CONTRACTS = [
  'sync-protocol.json',
  'control-plane.json',
  'api-routes.json',
  'brain-task.schema.json',
  'forge-loom.schema.json',
  'workspace-registry.json',
  'env-schema.json',
  'design-tokens.json',
  // The registry of the avatars and the characters are read by the graph
  // index, and the golden vectors are read by the Rust crates and by the
  // eval arena. They used to sit outside the manifest, so they had no
  // checksum of their own and never reached the Go bundle.
  'avatar-registry.json',
  'character-registry.json',
  'engine-parity-vectors.json',
  'eval-vectors.json',
] as const;

function writeCanonicalJson(dir: string, filename: string, data: unknown): string {
  const fullPath = path.join(dir, filename);
  const serialized = `${JSON.stringify(data, null, 2)}\n`;
  fs.writeFileSync(fullPath, serialized, 'utf8');
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

export function syncContracts(): {
  checksums: Record<string, string>;
  totalWorlds: number;
  goSyncedFiles: number;
} {
  fs.mkdirSync(CONTRACTS_DIR, { recursive: true });
  const stats = getBellumStats();

  const universePayload = {
    version: '4.2.0',
    invariant: '27_PRIMARY + 72_EXPANSION = 99_WORLDS + 1_NEXUS',
    stats,
    continents: CONTINENTS.map((c) => ({
      id: c.id,
      roman: c.roman,
      name: c.name,
      subtitle: c.subtitle,
      worldRange: c.worldRange,
    })),
    primaryWorlds: UNIVERSE_WORLDS.map((w) => ({
      number: w.number,
      slug: w.slug,
      name: w.name,
      continent: w.continent,
      category: w.category,
      description: w.description,
    })),
    expansionWorlds: BELLUM_EXPANSION_WORLDS.map((e) => ({
      number: e.number,
      slug: e.slug,
      name: e.name,
      parentWorldSlug: e.parentWorldSlug,
      continent: e.continent,
      enterpriseDiscipline: e.enterpriseDiscipline,
      ownedEntities: e.ownedEntities,
      neighborSlugs: e.neighborSlugs,
      description: e.description,
    })),
    nexusCapabilities: NEXUS_CAPABILITIES.map((n) => ({
      id: n.id,
      name: n.name,
      summary: n.summary,
    })),
  };

  const allSlugs = [
    ...UNIVERSE_WORLDS.map((w) => w.slug),
    ...BELLUM_EXPANSION_WORLDS.map((e) => e.slug),
  ];

  const rbacPayload = {
    version: '4.2.0',
    roles: ['Admin', 'Director', 'SecOps', 'Engineer', 'Operator'],
    tiers: ['standard', 'restricted', 'privileged'],
    policies: allSlugs.map((slug) => getWorldAccessPolicy(slug)),
  };

  const workflowsPayload = {
    version: '4.2.0',
    workflows: SUBWORLD_WORKFLOW_CHAINS,
  };

  const checksums: Record<string, string> = {
    'universe-99.json': writeCanonicalJson(CONTRACTS_DIR, 'universe-99.json', universePayload),
    'rbac-policies.json': writeCanonicalJson(CONTRACTS_DIR, 'rbac-policies.json', rbacPayload),
    'workflows-a-j.json': writeCanonicalJson(CONTRACTS_DIR, 'workflows-a-j.json', workflowsPayload),
    // The models are read from the registry, so the contract cannot drift from
    // what the workspace actually keeps. A server written in another language
    // reads its schema from here.
    'models.json': writeCanonicalJson(
      CONTRACTS_DIR,
      'models.json',
      buildModelsContract()
    ),
    'addons.json': writeCanonicalJson(
      CONTRACTS_DIR,
      'addons.json',
      buildAddonsContract()
    ),
  };

  for (const staticFile of STATIC_CONTRACTS) {
    const p = path.join(CONTRACTS_DIR, staticFile);
    if (fs.existsSync(p)) {
      checksums[staticFile] = crypto
        .createHash('sha256')
        .update(fs.readFileSync(p, 'utf8'))
        .digest('hex');
    }
  }

  const masterHash = crypto
    .createHash('sha256')
    .update(
      Object.entries(checksums)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${v}`)
        .join('\n')
    )
    .digest('hex');

  writeCanonicalJson(CONTRACTS_DIR, 'schema-version.json', {
    schemaVersion: '4.2.0',
    masterChecksum: masterHash,
    files: checksums,
  });

  // Sync canonical JSON bundle into Go Control Plane's //go:embed directory (3-language SSOT parity)
  fs.mkdirSync(GO_CONTRACT_BUNDLE_DIR, { recursive: true });
  const bundleFiles = [...Object.keys(checksums), 'schema-version.json'];
  for (const file of bundleFiles) {
    fs.copyFileSync(path.join(CONTRACTS_DIR, file), path.join(GO_CONTRACT_BUNDLE_DIR, file));
  }

  // And into the bundle of the shared Go package, which embeds them too.
  //
  // It did not, so the package could not be built at all — while its
  // manifest promised the contracts of the workspace.
  fs.mkdirSync(SHARED_GO_CONTRACT_BUNDLE_DIR, { recursive: true });
  for (const file of bundleFiles) {
    fs.copyFileSync(path.join(CONTRACTS_DIR, file), path.join(SHARED_GO_CONTRACT_BUNDLE_DIR, file));
  }

  return { checksums, totalWorlds: allSlugs.length, goSyncedFiles: bundleFiles.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = syncContracts();
  console.log(
    `[craft:contracts] Synced ${result.totalWorlds} canonical worlds across ${Object.keys(result.checksums).length} contracts (TS + Rust + Go bundle: ${result.goSyncedFiles} files).`
  );
}
