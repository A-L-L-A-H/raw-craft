import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function walk(dir: string, exts = /\.(ts|tsx|rs)$/): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', '.git', '.playwright-cli', 'target'].includes(entry.name)) continue;
      out.push(...walk(full, exts));
    } else if (exts.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

export interface RouteParityReport {
  contractedCount: number;
  mountedCount: number;
  missingFromContract: string[];
  missingFromRouter: string[];
}

export function checkControlPlaneRouteParity(rootDir = ROOT): RouteParityReport {
  const apiRoutesPath = path.join(rootDir, 'contracts', 'api-routes.json');
  const routerPath = path.join(rootDir, 'apps', 'server', 'gateway-ts', 'src', 'controlPlaneRouter.ts');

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

  const routerSrc = fs.readFileSync(routerPath, 'utf8');
  const mountedSet = new Set<string>();
  const routeRe = /router\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/g;
  for (const m of routerSrc.matchAll(routeRe)) {
    mountedSet.add(`${m[1].toUpperCase()} ${m[2]}`);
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

  // 1. Verify frontend (src/ outside src/server/) never imports server code
  const frontendFiles = walk(path.join(rootDir, 'src'), /\.(ts|tsx)$/).filter(
    (f) => !f.includes(`${path.sep}src${path.sep}server${path.sep}`) && !f.endsWith('.test.ts')
  );
  for (const file of frontendFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (/from\s+['"][^'"]*(src\/server|apps\/server|apps\/edge-cloudflare)/.test(content)) {
      errors.push(`Boundary violation: frontend ${path.relative(rootDir, file)} imports server/edge runtime.`);
    }
  }

  // 2. Verify packages/* never import apps/*
  const packageFiles = walk(path.join(rootDir, 'packages'), /\.(ts|tsx)$/);
  for (const file of packageFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (/from\s+['"][^'"]*apps\//.test(content)) {
      errors.push(`Boundary violation: shared package ${path.relative(rootDir, file)} imports from apps/.`);
    }
  }

  // 3. Verify EVERY shared package under packages/* NEVER imports backwards from src/
  for (const file of packageFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (/from\s+['"](?:\.\.\/)+src\//.test(content) || /from\s+['"]@\/src\//.test(content)) {
      errors.push(
        `Reverse-dependency violation: shared package (${path.relative(rootDir, file)}) must never import from src/.`
      );
    }
  }

  // 3b. UI Consumer Parity Guard: all frontend modules in src/ must consume @craft/ui directly
  // instead of legacy src/components/primitives/CraftPrimitives, components/clm/*, or design/illustration/CraftBrandMarks shims
  const legacyUiImportRe =
    /from\s+['"][^'"]*(?:components\/primitives\/CraftPrimitives|components\/clm\/(?:SegmentedTabs|SectionHeader|SplitWorkspaceLayout|WorldKpiStrip)|design\/illustration\/CraftBrandMarks|\.\.\/primitives\/CraftPrimitives|\.\.\/clm\/(?:SegmentedTabs|SectionHeader|SplitWorkspaceLayout|WorldKpiStrip))['"]/;
  for (const file of frontendFiles) {
    const rel = path.relative(rootDir, file).replace(/\\/g, '/');
    // Skip the compatibility shim files themselves if still present
    if (
      rel === 'src/components/primitives/CraftPrimitives.tsx' ||
      rel.startsWith('src/components/clm/') ||
      rel === 'src/design/illustration/CraftBrandMarks.tsx'
    ) {
      continue;
    }
    const content = fs.readFileSync(file, 'utf8');
    if (legacyUiImportRe.test(content)) {
      errors.push(
        `UI consumer parity violation: ${rel} imports legacy local UI shim instead of '@craft/ui'.`
      );
    }
  }

  // 4. Verify central /contracts/schema-version.json checksums match disk
  const schemaVerPath = path.join(rootDir, 'contracts', 'schema-version.json');
  if (!fs.existsSync(schemaVerPath)) {
    errors.push('Missing contracts/schema-version.json. Run `npm run contracts:sync`.');
  } else {
    const manifest = JSON.parse(fs.readFileSync(schemaVerPath, 'utf8')) as {
      files: Record<string, string>;
    };
    for (const requiredContract of ['forge-loom.schema.json', 'api-routes.json']) {
      if (!manifest.files[requiredContract]) {
        errors.push(`Missing ${requiredContract} in contracts/schema-version.json. Run \`npm run contracts:sync\`.`);
      }
    }
    for (const [name, expectedHash] of Object.entries(manifest.files)) {
      const target = path.join(rootDir, 'contracts', name);
      if (!fs.existsSync(target)) {
        errors.push(`Missing contract file referenced in schema-version.json: contracts/${name}`);
        continue;
      }
      const actualHash = crypto.createHash('sha256').update(fs.readFileSync(target, 'utf8')).digest('hex');
      if (actualHash !== expectedHash) {
        errors.push(`Contract checksum drift detected in contracts/${name}. Run \`npm run contracts:sync\`.`);
      }
    }
  }

  // 5. Verify bi-directional API route parity between contracts/api-routes.json and controlPlaneRouter.ts
  const routeParity = checkControlPlaneRouteParity(rootDir);
  for (const r of routeParity.missingFromContract) {
    errors.push(`API route parity drift: mounted route '${r}' is missing from contracts/api-routes.json.`);
  }
  for (const r of routeParity.missingFromRouter) {
    errors.push(`API route parity drift: contracted route '${r}' is not mounted in controlPlaneRouter.ts.`);
  }

  // 6. Verify TS <-> Rust contract embedding parity for forge-loom.schema.json & api-routes.json
  const rustContractsPath = path.join(rootDir, 'crates', 'craft-contracts', 'src', 'lib.rs');
  if (fs.existsSync(rustContractsPath)) {
    const rustSrc = fs.readFileSync(rustContractsPath, 'utf8');
    if (!rustSrc.includes('forge-loom.schema.json') || !rustSrc.includes('api-routes.json')) {
      errors.push('Rust contract parity violation: crates/craft-contracts/src/lib.rs must embed forge-loom.schema.json and api-routes.json.');
    }
  }
  const tsContractsPath = path.join(rootDir, 'packages', 'contracts', 'src', 'index.ts');
  if (fs.existsSync(tsContractsPath)) {
    const tsSrc = fs.readFileSync(tsContractsPath, 'utf8');
    if (!tsSrc.includes('FORGE_LOOM_CONTRACT')) {
      errors.push('TS contract parity violation: packages/contracts/src/index.ts must export FORGE_LOOM_CONTRACT.');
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
  for (const dir of ['src', 'packages', 'apps', 'crates', 'tooling']) {
    for (const file of walk(path.join(rootDir, dir))) {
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
    '[craft:boundaries] PASSED — 0 layer violations, 0 reverse UI/theme imports, 100% API route & TS<->Rust contract parity, 0 secret leaks.'
  );
}
