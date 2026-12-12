import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  BELLUM_EXPANSION_WORLDS,
  getBellumStats,
} from '../src/app/world/bellumRegistry.ts';
import {
  CONTINENTS,
  NEXUS_CAPABILITIES,
  UNIVERSE_WORLDS,
} from '../src/app/world/universeRegistry.ts';
import { SUBWORLD_WORKFLOW_CHAINS } from '../src/app/world/ecosystemGraph.ts';
import { getWorldAccessPolicy } from '../src/kernel/rbac.ts';

const ROOT = process.cwd();
const CONTRACTS_DIR = path.join(ROOT, 'contracts');

function writeCanonicalJson(filename: string, data: unknown): string {
  const fullPath = path.join(CONTRACTS_DIR, filename);
  const serialized = `${JSON.stringify(data, null, 2)}\n`;
  fs.writeFileSync(fullPath, serialized, 'utf8');
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

export function syncContracts(): { checksums: Record<string, string>; totalWorlds: number } {
  fs.mkdirSync(CONTRACTS_DIR, { recursive: true });
  const stats = getBellumStats();

  const universePayload = {
    version: '4.0.0',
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
    version: '4.0.0',
    roles: ['Admin', 'Director', 'SecOps', 'Engineer', 'Operator'],
    tiers: ['standard', 'restricted', 'privileged'],
    policies: allSlugs.map((slug) => getWorldAccessPolicy(slug)),
  };

  const workflowsPayload = {
    version: '4.0.0',
    workflows: SUBWORLD_WORKFLOW_CHAINS,
  };

  const checksums: Record<string, string> = {
    'universe-99.json': writeCanonicalJson('universe-99.json', universePayload),
    'rbac-policies.json': writeCanonicalJson('rbac-policies.json', rbacPayload),
    'workflows-a-j.json': writeCanonicalJson('workflows-a-j.json', workflowsPayload),
  };

  for (const staticFile of [
    'sync-protocol.json',
    'control-plane.json',
    'api-routes.json',
    'brain-task.schema.json',
    'forge-loom.schema.json',
  ]) {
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

  writeCanonicalJson('schema-version.json', {
    schemaVersion: '4.0.0',
    masterChecksum: masterHash,
    files: checksums,
  });

  return { checksums, totalWorlds: allSlugs.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = syncContracts();
  console.log(
    `[craft:contracts] Synced ${result.totalWorlds} canonical worlds across ${Object.keys(result.checksums).length} contract files.`
  );
}
