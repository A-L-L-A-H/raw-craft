import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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

/**
 * The root of the workspace.
 *
 * It is the folder the tool lives in — and not the folder the command
 * was run from. The command was run from a subfolder once — and the
 * contracts were written into that subfolder, and the bundles of the Go
 * planes were written into a folder that was never in the workspace at
 * all. And the check of the drift looked for the contracts in that same
 * folder — so it reported a workspace that was whole as one that was.
 */
const ROOT = path.resolve(import.meta.dirname, '..');

/**
 * The folders of the bundles that embed the contracts.
 *
 * The Go control plane embeds them with `//go:embed`, and so does the
 * shared Go package — so a copy of a contract that had drifted from the
 * contract is a plane that answers from a contract the other planes do
 * not have.
 *
 * The paths are relative to the root of the workspace, so a check can be
 * made against a copy of the workspace.
 */
const BUNDLE_DIRS = [
  'apps/control-plane/internal/contracts/bundle',
  'packages/go-contracts/bundle',
] as const;

/**
 * The contracts that are written by hand.
 *
 * They are the source of the others — so they are not built here. Their
 * digest is taken from the file, and the check compares the digest the
 * manifest holds with the digest of the file.
 */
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

/**
 * The canonical text of a contract.
 *
 * There is ONE place where the text of a contract is decided — so the mode
 * that writes the contracts and the mode that checks them cannot disagree
 * about what a contract should say. A check that had a second way of
 * building the text would be a second source of truth, and it would drift
 * from the write without anybody noticing.
 */
function canonicalJson(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

/**
 * The digest of a text.
 */
function digest(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

/**
 * Reads a file, or returns nothing when it is not there.
 */
function readTextOrNull(file: string): string | null {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/**
 * The names of the JSON files of a folder.
 */
function listContractFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .sort();
}

/**
 * The number of canonical worlds the contracts describe.
 */
function canonicalWorldCount(): number {
  return UNIVERSE_WORLDS.length + BELLUM_EXPANSION_WORLDS.length;
}

/**
 * One contract of the workspace, as it should be.
 */
export interface CanonicalContract {
  /** The name of the file in the contracts directory. */
  name: string;
  /** The canonical text of the contract. */
  content: string;
  /** The digest of the canonical text. */
  checksum: string;
  /**
   * True when the contract is written by hand.
   *
   * A contract that is written by hand is the source of the others — so
   * its canonical text is the text that is on the disk, and the check
   * compares the digest the manifest holds with the digest of the file.
   */
  handwritten: boolean;
}

/**
 * The canonical tree of the contracts of a workspace.
 */
export interface CanonicalTree {
  /** Every contract of the workspace, by the name of its file. */
  contracts: Map<string, CanonicalContract>;
  /** The canonical text of the manifest. */
  manifest: string;
  /** The number of canonical worlds the contracts describe. */
  totalWorlds: number;
}

/**
 * The contracts that are made of the registry.
 *
 * The models are read from the registry, so the contract cannot drift from
 * what the workspace actually keeps. A server written in another language
 * reads its schema from here.
 */
function buildGeneratedContracts(): Record<string, unknown> {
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

  return {
    'universe-99.json': universePayload,
    'rbac-policies.json': rbacPayload,
    'workflows-a-j.json': workflowsPayload,
    'models.json': buildModelsContract(),
    'addons.json': buildAddonsContract(),
  };
}

/**
 * The manifest of the contracts.
 *
 * The manifest carries the digest of every contract, so a contract that was
 * changed without its manifest is a contract whose checksum does not
 * describe it.
 */
function buildManifestPayload(checksums: Record<string, string>): unknown {
  const masterHash = digest(
    Object.entries(checksums)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}:${v}`)
      .join('\n')
  );

  return {
    schemaVersion: '4.2.0',
    masterChecksum: masterHash,
    files: checksums,
  };
}

/**
 * The canonical tree of the contracts of a workspace.
 *
 * The tree is built by the SAME code whether it is written or compared, so
 * the comparison cannot drift from what the write would have produced.
 */
export function buildCanonicalTree(root: string): CanonicalTree {
  const contractsDir = path.join(root, 'contracts');
  const generated = buildGeneratedContracts();
  const contracts = new Map<string, CanonicalContract>();

  for (const [name, payload] of Object.entries(generated)) {
    const content = canonicalJson(payload);
    contracts.set(name, { name, content, checksum: digest(content), handwritten: false });
  }

  for (const name of STATIC_CONTRACTS) {
    const text = readTextOrNull(path.join(contractsDir, name));
    if (text === null) continue;
    contracts.set(name, { name, content: text, checksum: digest(text), handwritten: true });
  }

  const checksums: Record<string, string> = {};
  for (const [name, contract] of contracts) {
    checksums[name] = contract.checksum;
  }

  return {
    contracts,
    manifest: canonicalJson(buildManifestPayload(checksums)),
    totalWorlds: canonicalWorldCount(),
  };
}

/**
 * Writes the canonical tree into a workspace.
 *
 * This is the ONE place where the contracts of a workspace are written, so
 * the check that compares the contracts with the canonical ones compares
 * them with exactly what this writes.
 */
export function writeCanonicalTree(
  tree: CanonicalTree,
  root: string
): { checksums: Record<string, string>; totalWorlds: number; goSyncedFiles: number } {
  const contractsDir = path.join(root, 'contracts');
  fs.mkdirSync(contractsDir, { recursive: true });

  const checksums: Record<string, string> = {};
  for (const contract of tree.contracts.values()) {
    fs.writeFileSync(path.join(contractsDir, contract.name), contract.content, 'utf8');
    checksums[contract.name] = contract.checksum;
  }

  fs.writeFileSync(path.join(contractsDir, 'schema-version.json'), tree.manifest, 'utf8');

  // Sync canonical JSON bundle into Go Control Plane's //go:embed directory (3-language SSOT parity)
  const bundleFiles = [...tree.contracts.keys(), 'schema-version.json'];
  for (const bundle of BUNDLE_DIRS) {
    const dir = path.join(root, bundle);
    fs.mkdirSync(dir, { recursive: true });
    for (const file of bundleFiles) {
      const source =
        file === 'schema-version.json'
          ? tree.manifest
          : (tree.contracts.get(file)?.content ?? '');
      fs.writeFileSync(path.join(dir, file), source, 'utf8');
    }
  }

  return { checksums, totalWorlds: tree.totalWorlds, goSyncedFiles: bundleFiles.length };
}

/**
 * Writes the canonical contracts and the bundles that embed them.
 *
 * The write is for a person who changed the workspace and wants the
 * contracts to describe it. The release gate does not use it — the gate
 * uses the check, which never writes, so a drift is reported instead of
 * being repaired behind the back of the release.
 */
export function syncContracts(): {
  checksums: Record<string, string>;
  totalWorlds: number;
  goSyncedFiles: number;
} {
  return writeCanonicalTree(buildCanonicalTree(ROOT), ROOT);
}

/**
 * A file of the workspace that is not what it should be.
 */
export interface ContractDrift {
  /** The file that drifted, relative to the root of the workspace. */
  file: string;
  /** What is wrong with it. */
  reason: string;
}

/**
 * The result of the check.
 */
export interface ContractCheckResult {
  /** True when nothing drifted. */
  ok: boolean;
  /** Every file that drifted. */
  drifts: ContractDrift[];
  /** How many files were compared with their canonical content. */
  comparedFiles: number;
  /** How many canonical worlds the contracts describe. */
  totalWorlds: number;
}

/**
 * The manifest of the contracts, as it is on the disk.
 */
function readCommittedManifest(text: string | null): Record<string, string> {
  if (text === null) return {};
  try {
    const parsed = JSON.parse(text) as { files?: Record<string, string> };
    return parsed.files ?? {};
  } catch {
    return {};
  }
}

/**
 * A route of the contract of the API.
 */
interface ContractedRoute {
  method: string;
  path: string;
  ownerPlane?: string;
}

/**
 * Every route the contract of the API names.
 */
function readContractedRoutes(text: string | null): ContractedRoute[] {
  if (text === null) return [];
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const routes: ContractedRoute[] = [];
    for (const value of Object.values(parsed)) {
      if (!Array.isArray(value)) continue;
      for (const route of value as ContractedRoute[]) {
        if (typeof route?.method === 'string' && typeof route?.path === 'string') {
          routes.push(route);
        }
      }
    }
    return routes;
  } catch {
    return [];
  }
}

/**
 * The binding of the routes has to agree with the contract of the API.
 *
 * The binding is the Zod registry the data plane validates every request
 * and every answer with, and the contract is the list of the routes the
 * workspace declares. A route the contract names and the binding does not
 * is a route that was never validated; a route the binding names and the
 * contract does not is a route the workspace never declared.
 *
 * The routes of the core server are not bound by the data plane — they are
 * answered by the Rust core server — so they are not part of the binding.
 */
async function checkRouteBinding(root: string): Promise<ContractDrift | null> {
  const bindingFile = path.join(root, 'packages', 'contracts', 'src', 'apiSchemas.ts');
  const contractText = readTextOrNull(path.join(root, 'contracts', 'api-routes.json'));
  const contracted = readContractedRoutes(contractText);
  if (contracted.length === 0) return null;

  let bound: string[];
  try {
    const module = (await import(pathToFileURL(bindingFile).href)) as {
      FASTIFY_API_ZOD_CONTRACTS?: Record<string, unknown>;
    };
    bound = Object.keys(module.FASTIFY_API_ZOD_CONTRACTS ?? {});
  } catch (error) {
    return {
      file: 'packages/contracts/src/apiSchemas.ts',
      reason: `the binding of the routes could not be read: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }

  const declared = new Set(
    contracted.map((route) => `${route.method.toUpperCase()} ${route.path}`)
  );
  const ofTheDataPlane = new Set(
    contracted
      .filter((route) => route.ownerPlane !== 'plane-core')
      .map((route) => `${route.method.toUpperCase()} ${route.path}`)
  );
  const binding = new Set(bound);

  const missing = [...ofTheDataPlane].filter((route) => !binding.has(route));
  const extra = [...binding].filter((route) => !declared.has(route));

  if (missing.length === 0 && extra.length === 0) return null;

  return {
    file: 'packages/contracts/src/apiSchemas.ts',
    reason:
      'the binding of the routes and contracts/api-routes.json disagree — ' +
      `the contract names ${missing.length} route(s) the binding does not ` +
      `(${missing.slice(0, 5).join(', ')}) and the binding names ${extra.length} ` +
      `route(s) the contract does not (${extra.slice(0, 5).join(', ')})`,
  };
}

/**
 * Checks the contracts of a workspace against the canonical ones.
 *
 * The check never writes. It builds the canonical tree — the same tree the
 * write produces — and compares it with what is on the disk, so a contract
 * that was changed by hand, or a merge that dropped a change, is reported
 * instead of being repaired behind the back of the release.
 *
 * The check covers the contracts themselves, the manifest that describes
 * them, the bundles the Go planes embed, the contracts the Rust core
 * server embeds, and the TypeScript binding of the routes.
 */
export async function checkContractDrift(
  root: string = ROOT,
  tree?: CanonicalTree
): Promise<ContractCheckResult> {
  const canonical = tree ?? buildCanonicalTree(root);
  const drifts: ContractDrift[] = [];
  const contractsDir = path.join(root, 'contracts');
  let comparedFiles = 0;

  // The contracts the registry makes.
  for (const contract of canonical.contracts.values()) {
    if (contract.handwritten) continue;
    const onDisk = readTextOrNull(path.join(contractsDir, contract.name));
    comparedFiles++;
    if (onDisk === null) {
      drifts.push({
        file: `contracts/${contract.name}`,
        reason: 'the contract is missing',
      });
      continue;
    }
    if (onDisk !== contract.content) {
      drifts.push({
        file: `contracts/${contract.name}`,
        reason:
          'the contract is not the canonical one — it was changed by hand, or a merge dropped a change',
      });
    }
  }

  // The manifest that describes the contracts.
  const manifestText = readTextOrNull(path.join(contractsDir, 'schema-version.json'));
  comparedFiles++;
  if (manifestText === null) {
    drifts.push({
      file: 'contracts/schema-version.json',
      reason: 'the manifest of the contracts is missing',
    });
  } else if (manifestText !== canonical.manifest) {
    drifts.push({
      file: 'contracts/schema-version.json',
      reason: 'the manifest does not describe the contracts of the workspace',
    });
  }

  // The digest of every contract the committed manifest names.
  for (const [name, checksum] of Object.entries(readCommittedManifest(manifestText))) {
    const onDisk = readTextOrNull(path.join(contractsDir, name));
    comparedFiles++;
    if (onDisk === null) {
      drifts.push({
        file: `contracts/${name}`,
        reason: 'the manifest names it, but it is not there',
      });
      continue;
    }
    if (digest(onDisk) !== checksum) {
      drifts.push({
        file: `contracts/${name}`,
        reason: 'the digest of the manifest does not describe it',
      });
    }
  }

  // A contract of the directory that the manifest does not name has no
  // checksum of its own and never reaches the bundles.
  for (const file of listContractFiles(contractsDir)) {
    if (file === 'schema-version.json') continue;
    if (!canonical.contracts.has(file)) {
      drifts.push({
        file: `contracts/${file}`,
        reason: 'the contract is not one the manifest names',
      });
    }
  }

  // The bundles the Go planes embed.
  const bundleFiles = [...canonical.contracts.keys(), 'schema-version.json'];

  for (const bundle of BUNDLE_DIRS) {
    const dir = path.join(root, bundle);
    for (const name of bundleFiles) {
      const canonicalText =
        name === 'schema-version.json'
          ? canonical.manifest
          : canonical.contracts.get(name)?.content;
      if (canonicalText === undefined) continue;
      const onDisk = readTextOrNull(path.join(dir, name));
      comparedFiles++;
      if (onDisk === null) {
        drifts.push({
          file: `${bundle}/${name}`,
          reason: 'the copy of the contract is missing',
        });
        continue;
      }
      if (onDisk !== canonicalText) {
        drifts.push({
          file: `${bundle}/${name}`,
          reason: 'the copy of the contract is not the canonical one',
        });
      }
    }
    for (const file of listContractFiles(dir)) {
      if (!bundleFiles.includes(file)) {
        drifts.push({
          file: `${bundle}/${file}`,
          reason: 'the file is not one of the contracts of the bundle',
        });
      }
    }
  }

  // The contracts the Rust core server embeds.
  const rustFile = path.join(root, 'crates', 'craft-contracts', 'src', 'lib.rs');
  const rustSource = readTextOrNull(rustFile);
  if (rustSource !== null) {
    for (const match of rustSource.matchAll(/include_str!\("([^"]+)"\)/g)) {
      const target = path.resolve(path.dirname(rustFile), match[1]);
      const relative = path.relative(contractsDir, target);
      comparedFiles++;
      if (relative.startsWith('..') || path.isAbsolute(relative)) {
        drifts.push({
          file: 'crates/craft-contracts/src/lib.rs',
          reason: `the core server embeds ${match[1]}, which is not a contract of the workspace`,
        });
        continue;
      }
      const name = path.basename(target);
      const canonicalText =
        name === 'schema-version.json'
          ? canonical.manifest
          : canonical.contracts.get(name)?.content;
      if (canonicalText === undefined) {
        drifts.push({
          file: 'crates/craft-contracts/src/lib.rs',
          reason: `the core server embeds ${name}, which is not a contract of the workspace`,
        });
        continue;
      }
      const onDisk = readTextOrNull(target);
      if (onDisk === null) {
        drifts.push({
          file: `contracts/${name}`,
          reason: 'the core server embeds it, but it is not there',
        });
        continue;
      }
      if (onDisk !== canonicalText) {
        drifts.push({
          file: `contracts/${name}`,
          reason: 'the core server embeds a copy of it that is not the canonical one',
        });
      }
    }
  }

  // The TypeScript binding of the routes.
  const bindingDrift = await checkRouteBinding(root);
  if (bindingDrift) drifts.push(bindingDrift);

  return {
    ok: drifts.length === 0,
    drifts,
    comparedFiles,
    totalWorlds: canonical.totalWorlds,
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(
      [
        '[craft:contracts] The contracts of the workspace, and the bundles that embed them.',
        '',
        'Usage:',
        '  tsx tooling/sync-contracts.ts           Write the canonical contracts and the bundles.',
        '  tsx tooling/sync-contracts.ts --check   Check the contracts against the canonical ones.',
        '  tsx tooling/sync-contracts.ts --check --root <dir>',
        '                                            Check a copy of the workspace at <dir>.',
        '',
        'The check never writes. It reports every file that drifted and exits with 1,',
        'so a drift is seen instead of being repaired behind the back of the release.',
      ].join('\n')
    );
    return;
  }

  const rootIndex = args.indexOf('--root');
  const root =
    rootIndex !== -1 && args[rootIndex + 1]
      ? path.resolve(args[rootIndex + 1])
      : ROOT;

  if (args.includes('--check')) {
    const result = await checkContractDrift(root);
    if (!result.ok) {
      console.error(
        `[craft:contracts] DRIFT — ${result.drifts.length} file(s) are not the canonical ones:`
      );
      for (const drift of result.drifts) {
        console.error(`  - ${drift.file}: ${drift.reason}`);
      }
      console.error(
        '[craft:contracts] The check does not write. Run `npm run contracts:sync` to repair the contracts.'
      );
      process.exit(1);
    }
    console.log(
      `[craft:contracts] CHECKED — ${result.comparedFiles} files hold the canonical content of ${result.totalWorlds} canonical worlds.`
    );
    return;
  }

  const result = syncContracts();
  console.log(
    `[craft:contracts] Synced ${result.totalWorlds} canonical worlds across ${Object.keys(result.checksums).length} contracts (TS + Rust + Go bundle: ${result.goSyncedFiles} files).`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(
      '[craft:contracts] FAILED:',
      error instanceof Error ? error.message : String(error)
    );
    process.exit(1);
  });
}
