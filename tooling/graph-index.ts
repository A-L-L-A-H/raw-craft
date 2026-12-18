import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  KnowledgeGraphAnomaly,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgeGraphSnapshot,
} from '@craft/ts-types';
import { createCraftKernel } from '../packages/addons/src/index.ts';
import { confineToRoot } from './path-confinement.ts';

const IGNORED_DIRS = new Set(['node_modules', 'dist', 'target', '.git', '.next', 'coverage', '.aistudio']);

/**
 * The source folders of the add-on packs.
 *
 * The packs live in `packages/addons`. The indexer looked for them in
 * `packages/ts-addons` — a folder that does not exist — so it read
 * nothing and the graph held no model at all.
 *
 * The older name is kept as a fallback, so a workspace that still has it
 * is indexed as well, and the i18n cartridge is here too: it declares a
 * model of its own.
 */
const ADDON_SOURCE_DIRS = [
  'packages/addons/src',
  'packages/ts-addons/src',
  'packages/ts-addon-i18n/src',
];

/**
 * Walks a folder and returns the files that carry one of the extensions.
 *
 * Every path is confined to the root of the repository. The folders come
 * from the registry of the workspace, and a registry is a document — so a
 * document that names a path can name any path at all, and a link inside
 * the repository can point out of it. So a path that leaves the root is
 * refused, and the walk of it stops there.
 */
function walkFiles(rootDir: string, dir: string, exts: string[]): string[] {
  const results: string[] = [];

  const confined = confineToRoot(rootDir, dir);
  if (!confined.ok) return results;

  const start = confined.path;
  if (!fs.existsSync(start)) return results;

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(start, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(start, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(rootDir, full, exts));
      continue;
    }
    if (!exts.some((ext) => entry.name.endsWith(ext))) continue;

    // A file can be a link, and a link can point out of the repository.
    // The link is resolved and the boundary is checked again, so a file
    // that is really somewhere else is never read.
    const file = confineToRoot(rootDir, full);
    if (!file.ok) continue;

    try {
      if (!fs.statSync(file.path).isFile()) continue;
    } catch {
      continue;
    }

    results.push(file.path);
  }
  return results;
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function detectCycles(adj: Map<string, Set<string>>): string[][] {
  const visited = new Set<string>();
  const stack = new Set<string>();
  const pathStack: string[] = [];
  const cycles: string[][] = [];
  const seenKeys = new Set<string>();

  function dfs(node: string) {
    visited.add(node);
    stack.add(node);
    pathStack.push(node);

    for (const next of adj.get(node) ?? []) {
      if (!visited.has(next)) {
        dfs(next);
      } else if (stack.has(next)) {
        const idx = pathStack.indexOf(next);
        if (idx >= 0) {
          const cycle = [...pathStack.slice(idx), next];
          const key = cycle.join('->');
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            cycles.push(cycle);
          }
        }
      }
    }

    pathStack.pop();
    stack.delete(node);
  }

  for (const node of adj.keys()) {
    if (!visited.has(node)) dfs(node);
  }
  return cycles;
}

export function buildMonorepoKnowledgeGraph(
  rootDir = path.resolve(import.meta.dirname, '..')
): KnowledgeGraphSnapshot {
  const nodes: KnowledgeGraphNode[] = [];
  const edges: KnowledgeGraphEdge[] = [];
  const anomalies: KnowledgeGraphAnomaly[] = [];
  const nodeIds = new Set<string>();
  const edgeKeys = new Set<string>();

  const addNode = (node: KnowledgeGraphNode) => {
    if (nodeIds.has(node.id)) return;
    nodeIds.add(node.id);
    nodes.push(node);
  };

  const addEdge = (from: string, to: string, kind: KnowledgeGraphEdge['kind']) => {
    const key = `${from}|${kind}|${to}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ id: `edge-${edges.length + 1}`, from, to, kind });
  };

  const registry = readJson<{
    apps: Array<{ id: string; path: string; category: string; runtime: string; owner: string }>;
    services: Array<{ id: string; path: string; category: string; runtime: string; owner: string }>;
    packages: Array<{ id: string; path: string; language: string; tier: number; owner: string }>;
    crates: Array<{ id: string; path: string; language: string; role: string; owner: string }>;
    goPackages: Array<{ id: string; path: string; language: string; role: string; owner: string }>;
  }>(path.join(rootDir, 'contracts', 'workspace-registry.json'));

  /**
   * The path of a registry entry, when it is inside the repository.
   *
   * The path of an entry is a document that names a place, and a document
   * can name any place at all. So the path is confined, and a path that
   * leaves the repository is not carried by the node — the node says that
   * the workspace exists, and it does not say where it is.
   */
  const registryPath = (entryPath: string): string | undefined => {
    const confined = confineToRoot(rootDir, entryPath);
    if (!confined.ok) return undefined;
    return path.relative(path.resolve(rootDir), confined.path).replace(/\\/g, '/');
  };

  const pkgTierById = new Map<string, number>();

  for (const app of registry.apps) {
    const filePath = registryPath(app.path);
    addNode({
      id: `app:${app.id}`,
      kind: 'app',
      label: app.id,
      group: app.category,
      language: app.runtime.includes('rust') ? 'rs' : 'ts',
      ...(filePath ? { filePath } : {}),
      metadata: { runtime: app.runtime, owner: app.owner },
    });
  }

  // The server planes are workspace apps, but the knowledge graph shows them as
  // services, because that is how they call each other. A path is described
  // once in the registry, so the service nodes are derived from the apps whose
  // category names a plane.
  for (const app of registry.apps) {
    if (!app.category.startsWith('plane-')) continue;
    const lang = app.runtime === 'go' ? 'go' : app.runtime.includes('rust') ? 'rs' : 'ts';
    const filePath = registryPath(app.path);
    addNode({
      id: `service:${app.id}`,
      kind: 'service',
      label: app.id,
      group: app.category,
      language: lang,
      ...(filePath ? { filePath } : {}),
      metadata: { runtime: app.runtime, owner: app.owner },
    });
  }

  for (const pkg of registry.packages) {
    pkgTierById.set(pkg.id, pkg.tier);
    const filePath = registryPath(pkg.path);
    addNode({
      id: `pkg:${pkg.id}`,
      kind: 'package',
      label: pkg.id,
      group: `tier-${pkg.tier}`,
      language: 'ts',
      tier: pkg.tier,
      ...(filePath ? { filePath } : {}),
      metadata: { owner: pkg.owner, tier: pkg.tier },
    });
  }

  for (const crate of registry.crates) {
    const filePath = registryPath(crate.path);
    addNode({
      id: `pkg:${crate.id}`,
      kind: 'package',
      label: crate.id,
      group: crate.role,
      language: 'rs',
      ...(filePath ? { filePath } : {}),
      metadata: { owner: crate.owner },
    });
  }

  for (const gpkg of registry.goPackages ?? []) {
    const filePath = registryPath(gpkg.path);
    addNode({
      id: `pkg:${gpkg.id}`,
      kind: 'package',
      label: gpkg.id,
      group: gpkg.role,
      language: 'go',
      ...(filePath ? { filePath } : {}),
      metadata: { owner: gpkg.owner },
    });
  }

  // Index contracts
  const contractsDir = path.join(rootDir, 'contracts');
  for (const file of fs.readdirSync(contractsDir).filter((f) => f.endsWith('.json')).sort()) {
    addNode({
      id: `contract:${file}`,
      kind: 'contract',
      label: file,
      group: 'contracts',
      language: 'json',
      filePath: `contracts/${file}`,
    });
  }

  // Index routes from api-routes.json
  const apiRoutes = readJson<{
    fastifyNativeRoutes: Array<{ method: string; path: string; ownerPlane?: string; purpose: string }>;
    dataPlaneOrmAndWorkflowRoutes: Array<{ method: string; path: string; ownerPlane?: string; purpose: string }>;
    tsGatewayLocalMirrorControlPlane: Array<{ method: string; path: string; ownerPlane?: string; purpose: string }>;
    localFirstSyncRoutes: Array<{ method: string; path: string; ownerPlane?: string; purpose: string }>;
    computeBridgeAndAuditRoutes: Array<{ method: string; path: string; ownerPlane?: string; purpose: string }>;
    forgeLoomWorkbenchRoutes: Array<{ method: string; path: string; ownerPlane?: string; purpose: string }>;
    rustComputeEndpoints: Array<{ method: string; path: string; ownerPlane?: string; purpose: string }>;
    rustCoreServerRoutes: Array<{ method: string; path: string; ownerPlane?: string; purpose: string }>;
  }>(path.join(contractsDir, 'api-routes.json'));

  const allRoutes = [
    ...apiRoutes.fastifyNativeRoutes,
    ...apiRoutes.dataPlaneOrmAndWorkflowRoutes,
    ...apiRoutes.tsGatewayLocalMirrorControlPlane,
    ...apiRoutes.localFirstSyncRoutes,
    ...apiRoutes.computeBridgeAndAuditRoutes,
    ...apiRoutes.forgeLoomWorkbenchRoutes,
    ...apiRoutes.rustComputeEndpoints,
    // The routes of the Rust core server.
    //
    // The core plane answered thirty routes and the graph held none of
    // them — so the Observatory showed the core plane as a service with
    // nothing under it.
    ...(apiRoutes.rustCoreServerRoutes ?? []),
  ];
  for (const route of allRoutes) {
    const routeId = `route:${route.method} ${route.path}`;
    addNode({
      id: routeId,
      kind: 'route',
      label: `${route.method} ${route.path}`,
      group: route.ownerPlane ?? 'plane-data',
      metadata: { purpose: route.purpose },
    });
    const ownerNode =
      route.ownerPlane === 'plane-control'
        ? 'service:@craft/control-plane'
        : route.ownerPlane === 'plane-core'
          ? 'service:@craft/server'
          : route.ownerPlane === 'plane-edge'
            ? 'service:@craft/edge-cloudflare'
            : 'service:@craft/api';
    if (nodeIds.has(ownerNode)) {
      addEdge(ownerNode, routeId, 'serves_route');
    }
  }

  // Index Worlds, Characters, and Avatars
  const universe = readJson<{
    primaryWorlds: Array<{ slug: string; name: string; continent: string; number: string }>;
    expansionWorlds: Array<{ slug: string; name: string; continent: string; number: string; parentWorldSlug: string }>;
  }>(path.join(contractsDir, 'universe-99.json'));

  for (const w of universe.primaryWorlds) {
    addNode({
      id: `world:${w.slug}`,
      kind: 'world',
      label: `${w.number} ${w.name}`,
      group: w.continent,
      metadata: { tier: 'primary', slug: w.slug },
    });
    addEdge(`world:${w.slug}`, 'contract:universe-99.json', 'references_registry');
  }
  for (const w of universe.expansionWorlds) {
    addNode({
      id: `world:${w.slug}`,
      kind: 'world',
      label: `${w.number} ${w.name}`,
      group: w.continent,
      metadata: { tier: 'expansion', parentWorldSlug: w.parentWorldSlug, slug: w.slug },
    });
    addEdge(`world:${w.slug}`, `world:${w.parentWorldSlug}`, 'owns_world');
  }

  const charReg = readJson<{
    characters: Array<{ id: string; slug: string; displayName: string; role: string; homeWorldSlug: string }>;
  }>(path.join(contractsDir, 'character-registry.json'));
  for (const ch of charReg.characters) {
    const chId = `character:${ch.slug}`;
    addNode({
      id: chId,
      kind: 'character',
      label: `${ch.displayName} (${ch.role})`,
      group: 'characters',
      metadata: { slug: ch.slug, homeWorldSlug: ch.homeWorldSlug },
    });
    addEdge(chId, 'contract:character-registry.json', 'references_registry');
    if (nodeIds.has(`world:${ch.homeWorldSlug}`)) {
      addEdge(chId, `world:${ch.homeWorldSlug}`, 'owns_world');
    }
  }

  const avatarReg = readJson<{
    avatars: Array<{ id: string; kind: string; label: string; characterSlug?: string }>;
  }>(path.join(contractsDir, 'avatar-registry.json'));
  for (const av of avatarReg.avatars) {
    const avId = `avatar:${av.id}`;
    addNode({
      id: avId,
      kind: 'avatar',
      label: av.label,
      group: av.kind,
    });
    addEdge(avId, 'contract:avatar-registry.json', 'references_registry');
    if (av.characterSlug && nodeIds.has(`character:${av.characterSlug}`)) {
      addEdge(avId, `character:${av.characterSlug}`, 'references_registry');
    }
  }

  // Index the ORM models the workspace keeps.
  //
  // The packs live in `packages/addons`. The indexer looked for them in
  // `packages/ts-addons` — a folder that does not exist in this
  // workspace — so it read nothing at all, and the graph held no model:
  // the Observatory offers a filter for the models, and it was always
  // empty.
  //
  // The models are read from the registry of the add-ons, because the
  // registry is the thing that holds them: it resolves every extension
  // of every pack, so a model that is in it is a model the workspace
  // really keeps.
  const addonKernel = createCraftKernel();
  const resolvedModels = addonKernel.resolveModels();

  const addonSources: string[] = [];
  for (const dir of ADDON_SOURCE_DIRS) {
    addonSources.push(...walkFiles(rootDir, dir, ['.ts']));
  }
  const addonSourceText = new Map<string, string>();
  for (const file of addonSources) {
    addonSourceText.set(file, fs.readFileSync(file, 'utf8'));
  }

  // The pack that owns a source file.
  //
  // The path of a file is the path of the pack it is in, so the pack is
  // found by the longest registered path that holds it.
  const packIdByPath = new Map<string, string>();
  for (const pkg of registry.packages) {
    packIdByPath.set(pkg.path.replace(/\\/g, '/'), pkg.id);
  }
  const packOfFile = (relPath: string): string | undefined => {
    let owner: string | undefined;
    let ownerLength = -1;
    for (const [pkgPath, pkgId] of packIdByPath) {
      if (relPath === pkgPath || relPath.startsWith(`${pkgPath}/`)) {
        if (pkgPath.length > ownerLength) {
          owner = pkgId;
          ownerLength = pkgPath.length;
        }
      }
    }
    return owner;
  };

  // Where a model is declared.
  //
  // The models of the packs that are written out are found by their own
  // name. The models of the expansion packs are not written out: they
  // are derived from the slug of the world, so their name is computed
  // and is nowhere in the source. So the file that builds them is found
  // by the template of the add-on they belong to.
  const modelSourceFile = new Map<string, string>();
  const modelNameRe = /name:\s*['"]([a-z0-9_]+\.[a-z0-9_]+)['"]/g;
  for (const [file, text] of addonSourceText) {
    const rel = path.relative(rootDir, file).replace(/\\/g, '/');
    for (const match of text.matchAll(modelNameRe)) {
      if (!modelSourceFile.has(match[1])) {
        modelSourceFile.set(match[1], rel);
      }
    }
  }
  const templateSourceFile = (namespace: string): string | undefined => {
    const needle = `addon.${namespace}.`;
    for (const [file, text] of addonSourceText) {
      if (text.includes(needle)) {
        return path.relative(rootDir, file).replace(/\\/g, '/');
      }
    }
    return undefined;
  };

  for (const [modelName, model] of resolvedModels) {
    const mId = `model:${modelName}`;
    const worldSlug = addonKernel.getWorldSlugForModel(modelName);
    const namespace = modelName.split('.')[0] ?? modelName;
    const filePath = modelSourceFile.get(modelName) ?? templateSourceFile(namespace);

    addNode({
      id: mId,
      kind: 'model',
      label: modelName,
      group: 'sqlite-orm',
      ...(filePath ? { filePath } : {}),
      metadata: {
        tableName: model.tableName,
        ...(worldSlug ? { worldSlug } : {}),
      },
    });

    // The pack that declares the model uses it, and the data plane
    // serves it.
    const declaringPack = filePath ? packOfFile(filePath) : undefined;
    if (declaringPack) {
      addEdge(`pkg:${declaringPack}`, mId, 'uses_model');
    }
    addEdge('service:@craft/api', mId, 'uses_model');

    // The world that owns the model owns it.
    if (worldSlug && nodeIds.has(`world:${worldSlug}`)) {
      addEdge(`world:${worldSlug}`, mId, 'owns_world');
      if (declaringPack) {
        addEdge(`pkg:${declaringPack}`, `world:${worldSlug}`, 'owns_world');
      }
    }
  }

  // Scan workspace TypeScript imports & exported functions/classes
  const pkgImportAdj = new Map<string, Set<string>>();
  const importRe = /from\s+['"](@craft\/[a-z0-9-]+)['"]/g;
  const exportFnRe = /export\s+(?:async\s+)?(?:function|class)\s+([A-Za-z0-9_]+)/g;

  const scanWorkspace = (workspaceNodeId: string, dirPath: string, isPackage: boolean, pkgId?: string) => {
    // The path comes from the registry, and the registry is a document —
    // so a path that leaves the repository is refused here, and nothing
    // of it is read.
    const confined = confineToRoot(rootDir, dirPath);
    if (!confined.ok) return;

    const files = walkFiles(rootDir, dirPath, ['.ts', '.tsx']);
    for (const file of files) {
      const rel = path.relative(rootDir, file).replace(/\\/g, '/');
      const content = fs.readFileSync(file, 'utf8');

      let imp: RegExpExecArray | null;
      while ((imp = importRe.exec(content)) !== null) {
        const targetPkg = imp[1];
        const targetNodeId = `pkg:${targetPkg}`;
        if (nodeIds.has(targetNodeId)) {
          addEdge(workspaceNodeId, targetNodeId, 'imports');
        }
        if (isPackage && pkgId) {
          const set = pkgImportAdj.get(pkgId) ?? new Set<string>();
          set.add(targetPkg);
          pkgImportAdj.set(pkgId, set);

          const myTier = pkgTierById.get(pkgId);
          const depTier = pkgTierById.get(targetPkg);
          if (myTier !== undefined && depTier !== undefined && targetPkg !== pkgId) {
            if (myTier === 0 && targetPkg !== '@craft/ts-types') {
              anomalies.push({
                id: `anom-tier0-${pkgId}-${targetPkg}`,
                severity: 'error',
                code: 'TIER_0_VIOLATION',
                message: `${pkgId} (Tier 0) imports ${targetPkg} in ${rel}`,
                nodeId: workspaceNodeId,
              });
            } else if (depTier > myTier || (depTier === myTier && targetPkg !== '@craft/ts-types')) {
              anomalies.push({
                id: `anom-tier-${pkgId}-${targetPkg}`,
                severity: 'error',
                code: 'TIER_DAG_VIOLATION',
                message: `${pkgId} (Tier ${myTier}) imports ${targetPkg} (Tier ${depTier}) in ${rel}`,
                nodeId: workspaceNodeId,
              });
            }
          }
        }
      }

      if (!rel.includes('.test.')) {
        let fn: RegExpExecArray | null;
        while ((fn = exportFnRe.exec(content)) !== null) {
          const symbolName = fn[1];
          const fnId = `fn:${workspaceNodeId}:${symbolName}`;
          addNode({
            id: fnId,
            kind: 'function',
            label: symbolName,
            group: workspaceNodeId.replace(/^(pkg:|app:|service:)/, ''),
            language: 'ts',
            filePath: rel,
          });
          addEdge(workspaceNodeId, fnId, 'defines_function');
        }
      }
    }
  };

  for (const app of registry.apps) {
    scanWorkspace(`app:${app.id}`, app.path, false);
    if (app.category.startsWith('plane-')) {
      scanWorkspace(`service:${app.id}`, app.path, false);
    }
  }
  for (const pkg of registry.packages) {
    scanWorkspace(`pkg:${pkg.id}`, pkg.path, true, pkg.id);
  }

  // Service-to-service cross-plane call edges
  addEdge('app:@craft/web', 'service:@craft/api', 'calls_plane');
  addEdge('service:@craft/api', 'service:@craft/control-plane', 'calls_plane');
  addEdge('service:@craft/api', 'service:@craft/server', 'calls_plane');
  addEdge('service:@craft/control-plane', 'contract:control-plane.json', 'references_registry');
  addEdge('service:@craft/server', 'pkg:craft-contracts', 'imports');

  const cycles = detectCycles(pkgImportAdj);
  for (const cycle of cycles) {
    anomalies.push({
      id: `anom-cycle-${cycle.join('-')}`,
      severity: 'error',
      code: 'DEPENDENCY_CYCLE',
      message: `Package dependency cycle detected: ${cycle.join(' -> ')}`,
    });
  }

  const byKind: Record<string, number> = {};
  for (const n of nodes) {
    byKind[n.kind] = (byKind[n.kind] ?? 0) + 1;
  }

  const checksum = crypto
    .createHash('sha256')
    .update(JSON.stringify({ nodes: nodes.map((n) => n.id).sort(), edges: edges.map((e) => `${e.from}->${e.to}`).sort() }))
    .digest('hex')
    .slice(0, 16);

  return {
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    checksum,
    stats: {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      byKind,
      cyclesCount: cycles.length,
      anomaliesCount: anomalies.length,
    },
    nodes,
    edges,
    cycles,
    anomalies,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // The root of the workspace — and not the folder the command was run
  // from. The command was run from a subfolder once — and the graph of
  // the workspace was written into that subfolder, and the workspace
  // kept the graph of a day that was not there.
  const rootDir = path.resolve(import.meta.dirname, '..');
  const snapshot = buildMonorepoKnowledgeGraph(rootDir);
  const outPath = path.join(rootDir, 'brain', 'knowledge-graph.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  console.log(
    `[craft:graph] Indexed ${snapshot.stats.totalNodes} nodes, ${snapshot.stats.totalEdges} edges, ${snapshot.stats.cyclesCount} cycles, ${snapshot.stats.anomaliesCount} anomalies -> brain/knowledge-graph.json`
  );
  if (snapshot.stats.cyclesCount > 0 || snapshot.stats.anomaliesCount > 0) {
    console.error('[craft:graph] Dependency graph governance check failed:', snapshot.anomalies);
    process.exit(1);
  }
}
