import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The root of the workspace.
 *
 * It is the folder the tool lives in — and not the folder the command
 * was run from. A gate that is run from a subfolder looked for the
 * boundaries of the workspace in that subfolder — and found none, and
 * said everything was in order.
 */
const ROOT = path.resolve(import.meta.dirname, '..');

function walk(dir: string, exts = /\.(ts|tsx|rs)$/): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', '.git', '.playwright-cli', 'target', '.next'].includes(entry.name)) {
        continue;
      }
      out.push(...walk(full, exts));
    } else if (exts.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

export const LEGACY_SHIM_PATHS: readonly string[] = [
  'apps/web/src/components/primitives/CraftPrimitives.tsx',
  'apps/web/src/components/clm/SectionHeader.tsx',
  'apps/web/src/components/clm/SegmentedTabs.tsx',
  'apps/web/src/components/clm/SplitWorkspaceLayout.tsx',
  'apps/web/src/components/clm/WorldKpiStrip.tsx',
  'apps/web/src/design/illustration/CraftBrandMarks.tsx',
  'apps/web/src/design/tokens/craftTokens.ts',
  'apps/web/src/kernel/types.ts',
  'apps/web/src/kernel/rbac.ts',
  'apps/web/src/kernel/registry.ts',
  'apps/web/src/kernel/addons/index.ts',
  'apps/web/src/kernel/addons/coreAddons.ts',
  'apps/web/src/kernel/addons/businessAddons.ts',
  'apps/web/src/kernel/addons/frontierAddons.ts',
  'apps/web/src/kernel/addons/bellumExpansionAddons.ts',
  'apps/web/src/app/shell/layoutEngine.ts',
  'apps/web/src/app/world/universeRegistry.ts',
  'apps/web/src/app/world/bellumRegistry.ts',
  'apps/web/src/app/providers/apiClient.ts',
  'apps/web/src/app/providers/useOrm.ts',
  'apps/web/src/components/model-views/ModelListView.tsx',
  'apps/web/src/components/model-views/ModelCardGridView.tsx',
  'apps/web/src/components/model-views/ModelFormDialog.tsx',
  'apps/web/src/components/model-views/RecordInspectorDrawer.tsx',
  'apps/web/src/components/model-views/WorldOperationsQueue.tsx',
];

export interface RouteParityReport {
  contractedCount: number;
  mountedCount: number;
  missingFromContract: string[];
  missingFromRouter: string[];
}

interface WorkspaceRegistryDoc {
  version: string;
  packageTiers: Record<string, { name: string; allowedImportTiers: number[] }>;
  apps: Array<{
    id: string;
    path: string;
    category: string;
    runtime: string;
    owner: string;
    port: number | null;
    strictUiGovernance: boolean;
  }>;
  packages: Array<{
    id: string;
    path: string;
    tier: number;
    owner: string;
  }>;
  crates: Array<{
    id: string;
    path: string;
    role: string;
    owner: string;
  }>;
}

interface EnvSchemaDoc {
  rules: { forbidSecretClientPrefixes: string[]; mustMatchEnvExample: boolean };
  variables: Array<{
    key: string;
    ownerPlane: string;
    sensitivity: 'secret' | 'public' | 'internal';
    requiredInProd: boolean;
    inEnvExample: boolean;
  }>;
}

export function checkControlPlaneRouteParity(rootDir = ROOT): RouteParityReport {
  const apiRoutesPath = path.join(rootDir, 'contracts', 'api-routes.json');

  const apiRoutesDoc = JSON.parse(fs.readFileSync(apiRoutesPath, 'utf8')) as {
    tsGatewayLocalMirrorControlPlane?: Array<{ method: string; path: string }>;
    localFirstSyncRoutes?: Array<{ method: string; path: string }>;
    computeBridgeAndAuditRoutes?: Array<{ method: string; path: string }>;
    forgeLoomWorkbenchRoutes?: Array<{ method: string; path: string }>;
  };

  const contractedSet = new Set<string>();
  for (const group of [
    apiRoutesDoc.tsGatewayLocalMirrorControlPlane ?? [],
    apiRoutesDoc.localFirstSyncRoutes ?? [],
    apiRoutesDoc.computeBridgeAndAuditRoutes ?? [],
    apiRoutesDoc.forgeLoomWorkbenchRoutes ?? [],
  ]) {
    for (const r of group) {
      contractedSet.add(`${r.method.toUpperCase()} ${r.path}`);
    }
  }

  const bridgeDir = path.join(rootDir, 'apps', 'api', 'src', 'bridge');
  const mountedSet = new Set<string>();
  const routeRe = /(?:fastify|router)\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/g;
  for (const bridgeFile of walk(bridgeDir, /\.ts$/)) {
    const src = fs.readFileSync(bridgeFile, 'utf8');
    for (const m of src.matchAll(routeRe)) {
      mountedSet.add(`${m[1].toUpperCase()} ${m[2]}`);
    }
  }

  const missingFromContract = [...mountedSet].filter((r) => !contractedSet.has(r)).sort();
  const missingFromRouter = [...contractedSet].filter((r) => !mountedSet.has(r)).sort();

  return {
    contractedCount: contractedSet.size,
    mountedCount: mountedSet.size,
    missingFromContract,
    missingFromRouter,
  };
}

export function checkDataPlaneRouteParity(rootDir = ROOT): RouteParityReport {
  const apiRoutesPath = path.join(rootDir, 'contracts', 'api-routes.json');

  const apiRoutesDoc = JSON.parse(fs.readFileSync(apiRoutesPath, 'utf8')) as {
    fastifyNativeRoutes?: Array<{ method: string; path: string }>;
    dataPlaneOrmAndWorkflowRoutes?: Array<{ method: string; path: string }>;
  };

  const contractedSet = new Set<string>();
  for (const group of [
    apiRoutesDoc.fastifyNativeRoutes ?? [],
    apiRoutesDoc.dataPlaneOrmAndWorkflowRoutes ?? [],
  ]) {
    for (const r of group) {
      contractedSet.add(`${r.method.toUpperCase()} ${r.path}`);
    }
  }

  // Route mounts are spread across the ORM router, the native Fastify route module,
  // the modular server-plugin layer (apps/api/src/plugins) and the observability
  // surface (apps/api/src/observability). Scanning only the first two reports false
  // parity drift whenever a route group is moved into a plugin, and scanning only
  // the first three lets an uncontracted route hide in the observability folder.
  const mountedSet = new Set<string>();
  const dataPlaneSources = [
    path.join(rootDir, 'apps', 'api', 'src', 'ormRouter.ts'),
    path.join(rootDir, 'apps', 'api', 'src', 'routes', 'dataPlane.ts'),
    ...walk(path.join(rootDir, 'apps', 'api', 'src', 'plugins'), /\.ts$/),
    ...walk(path.join(rootDir, 'apps', 'api', 'src', 'observability'), /\.ts$/),
  ];

  for (const sourcePath of dataPlaneSources) {
    if (!fs.existsSync(sourcePath)) continue;
    const src = fs.readFileSync(sourcePath, 'utf8');
    const routeRe = /(?:fastify|router)\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/g;
    for (const m of src.matchAll(routeRe)) {
      mountedSet.add(`${m[1].toUpperCase()} ${m[2]}`);
    }
  }

  const missingFromContract = [...mountedSet].filter((r) => !contractedSet.has(r)).sort();
  const missingFromRouter = [...contractedSet].filter((r) => !mountedSet.has(r)).sort();

  return {
    contractedCount: contractedSet.size,
    mountedCount: mountedSet.size,
    missingFromContract,
    missingFromRouter,
  };
}

/**
 * The routes the Rust core server answers, read out of its source.
 *
 * The routes are written as `.add("/path", get(handler).post(handler))`, so
 * the path is read and the methods are read from the names of the handlers
 * that follow it.
 */
export function checkCoreServerRouteParity(rootDir = ROOT): RouteParityReport {
  const apiRoutesPath = path.join(rootDir, 'contracts', 'api-routes.json');
  const apiRoutesDoc = JSON.parse(fs.readFileSync(apiRoutesPath, 'utf8')) as {
    rustCoreServerRoutes?: Array<{ method: string; path: string }>;
  };

  const contractedSet = new Set<string>();
  for (const r of apiRoutesDoc.rustCoreServerRoutes ?? []) {
    contractedSet.add(`${r.method.toUpperCase()} ${r.path}`);
  }

  const mountedSet = new Set<string>();
  const controllersDir = path.join(rootDir, 'apps', 'server', 'src', 'controllers');
  if (fs.existsSync(controllersDir)) {
    for (const file of fs.readdirSync(controllersDir)) {
      if (!file.endsWith('.rs') || file === 'mod.rs') continue;
      const source = fs.readFileSync(path.join(controllersDir, file), 'utf8');

      const start = source.indexOf('pub fn routes() -> Routes');
      if (start === -1) continue;
      const end = source.indexOf('\n}', start);
      const block = source.slice(start, end === -1 ? undefined : end);

      const addPattern = /\.add\(\s*"([^"]+)"/g;
      let match: RegExpExecArray | null;
      while ((match = addPattern.exec(block)) !== null) {
        const rest = block.slice(match.index + match[0].length);
        const nextAdd = rest.indexOf('.add(');
        const segment = nextAdd === -1 ? rest : rest.slice(0, nextAdd);

        for (const method of ['get', 'post', 'patch', 'put', 'delete'] as const) {
          if (new RegExp(`\\b${method}\\(`).test(segment)) {
            // The server writes its routes in the syntax of axum, which is
            // `{name}`, and the contract writes them the way a URL is
            // written, which is `:name`. They are the same path.
            const routePath = match[1].replace(/\{([a-zA-Z_]+)\}/g, ':$1');
            mountedSet.add(`${method.toUpperCase()} /api/core${routePath}`);
          }
        }
      }
    }
  }

  const missingFromContract = [...mountedSet].filter((r) => !contractedSet.has(r)).sort();
  const missingFromRouter = [...contractedSet].filter((r) => !mountedSet.has(r)).sort();

  return {
    contractedCount: contractedSet.size,
    mountedCount: mountedSet.size,
    missingFromContract,
    missingFromRouter,
  };
}

export function runArchitectureBoundaryCheck(rootDir = ROOT): { ok: boolean; errors: string[] } {
  const errors: string[] = [];

  // The routes of the Rust core server have to be in the contract.
  //
  // The core server answers under a prefix of its own, and the data plane
  // hands those paths over to it. The routes used to sit outside the
  // contract, so nothing said what the core server answers.
  const coreServerParity = checkCoreServerRouteParity(rootDir);
  for (const route of coreServerParity.missingFromContract) {
    errors.push(
      `The core server answers ${route}, which is not in contracts/api-routes.json. Add it to rustCoreServerRoutes and run \`npm run contracts:sync\`.`
    );
  }
  for (const route of coreServerParity.missingFromRouter) {
    errors.push(
      `contracts/api-routes.json names ${route}, which the core server does not answer.`
    );
  }
  // 0. Zero Root src/ Guard, 4-Plane Isolation & Pure Rust apps/server
  if (fs.existsSync(path.join(rootDir, 'src'))) {
    errors.push(
      'Root isolation violation: root /src directory must not exist; place web code in apps/web and data plane API in apps/api.'
    );
  }
  for (const requiredPlaneManifest of [
    'apps/web/next.config.ts',
    'apps/api/package.json',
    'apps/control-plane/go.mod',
    'apps/server/Cargo.toml',
  ]) {
    if (!fs.existsSync(path.join(rootDir, requiredPlaneManifest))) {
      errors.push(`Missing isolated polyglot plane manifest: ${requiredPlaneManifest}`);
    }
  }

  // Pure Rust Core Server guard: apps/server must contain ZERO TypeScript files or package.json
  const rustServerDir = path.join(rootDir, 'apps', 'server');
  if (fs.existsSync(rustServerDir)) {
    const strayTsInRustServer = walk(rustServerDir, /\.(ts|tsx)$/);
    if (strayTsInRustServer.length > 0) {
      errors.push(
        `Pure Rust server violation: apps/server must contain zero TypeScript files (found ${path.relative(rootDir, strayTsInRustServer[0])}).`
      );
    }
    if (fs.existsSync(path.join(rustServerDir, 'gateway-ts'))) {
      errors.push(
        'Pure Rust server violation: apps/server/gateway-ts must stay removed; local bridge lives inside apps/api/src/bridge.'
      );
    }
  }

  // The two Rust processes have distinct domains, and neither is a shadow of
  // the other. The sidecar is stateless and serves the compute routes; the
  // core server holds the database and serves the core routes. ADR-003
  // states the decision.
  {
    const manifestPath = path.join(rootDir, 'apps', 'server', 'craft.manifest.json');
    const adrPath = path.join(rootDir, 'brain', 'decisions', 'ADR-003-two-rust-processes.md');

    if (!fs.existsSync(adrPath)) {
      errors.push(
        'Missing brain/decisions/ADR-003-two-rust-processes.md. The decision about the two Rust processes has to be written down.'
      );
    }

    if (fs.existsSync(manifestPath)) {
      const serverManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
        processes?: Array<{
          id: string;
          prefix: string;
          addressVariable: string;
          ownsDatabase: boolean;
          routes?: string[];
        }>;
      };

      const processes = serverManifest.processes ?? [];
      if (processes.length !== 2) {
        errors.push(
          `apps/server/craft.manifest.json must describe both Rust processes, but it describes ${processes.length}.`
        );
      }

      const core = processes.find((p) => p.id === 'core-server');
      const sidecar = processes.find((p) => p.id === 'compute-sidecar');

      if (!core || !sidecar) {
        errors.push(
          'apps/server/craft.manifest.json must name the core server and the compute sidecar.'
        );
      } else {
        if (core.prefix === sidecar.prefix) {
          errors.push(
            `The two Rust processes share the prefix "${core.prefix}", so a caller cannot tell them apart.`
          );
        }
        if (core.addressVariable === sidecar.addressVariable) {
          errors.push(
            'The two Rust processes share an address variable, so a caller cannot tell them apart.'
          );
        }
        if (sidecar.ownsDatabase) {
          errors.push(
            'The compute sidecar must not own a database; it is a pure function of its payload.'
          );
        }
        if (!core.ownsDatabase) {
          errors.push('The core server owns the database.');
        }

        // The routes of the sidecar are compute routes, and the routes of
        // the core server are core routes.
        for (const route of sidecar.routes ?? []) {
          if (!route.includes('/compute/')) {
            errors.push(
              `The compute sidecar claims the route ${route}, which is not a compute route.`
            );
          }
        }
        for (const route of core.routes ?? []) {
          if (!route.includes('/api/core/')) {
            errors.push(
              `The core server claims the route ${route}, which is not a core route.`
            );
          }
        }
      }
    }
  }

  // 1. Dynamic Workspace Registry & Mandatory craft.manifest.json Guard (zero orphan workspaces)
  const registryPath = path.join(rootDir, 'contracts', 'workspace-registry.json');
  let registry: WorkspaceRegistryDoc | null = null;
  if (!fs.existsSync(registryPath)) {
    errors.push('Workspace inventory violation: missing contracts/workspace-registry.json.');
  } else {
    registry = JSON.parse(fs.readFileSync(registryPath, 'utf8')) as WorkspaceRegistryDoc;

    const verifyCollection = (
      baseDir: string,
      kind: 'app' | 'package' | 'crate',
      entries: Array<{ id: string; path: string; owner: string; category?: string; tier?: number; role?: string }>
    ) => {
      const registeredPaths = new Set(entries.map((e) => e.path));
      const fullBase = path.join(rootDir, baseDir);
      if (fs.existsSync(fullBase)) {
        for (const dirent of fs.readdirSync(fullBase, { withFileTypes: true })) {
          if (!dirent.isDirectory() || dirent.name.startsWith('.')) continue;
          const rel = `${baseDir}/${dirent.name}`;
          if (!registeredPaths.has(rel)) {
            errors.push(
              `Workspace inventory violation: unregistered ${kind} directory '${rel}' is missing from contracts/workspace-registry.json (use 'npm run scaffold' or register it).`
            );
          }
        }
      }

      for (const entry of entries) {
        const abs = path.join(rootDir, entry.path);
        if (!fs.existsSync(abs)) {
          errors.push(`Workspace inventory violation: registered ${kind} '${entry.id}' does not exist at ${entry.path}.`);
          continue;
        }
        const manifestPath = path.join(abs, 'craft.manifest.json');
        if (!fs.existsSync(manifestPath)) {
          errors.push(`Workspace inventory violation: ${entry.path} is missing required craft.manifest.json.`);
          continue;
        }
        try {
          const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
          if (manifest.id !== entry.id || manifest.owner !== entry.owner || manifest.kind !== kind) {
            errors.push(
              `Workspace inventory violation: ${entry.path}/craft.manifest.json metadata drifts from contracts/workspace-registry.json.`
            );
          }
          if (kind === 'app' && manifest.category !== entry.category) {
            errors.push(
              `Workspace inventory violation: ${entry.path}/craft.manifest.json category mismatch (${String(manifest.category)} vs ${String(entry.category)}).`
            );
          }
          if (kind === 'package' && manifest.tier !== entry.tier) {
            errors.push(
              `Workspace inventory violation: ${entry.path}/craft.manifest.json tier mismatch (${String(manifest.tier)} vs ${String(entry.tier)}).`
            );
          }
        } catch {
          errors.push(`Workspace inventory violation: invalid JSON in ${entry.path}/craft.manifest.json.`);
        }
      }
    };

    verifyCollection('apps', 'app', registry.apps);
    verifyCollection('packages', 'package', registry.packages);
    verifyCollection('crates', 'crate', registry.crates);
  }

  // Load Env Schema secret keys for multi-web client leak checks
  const envSchemaPath = path.join(rootDir, 'contracts', 'env-schema.json');
  let envSchema: EnvSchemaDoc | null = null;
  const secretEnvKeys = new Set<string>();
  if (fs.existsSync(envSchemaPath)) {
    envSchema = JSON.parse(fs.readFileSync(envSchemaPath, 'utf8')) as EnvSchemaDoc;
    for (const v of envSchema.variables) {
      if (v.sensitivity === 'secret') secretEnvKeys.add(v.key);
    }
  }

  // 2. Dynamic Multi-Web Surface Isolation, Zero Backend Imports & Mandatory @craft/ui + @craft/theme Governance
  const webApps = registry
    ? registry.apps.filter((a) => a.category === 'surface-web')
    : [{ id: '@craft/web', path: 'apps/web', category: 'surface-web', runtime: 'nextjs', owner: 'team-world-ui', port: 3000, strictUiGovernance: true }];

  for (const webApp of webApps) {
    const webFiles = walk(path.join(rootDir, webApp.path), /\.(ts|tsx)$/).filter(
      (f) => !f.endsWith('.test.ts')
    );
    let consumesCraftUi = false;
    let consumesCraftTheme = false;
    let consumesCraftSdk = false;

    for (const file of webFiles) {
      const content = fs.readFileSync(file, 'utf8');
      if (
        /from\s+['"][^'"]*(?:apps\/api|apps\/server|apps\/control-plane|apps\/edge-cloudflare|src\/server)/.test(
          content
        )
      ) {
        errors.push(
          `Boundary violation: web surface ${path.relative(rootDir, file)} imports backend/edge plane runtime.`
        );
      }
      if (/from\s+['"]@craft\/ui['"]/.test(content)) consumesCraftUi = true;
      if (/from\s+['"]@craft\/theme['"]/.test(content)) consumesCraftTheme = true;
      if (/from\s+['"]@craft\/sdk['"]/.test(content)) consumesCraftSdk = true;

      // Ensure no web surface file references server-only secret env keys
      if (!file.endsWith('next.config.ts')) {
        for (const secretKey of secretEnvKeys) {
          if (content.includes(`process.env.${secretKey}`) || content.includes(`import.meta.env.${secretKey}`)) {
            errors.push(
              `Env contract violation: web surface ${path.relative(rootDir, file)} references server-only secret '${secretKey}'.`
            );
          }
        }
      }
    }

    if (
      webApp.strictUiGovernance &&
      webFiles.length > 0 &&
      (!consumesCraftUi || !consumesCraftTheme || !consumesCraftSdk)
    ) {
      errors.push(
        `Multi-web UI governance violation: ${webApp.id} (${webApp.path}) must consume '@craft/ui', '@craft/theme', and '@craft/sdk'.`
      );
    }
  }

  // 3. Shared Packages: Zero apps/ imports, Zero src/ reverse-imports, and Strict 4-Tier Package DAG
  const packageFiles = walk(path.join(rootDir, 'packages'), /\.(ts|tsx)$/);
  const pkgTierById = new Map<string, number>();
  const pkgByDir = new Map<string, { id: string; tier: number }>();
  if (registry) {
    for (const p of registry.packages) {
      pkgTierById.set(p.id, p.tier);
      pkgByDir.set(p.path.replace(/\\/g, '/'), { id: p.id, tier: p.tier });
    }
  }

  for (const file of packageFiles) {
    const rel = path.relative(rootDir, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf8');
    if (/from\s+['"][^'"]*apps\//.test(content)) {
      errors.push(`Boundary violation: shared package ${rel} imports from apps/.`);
    }
    if (/from\s+['"](?:\.\.\/)+src\//.test(content) || /from\s+['"]@\/src\//.test(content)) {
      errors.push(`Reverse-dependency violation: shared package (${rel}) must never import from src/.`);
    }

    // Strict 4-Tier DAG check
    if (registry) {
      const parts = rel.split('/');
      const pkgRel = `${parts[0]}/${parts[1]}`;
      const pkgMeta = pkgByDir.get(pkgRel);
      if (pkgMeta) {
        const tierRule = registry.packageTiers[String(pkgMeta.tier)];
        const allowed = new Set(tierRule?.allowedImportTiers ?? []);
        const craftImportRe = /from\s+['"](@craft\/[a-z0-9-]+)['"]/g;
        for (const m of content.matchAll(craftImportRe)) {
          const targetId = m[1];
          if (targetId === pkgMeta.id) continue;
          const targetTier = pkgTierById.get(targetId);
          if (targetTier === undefined) {
            errors.push(
              `Package DAG violation: ${pkgMeta.id} (${rel}) imports unregistered package '${targetId}'.`
            );
          } else if (!allowed.has(targetTier)) {
            errors.push(
              `Package DAG violation: ${pkgMeta.id} (Tier ${pkgMeta.tier}) in ${rel} cannot import ${targetId} (Tier ${targetTier}); allowed tiers: [${[...allowed].join(', ')}].`
            );
          }
        }
      }
    }
  }

  // 3b. Zero Legacy Shim Guard across all web apps, scripts, and tooling
  for (const shimRel of LEGACY_SHIM_PATHS) {
    if (fs.existsSync(path.join(rootDir, shimRel))) {
      errors.push(
        `Legacy shim regression: ${shimRel} must remain deleted; consume '@craft/ui', '@craft/theme', '@craft/kernel', or '@craft/addons' directly.`
      );
    }
  }

  const legacyShimImportRe =
    /from\s+['"][^'"]*(?:components\/primitives\/CraftPrimitives|components\/clm\/(?:SegmentedTabs|SectionHeader|SplitWorkspaceLayout|WorldKpiStrip)|components\/model-views\/(?:ModelListView|ModelCardGridView|ModelFormDialog|RecordInspectorDrawer|WorldOperationsQueue)|design\/illustration\/CraftBrandMarks|design\/tokens\/craftTokens|\.\.\/primitives\/CraftPrimitives|\.\.\/clm\/(?:SegmentedTabs|SectionHeader|SplitWorkspaceLayout|WorldKpiStrip)|providers\/(?:apiClient|useOrm)|kernel\/(?:types|rbac|registry|addons(?:\/[A-Za-z0-9_-]+)?)(?:\.ts)?|app\/shell\/layoutEngine(?:\.ts)?|app\/world\/(?:universeRegistry|bellumRegistry)(?:\.ts)?)['"]/;

  const guardedFiles = [
    ...webApps.flatMap((w) => walk(path.join(rootDir, w.path), /\.(ts|tsx)$/)),
    ...walk(path.join(rootDir, 'scripts'), /\.(ts|tsx)$/),
    ...walk(path.join(rootDir, 'tooling'), /\.(ts|tsx)$/).filter(
      (f) => !f.endsWith('boundary-check.ts')
    ),
  ];

  for (const file of guardedFiles) {
    const rel = path.relative(rootDir, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf8');
    if (legacyShimImportRe.test(content)) {
      errors.push(
        `UI consumer parity violation: ${rel} imports legacy local shim instead of '@craft/ui', '@craft/theme', '@craft/sdk', '@craft/blocks', '@craft/kernel', or '@craft/addons'.`
      );
    }
  }

  // 3c. Single-Gate Client SDK Transport Guard (zero raw fetch / EventSource outside @craft/sdk)
  const sdkGuardedFiles = [
    ...webApps.flatMap((w) => walk(path.join(rootDir, w.path, 'src'), /\.(ts|tsx)$/)),
    ...walk(path.join(rootDir, 'packages', 'blocks', 'src'), /\.(ts|tsx)$/),
    ...walk(path.join(rootDir, 'packages', 'ui', 'src'), /\.(ts|tsx)$/),
  ].filter((f) => !f.endsWith('.test.ts'));
  const cliEntryFile = path.join(rootDir, 'apps', 'coding-agent', 'ts-cli', 'src', 'index.ts');
  if (fs.existsSync(cliEntryFile)) {
    sdkGuardedFiles.push(cliEntryFile);
  }

  const rawFetchRe = /\bfetch\s*\(/;
  const rawEventSourceRe = /\bnew\s+EventSource\s*\(/;
  for (const file of sdkGuardedFiles) {
    const rel = path.relative(rootDir, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf8');
    if (rawFetchRe.test(content)) {
      errors.push(
        `SDK single-gate violation: ${rel} invokes raw fetch() directly; route all client HTTP calls through '@craft/sdk'.`
      );
    }
    if (rawEventSourceRe.test(content)) {
      errors.push(
        `SDK single-gate violation: ${rel} constructs raw EventSource() directly; subscribe via craftSdk.streams in '@craft/sdk'.`
      );
    }
  }

  // 3d. Zero Hardcoded #HEX Color Guard across ALL client UI surfaces (App, shell, overlays, navigation, features), @craft/blocks, and @craft/ui
  const hexGuardedFiles = [
    ...webApps.flatMap((w) => [
      ...walk(path.join(rootDir, w.path, 'src', 'features'), /\.(ts|tsx)$/),
      ...walk(path.join(rootDir, w.path, 'src', 'app', 'world', 'overlays'), /\.(ts|tsx)$/),
      ...walk(path.join(rootDir, w.path, 'src', 'app', 'world', 'navigation'), /\.(ts|tsx)$/),
      ...walk(path.join(rootDir, w.path, 'src', 'app', 'shell'), /\.(ts|tsx)$/),
      ...walk(path.join(rootDir, w.path, 'src', 'app', 'providers'), /\.(ts|tsx)$/),
      ...(fs.existsSync(path.join(rootDir, w.path, 'src', 'App.tsx'))
        ? [path.join(rootDir, w.path, 'src', 'App.tsx')]
        : []),
    ]),
    ...walk(path.join(rootDir, 'packages', 'blocks', 'src'), /\.(ts|tsx)$/),
    ...walk(path.join(rootDir, 'packages', 'ui', 'src'), /\.(ts|tsx)$/),
  ].filter((f) => !f.endsWith('.test.ts') && !f.endsWith('BrandMarks.tsx'));

  const hexLiteralRe = /#[0-9A-Fa-f]{3,8}\b/;
  for (const file of hexGuardedFiles) {
    const rel = path.relative(rootDir, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf8');
    const match = hexLiteralRe.exec(content);
    if (match) {
      errors.push(
        `Design token hex violation: ${rel} contains hardcoded hex literal '${match[0]}'; use semantic CSS variables or '@craft/theme' tokens.`
      );
    }
  }

  // 4. Verify central /contracts/schema-version.json checksums AND Go //go:embed bundle byte-for-byte parity
  const schemaVerPath = path.join(rootDir, 'contracts', 'schema-version.json');
  if (!fs.existsSync(schemaVerPath)) {
    errors.push('Missing contracts/schema-version.json. Run `npm run contracts:sync`.');
  } else {
    const manifest = JSON.parse(fs.readFileSync(schemaVerPath, 'utf8')) as {
      files: Record<string, string>;
    };
    const requiredContracts = [
      'forge-loom.schema.json',
      'api-routes.json',
      'workspace-registry.json',
      'env-schema.json',
      'design-tokens.json',
      'control-plane.json',
    ];
    for (const requiredContract of requiredContracts) {
      if (!manifest.files[requiredContract]) {
        errors.push(`Missing ${requiredContract} in contracts/schema-version.json. Run \`npm run contracts:sync\`.`);
      }
    }

    // Every contract that sits in the directory has to be in the manifest.
    //
    // The check above only asks whether the contracts the manifest names are
    // there. A contract that sat outside it had no checksum of its own, was
    // not part of the master checksum, and never reached the Go bundle, and
    // nothing said so.
    const contractsDir = path.join(rootDir, 'contracts');
    for (const file of fs.readdirSync(contractsDir).filter((f) => f.endsWith('.json'))) {
      if (file === 'schema-version.json') continue;
      if (!manifest.files[file]) {
        errors.push(
          `Contract contracts/${file} is not in contracts/schema-version.json, so it has no checksum and never reaches the Go bundle. Add it to STATIC_CONTRACTS in tooling/sync-contracts.ts and run \`npm run contracts:sync\`.`
        );
      }
    }

    const goBundleDir = path.join(rootDir, 'apps', 'control-plane', 'internal', 'contracts', 'bundle');
    for (const [name, expectedHash] of Object.entries(manifest.files)) {
      const target = path.join(rootDir, 'contracts', name);
      if (!fs.existsSync(target)) {
        errors.push(`Missing contract file referenced in schema-version.json: contracts/${name}`);
        continue;
      }
      const raw = fs.readFileSync(target, 'utf8');
      const actualHash = crypto.createHash('sha256').update(raw).digest('hex');
      if (actualHash !== expectedHash) {
        errors.push(`Contract checksum drift detected in contracts/${name}. Run \`npm run contracts:sync\`.`);
      }

      // Go embedded bundle mirror parity
      const goTarget = path.join(goBundleDir, name);
      if (!fs.existsSync(goTarget)) {
        errors.push(`Go contract parity violation: missing apps/control-plane/internal/contracts/bundle/${name}. Run \`npm run contracts:sync\`.`);
      } else {
        const goHash = crypto.createHash('sha256').update(fs.readFileSync(goTarget, 'utf8')).digest('hex');
        if (goHash !== actualHash) {
          errors.push(`Go contract parity violation: bundle/${name} drifted from contracts/${name}. Run \`npm run contracts:sync\`.`);
        }
      }
    }

    const goSchemaVer = path.join(goBundleDir, 'schema-version.json');
    if (!fs.existsSync(goSchemaVer)) {
      errors.push('Go contract parity violation: missing bundle/schema-version.json. Run `npm run contracts:sync`.');
    } else {
      const rootSvHash = crypto.createHash('sha256').update(fs.readFileSync(schemaVerPath, 'utf8')).digest('hex');
      const goSvHash = crypto.createHash('sha256').update(fs.readFileSync(goSchemaVer, 'utf8')).digest('hex');
      if (rootSvHash !== goSvHash) {
        errors.push('Go contract parity violation: bundle/schema-version.json drifted from contracts/schema-version.json.');
      }
    }
  }

  // 5. Verify 100% bi-directional API route parity (Control Plane Bridge + Data Plane ORM & Native Fastify)
  const routeParity = checkControlPlaneRouteParity(rootDir);
  for (const r of routeParity.missingFromContract) {
    errors.push(`API route parity drift: mounted bridge route '${r}' is missing from contracts/api-routes.json.`);
  }
  for (const r of routeParity.missingFromRouter) {
    errors.push(`API route parity drift: contracted bridge route '${r}' is not mounted in controlPlaneRouter.ts.`);
  }

  const dataPlaneParity = checkDataPlaneRouteParity(rootDir);
  for (const r of dataPlaneParity.missingFromContract) {
    errors.push(`API route parity drift: mounted data-plane route '${r}' is missing from contracts/api-routes.json.`);
  }
  for (const r of dataPlaneParity.missingFromRouter) {
    errors.push(`API route parity drift: contracted data-plane route '${r}' is not mounted in apps/api.`);
  }

  // 6. Verify 3-Language Contract Embedding Parity (TS <-> Rust <-> Go)
  const rustContractsPath = path.join(rootDir, 'crates', 'craft-contracts', 'src', 'lib.rs');
  if (fs.existsSync(rustContractsPath)) {
    const rustSrc = fs.readFileSync(rustContractsPath, 'utf8');
    for (const requiredEmbed of [
      'forge-loom.schema.json',
      'api-routes.json',
      'control-plane.json',
      'workspace-registry.json',
      'env-schema.json',
      'design-tokens.json',
    ]) {
      if (!rustSrc.includes(requiredEmbed)) {
        errors.push(`Rust contract parity violation: crates/craft-contracts/src/lib.rs must embed ${requiredEmbed}.`);
      }
    }
    if (!rustSrc.includes('pub struct WorkflowStep') || rustSrc.includes('pub steps: Vec<String>')) {
      errors.push('Rust contract parity violation: WorkflowChain.steps must deserialize structured WorkflowStep objects.');
    }
  }
  const tsContractsPath = path.join(rootDir, 'packages', 'contracts', 'src', 'index.ts');
  if (fs.existsSync(tsContractsPath)) {
    const tsSrc = fs.readFileSync(tsContractsPath, 'utf8');
    for (const reqExport of [
      'FORGE_LOOM_CONTRACT',
      'WORKSPACE_REGISTRY_CONTRACT',
      'ENV_SCHEMA_CONTRACT',
      'DESIGN_TOKENS_CONTRACT',
    ]) {
      if (!tsSrc.includes(reqExport)) {
        errors.push(`TS contract parity violation: packages/contracts/src/index.ts must export ${reqExport}.`);
      }
    }
  }
  const goContractsPath = path.join(rootDir, 'apps', 'control-plane', 'internal', 'contracts', 'contracts.go');
  if (!fs.existsSync(goContractsPath)) {
    errors.push('Go contract parity violation: missing apps/control-plane/internal/contracts/contracts.go.');
  } else {
    const goSrc = fs.readFileSync(goContractsPath, 'utf8');
    if (!goSrc.includes('//go:embed bundle/*.json') || !goSrc.includes('VerifyBundleIntegrity')) {
      errors.push('Go contract parity violation: contracts.go must embed bundle/*.json and expose VerifyBundleIntegrity.');
    }
  }

  // 6b. Environment Variables Contract Parity (.env.example <-> contracts/env-schema.json)
  if (envSchema) {
    const envExamplePath = path.join(rootDir, '.env.example');
    const exampleKeys = new Set<string>();
    if (fs.existsSync(envExamplePath)) {
      for (const line of fs.readFileSync(envExamplePath, 'utf8').split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) exampleKeys.add(trimmed.slice(0, eqIdx).trim());
      }
    }
    const contractedKeys = new Map(envSchema.variables.map((v) => [v.key, v]));
    for (const key of exampleKeys) {
      if (!contractedKeys.has(key)) {
        errors.push(`Env contract violation: '${key}' in .env.example is missing from contracts/env-schema.json.`);
      }
    }
    for (const v of envSchema.variables) {
      if (v.inEnvExample && !exampleKeys.has(v.key)) {
        errors.push(`Env contract violation: contracted variable '${v.key}' is missing from .env.example.`);
      }
      if (v.sensitivity === 'secret') {
        for (const prefix of envSchema.rules.forbidSecretClientPrefixes) {
          if (v.key.startsWith(prefix)) {
            errors.push(`Env contract violation: secret variable '${v.key}' uses forbidden public client prefix '${prefix}'.`);
          }
        }
      }
    }
  }

  // 7. Verify every Rust workspace member listed in root Cargo.toml exists with a Cargo.toml
  const rootCargo = fs.readFileSync(path.join(rootDir, 'Cargo.toml'), 'utf8');
  const membersBlock = /members\s*=\s*\[([\s\S]*?)\]/.exec(rootCargo);
  if (!membersBlock) {
    errors.push('Root Cargo.toml missing [workspace] members array.');
  } else {
    const members = Array.from(membersBlock[1].matchAll(/"([^"]+)"/g)).map((m) => m[1]);
    for (const member of members) {
      const memberCargo = path.join(rootDir, member, 'Cargo.toml');
      if (!fs.existsSync(memberCargo)) {
        errors.push(`Rust workspace member missing Cargo.toml: ${member}/Cargo.toml`);
      }
    }
  }

  // 8. Secret literal scan across source directories
  const secretRe = /(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{20,}|ghp_[0-9A-Za-z]{20,})/;
  for (const dir of ['packages', 'apps', 'crates', 'tooling']) {
    for (const file of walk(path.join(rootDir, dir), /\.(ts|tsx|rs|go)$/)) {
      const content = fs.readFileSync(file, 'utf8');
      if (secretRe.test(content)) {
        errors.push(`Hardcoded credential pattern detected in ${path.relative(rootDir, file)}.`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = runArchitectureBoundaryCheck();
  if (!result.ok) {
    console.error('[craft:boundaries] FAILED:');
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
  console.log(
    '[craft:boundaries] PASSED — 0 layer/DAG/inventory violations, pure Rust server, 0 legacy shims, 0 raw client fetch/EventSource, 0 feature/UI hex drift, 100% Full API & TS<->Rust<->Go contract parity, 0 secret leaks.'
  );
}
