import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  KnowledgeGraphAnomaly,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgeGraphSnapshot,
} from '@craft/ts-types';

const IGNORED_DIRS = new Set(['node_modules', 'dist', 'target', '.git', '.next', 'coverage', '.aistudio']);

function walkFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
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

export function buildMonorepoKnowledgeGraph(rootDir = process.cwd()): KnowledgeGraphSnapshot {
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

  const pkgTierById = new Map<string, number>();

  for (const app of registry.apps) {
    addNode({
      id: `app:${app.id}`,
      kind: 'app',
      label: app.id,
      group: app.category,
      language: app.runtime.includes('rust') ? 'rs' : 'ts',
      filePath: app.path,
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
    addNode({
      id: `service:${app.id}`,
      kind: 'service',
      label: app.id,
      group: app.category,
      language: lang,
      filePath: app.path,
      metadata: { runtime: app.runtime, owner: app.owner },
    });
  }

  for (const pkg of registry.packages) {
    pkgTierById.set(pkg.id, pkg.tier);
    addNode({
      id: `pkg:${pkg.id}`,
      kind: 'package',
      label: pkg.id,
      group: `tier-${pkg.tier}`,
      language: 'ts',
      tier: pkg.tier,
      filePath: pkg.path,
      metadata: { owner: pkg.owner, tier: pkg.tier },
    });
  }

  for (const crate of registry.crates) {
    addNode({
      id: `pkg:${crate.id}`,
      kind: 'package',
      label: crate.id,
      group: crate.role,
      language: 'rs',
      filePath: crate.path,
      metadata: { owner: crate.owner },
    });
  }

  for (const gpkg of registry.goPackages ?? []) {
    addNode({
      id: `pkg:${gpkg.id}`,
      kind: 'package',
      label: gpkg.id,
      group: gpkg.role,
      language: 'go',
      filePath: gpkg.path,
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
  }>(path.join(contractsDir, 'api-routes.json'));

  const allRoutes = [
    ...apiRoutes.fastifyNativeRoutes,
    ...apiRoutes.dataPlaneOrmAndWorkflowRoutes,
    ...apiRoutes.tsGatewayLocalMirrorControlPlane,
    ...apiRoutes.localFirstSyncRoutes,
    ...apiRoutes.computeBridgeAndAuditRoutes,
    ...apiRoutes.forgeLoomWorkbenchRoutes,
    ...apiRoutes.rustComputeEndpoints,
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

  // Index ORM models declared in packages/ts-addons
  const addonFiles = walkFiles(path.join(rootDir, 'packages', 'ts-addons', 'src'), ['.ts']);
  const modelNameRe = /name:\s*['"]([a-z0-9_]+\.[a-z0-9_]+)['"]/g;
  const worldSlugRe = /worldSlug:\s*['"]([a-z0-9-]+)['"]/g;
  for (const af of addonFiles) {
    const src = fs.readFileSync(af, 'utf8');
    const rel = path.relative(rootDir, af).replace(/\\/g, '/');
    let mMatch: RegExpExecArray | null;
    while ((mMatch = modelNameRe.exec(src)) !== null) {
      const mId = `model:${mMatch[1]}`;
      addNode({
        id: mId,
        kind: 'model',
        label: mMatch[1],
        group: 'sqlite-orm',
        filePath: rel,
      });
      addEdge('pkg:@craft/ts-addons', mId, 'uses_model');
      addEdge('service:@craft/api', mId, 'uses_model');
    }
    let wMatch: RegExpExecArray | null;
    while ((wMatch = worldSlugRe.exec(src)) !== null) {
      if (nodeIds.has(`world:${wMatch[1]}`)) {
        addEdge('pkg:@craft/ts-addons', `world:${wMatch[1]}`, 'owns_world');
      }
    }
  }

  // Scan workspace TypeScript imports & exported functions/classes
  const pkgImportAdj = new Map<string, Set<string>>();
  const importRe = /from\s+['"](@craft\/[a-z0-9-]+)['"]/g;
  const exportFnRe = /export\s+(?:async\s+)?(?:function|class)\s+([A-Za-z0-9_]+)/g;

  const scanWorkspace = (workspaceNodeId: string, dirPath: string, isPackage: boolean, pkgId?: string) => {
    const files = walkFiles(path.join(rootDir, dirPath), ['.ts', '.tsx']);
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
  const rootDir = process.cwd();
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
