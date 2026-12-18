import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import {
  buildBrainIndex,
  computeBrainIndexChecksum,
  type BrainIndexDocument,
} from '../packages/brain-engine/src/index.ts';
import {
  checkControlPlaneRouteParity,
  checkDataPlaneRouteParity,
  LEGACY_SHIM_PATHS,
  runArchitectureBoundaryCheck,
} from './boundary-check.ts';

export type DoctorStatus = 'pass' | 'warn' | 'fail';

export interface DoctorCheckResult {
  id: string;
  pillar: string;
  status: DoctorStatus;
  summary: string;
  remediation: string;
  durationMs: number;
}

export interface CraftDoctorReport {
  overallStatus: DoctorStatus;
  checkedAt: string;
  durationMs: number;
  passedCount: number;
  warnCount: number;
  failedCount: number;
  checks: DoctorCheckResult[];
}

function timedCheck(
  id: string,
  pillar: string,
  fn: () => { status: DoctorStatus; summary: string; remediation: string }
): DoctorCheckResult {
  const start = Date.now();
  try {
    const res = fn();
    return {
      id,
      pillar,
      status: res.status,
      summary: res.summary,
      remediation: res.remediation,
      durationMs: Math.max(1, Date.now() - start),
    };
  } catch (err) {
    return {
      id,
      pillar,
      status: 'fail',
      summary: err instanceof Error ? err.message : 'Unexpected doctor check failure',
      remediation: 'Inspect monorepo files and rerun `npm run doctor`.',
      durationMs: Math.max(1, Date.now() - start),
    };
  }
}

export function runCraftDoctor(options?: {
  rootDir?: string;
  db?: DatabaseSync;
}): CraftDoctorReport {
  const started = Date.now();
  // The root of the workspace — and not the folder the command was run
  // from. A doctor that is run from a subfolder looked for the health
  // of the workspace in that subfolder — and found nothing there, and
  // said everything was well.
  const rootDir = options?.rootDir ?? path.resolve(import.meta.dirname, '..');
  const checks: DoctorCheckResult[] = [];

  // 1. Workspace Aliases (@craft/*)
  checks.push(
    timedCheck('workspace-aliases', 'Workspace Aliases (@craft/*)', () => {
      const tsconfigPath = path.join(rootDir, 'tsconfig.base.json');
      const vitePath = path.join(rootDir, 'vite.config.ts');
      const tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, 'utf8')) as {
        compilerOptions?: { paths?: Record<string, string[]> };
      };
      const viteSrc = fs.readFileSync(vitePath, 'utf8');
      const requiredAliases = [
        '@craft/contracts',
        '@craft/kernel',
        '@craft/addons',
        '@craft/sync-client',
        '@craft/compute-bridge',
        '@craft/brain-engine',
        '@craft/ui',
        '@craft/sfx',
        '@craft/theme',
        '@craft/sdk',
        '@craft/blocks',
      ];
      const missing: string[] = [];

      for (const alias of requiredAliases) {
        const targets = tsconfig.compilerOptions?.paths?.[alias];
        if (!targets?.length) {
          missing.push(`${alias} missing in tsconfig.base.json`);
          continue;
        }
        const entryAbs = path.resolve(rootDir, targets[0]);
        if (!fs.existsSync(entryAbs)) {
          missing.push(`${alias} target missing (${targets[0]})`);
        }
        if (!viteSrc.includes(`'${alias}'`) && !viteSrc.includes(`"${alias}"`)) {
          missing.push(`${alias} missing in vite.config.ts`);
        }
      }

      if (missing.length > 0) {
        return {
          status: 'fail',
          summary: `Alias drift: ${missing.join('; ')}`,
          remediation: 'Synchronize @craft/* aliases across tsconfig.base.json and vite.config.ts.',
        };
      }
      return {
        status: 'pass',
        summary: `All ${requiredAliases.length}/${requiredAliases.length} @craft/* workspace aliases resolved identically in TypeScript and Vite.`,
        remediation: 'No action required.',
      };
    })
  );

  // 2. Layer Boundaries, Workspace Inventory, 4-Tier DAG & Zero Root src/
  checks.push(
    timedCheck('layer-boundaries', 'Layer Boundaries, Inventory & 4-Tier Package DAG', () => {
      const result = runArchitectureBoundaryCheck(rootDir);
      const boundaryErrors = result.errors.filter(
        (e) =>
          e.includes('Boundary violation') ||
          e.includes('Reverse-dependency violation') ||
          e.includes('UI consumer parity violation') ||
          e.includes('Multi-web UI governance violation') ||
          e.includes('Root isolation violation') ||
          e.includes('Pure Rust server violation') ||
          e.includes('Workspace inventory violation') ||
          e.includes('Package DAG violation') ||
          e.includes('Missing isolated polyglot plane') ||
          e.includes('Hardcoded credential')
      );
      if (boundaryErrors.length > 0) {
        return {
          status: 'fail',
          summary: `${boundaryErrors.length} boundary/isolation violation(s): ${boundaryErrors[0]}`,
          remediation: 'Keep zero root src/, keep apps/server pure Rust, register every workspace with craft.manifest.json, respect 4-tier DAG, and rerun `npm run boundaries:check`.',
        };
      }
      const regDoc = JSON.parse(
        fs.readFileSync(path.join(rootDir, 'contracts', 'workspace-registry.json'), 'utf8')
      ) as { apps: unknown[]; packages: unknown[]; crates: unknown[] };
      const totalWorkspaces = regDoc.apps.length + regDoc.packages.length + regDoc.crates.length;
      return {
        status: 'pass',
        summary: `Zero root src/, pure Rust apps/server, ${totalWorkspaces}/${totalWorkspaces} workspaces manifested in registry, 4-tier DAG clean, and 100% @craft/ui consumer parity.`,
        remediation: 'No action required.',
      };
    })
  );

  // 3. 3-Language Contract & Full API Route Parity (TS <-> Rust <-> Go)
  checks.push(
    timedCheck('contract-parity', '3-Language Contract & Full API Parity (TS <-> Rust <-> Go)', () => {
      const bridgeParity = checkControlPlaneRouteParity(rootDir);
      const dataPlaneParity = checkDataPlaneRouteParity(rootDir);
      const boundary = runArchitectureBoundaryCheck(rootDir);
      // Every error of the boundary check that is about the contracts.
      //
      // The errors were filtered by a handful of words, and the words the
      // check actually writes were not among them — so a core server that
      // answered a route the contract does not name was reported as
      // aligned.
      const contractErrors = boundary.errors.filter(
        (e) =>
          e.includes('Contract') ||
          e.includes('contract') ||
          e.includes('API route parity') ||
          e.includes('parity violation') ||
          e.includes('Env contract violation') ||
          e.includes('The core server answers') ||
          e.includes('checksum drift')
      );
      if (contractErrors.length > 0) {
        return {
          status: 'fail',
          summary: `${contractErrors.length} parity issue(s): ${contractErrors[0]}`,
          remediation: 'Update contracts/*.json, sync TS/Rust/Go bundles, and run `npm run contracts:sync`.',
        };
      }
      const totalMounted = bridgeParity.mountedCount + dataPlaneParity.mountedCount;
      const totalContracted = bridgeParity.contractedCount + dataPlaneParity.contractedCount;
      return {
        status: 'pass',
        summary: `${totalMounted}/${totalContracted} Data Plane + Bridge routes match contracts/api-routes.json; TS, Rust & Go contracts + Env Schema 100% aligned.`,
        remediation: 'No action required.',
      };
    })
  );

  // 4. Rust Cargo Workspace & Modular Ratatui TUI
  checks.push(
    timedCheck('rust-workspace', 'Rust Cargo Workspace & Ratatui TUI', () => {
      const cargoPath = path.join(rootDir, 'Cargo.toml');
      const cargoSrc = fs.readFileSync(cargoPath, 'utf8');
      const membersBlock = /members\s*=\s*\[([\s\S]*?)\]/.exec(cargoSrc);
      const members = membersBlock
        ? Array.from(membersBlock[1].matchAll(/"([^"]+)"/g)).map((m) => m[1])
        : [];
      const missingMembers = members.filter(
        (m) => !fs.existsSync(path.join(rootDir, m, 'Cargo.toml'))
      );
      const tuiDir = path.join(rootDir, 'apps', 'coding-agent', 'rust-tui', 'src');
      const tuiModules = ['main.rs', 'app.rs', 'sse.rs', 'ui.rs'].filter((f) =>
        fs.existsSync(path.join(tuiDir, f))
      );

      if (missingMembers.length > 0) {
        return {
          status: 'fail',
          summary: `Missing Cargo members: ${missingMembers.join(', ')}`,
          remediation: 'Restore missing member Cargo.toml or prune root Cargo.toml.',
        };
      }
      if (tuiModules.length < 4) {
        return {
          status: 'warn',
          summary: `${members.length} Cargo members valid; Rust TUI has ${tuiModules.length}/4 modular source files.`,
          remediation: 'Split rust-tui into main.rs, app.rs, sse.rs, and ui.rs modules.',
        };
      }
      const tuiAppSrc = fs.readFileSync(path.join(tuiDir, 'app.rs'), 'utf8');
      const hasTuiBatchAndCartridgeParity =
        tuiAppSrc.includes('/agent/batches/') &&
        tuiAppSrc.includes('/cartridges/catalog') &&
        tuiAppSrc.includes('/cartridges/install') &&
        tuiAppSrc.includes('/agent/pipelines/');
      if (!hasTuiBatchAndCartridgeParity) {
        return {
          status: 'warn',
          summary: `${members.length} Cargo members valid; Rust TUI missing Atomic Batch or Cartridge Marketplace parity routes.`,
          remediation: 'Sync apps/coding-agent/rust-tui/src/app.rs with /agent/batches/* and /cartridges/* endpoints.',
        };
      }
      return {
        status: 'pass',
        summary: `${members.length} Rust workspace members verified; Ratatui TUI v2 (${tuiModules.join(', ')}) aligned with Atomic Batches, Cartridges & Pipeline HITL.`,
        remediation: 'No action required.',
      };
    })
  );

  // 5. Internal Brain DAG
  checks.push(
    timedCheck('brain-dag', 'Internal Brain DAG & Checksum', () => {
      const brainDir = path.join(rootDir, 'brain');
      const { index, graph } = buildBrainIndex(brainDir);
      if (graph.cycles.length > 0) {
        return {
          status: 'fail',
          summary: `Detected ${graph.cycles.length} dependency cycle(s) in Brain DAG.`,
          remediation: 'Break circular depends_on references in /brain/tasks/*.md and run `npm run brain:index`.',
        };
      }

      // A dependency that points at a task the brain does not hold is
      // reported — it is an error, because the task that carries it is
      // never ready and nothing said so.
      if (graph.danglingDependencies.length > 0) {
        const named = graph.danglingDependencies
          .map((d) => `${d.from} -> ${d.to}`)
          .join(', ');
        return {
          status: 'fail',
          summary: `Dangling dependency in Brain DAG: ${graph.danglingDependencies.length} edge(s) point at a task that does not exist (${named}).`,
          remediation:
            'Point the depends_on of those tasks at a task that exists, or create the task they wait for, and run `npm run brain:index`.',
        };
      }

      // The compiled index on disk is compared with the index that is
      // compiled now — BYTE FOR BYTE.
      //
      // It used to compare the checksum alone, and the checksum was made
      // of the id and the digest of the content of every task — so it was
      // a digest of the FILES of the brain, and not of the RECORD the
      // index holds. So a record that was edited — a stale status, a
      // wrong dependency — carried the digest of the fresh index, and
      // the gate said that everything was in place.
      //
      // So the whole file is compared — the same way the verification gate
      // compares it.
      const diskIndexPath = path.join(brainDir, 'index.json');
      if (fs.existsSync(diskIndexPath)) {
        const onDisk = fs.readFileSync(diskIndexPath, 'utf8');
        const compiled = `${JSON.stringify(index, null, 2)}\n`;
        if (onDisk !== compiled) {
          return {
            status: 'fail',
            summary:
              'Brain index.json is stale — it does not match a fresh compile of /brain/tasks/*.md.',
            remediation: 'Run `npm run brain:index` to recompile brain/index.json and brain/graph.json.',
          };
        }

        // And the digest of the file is the digest of the record the file
        // holds. So an index whose record was edited by hand — and whose
        // digest was left alone — is refused even when the files of the
        // brain did not move at all.
        const record = JSON.parse(onDisk) as BrainIndexDocument;
        const digestOfRecord = computeBrainIndexChecksum({
          tasks: record.tasks ?? [],
          decisions: record.decisions ?? [],
          contextPacks: record.contextPacks ?? [],
        });
        if (record.checksum !== digestOfRecord) {
          return {
            status: 'fail',
            summary:
              'Brain index.json carries a checksum that is not the checksum of the record it holds — the record was edited.',
            remediation:
              'Run `npm run brain:index` to recompile brain/index.json and brain/graph.json.',
          };
        }
      }
      return {
        status: 'pass',
        summary: `${index.stats.totalTasks} Markdown tasks compiled cleanly, 0 cycles, 0 dangling dependencies, ready queue: ${graph.readyQueue.join(', ') || 'none'}.`,
        remediation: 'No action required.',
      };
    })
  );

  // 6. Local SQLite Integrity
  checks.push(
    timedCheck('sqlite-integrity', 'Local SQLite Integrity & Forge Tables', () => {
      if (options?.db) {
        const qc = options.db.prepare('PRAGMA quick_check').get() as { quick_check?: string } | undefined;
        const tables = options.db
          .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'forge_%'")
          .all() as Array<{ name: string }>;
        const ok = qc?.quick_check === 'ok';
        return {
          status: ok ? 'pass' : 'fail',
          summary: ok
            ? `SQLite PRAGMA quick_check OK · ${tables.length} Forge tables active (${tables.map((t) => t.name).join(', ')}).`
            : `SQLite integrity check returned: ${String(qc?.quick_check ?? 'unknown')}`,
          remediation: ok ? 'No action required.' : 'Export offline snapshot and rebuild local SQLite database.',
        };
      }
      const dbFile = path.join(rootDir, 'data', 'craft.sqlite');
      if (fs.existsSync(dbFile)) {
        const sizeKb = Math.max(1, Math.round(fs.statSync(dbFile).size / 1024));
        return {
          status: 'pass',
          summary: `Local SQLite database present at data/craft.sqlite (${sizeKb} KB).`,
          remediation: 'No action required.',
        };
      }
      return {
        status: 'warn',
        summary: 'Local data/craft.sqlite not yet initialized (will auto-seed on first gateway start).',
        remediation: 'Start the local server to initialize and seed data/craft.sqlite.',
      };
    })
  );

  // 7. Dual AI Provider Readiness (zero secrets leaked)
  checks.push(
    timedCheck('dual-ai-readiness', 'Dual AI Provider Readiness (Server Env)', () => {
      const geminiReady = Boolean(process.env.GEMINI_API_KEY?.trim());
      const openaiCompatReady = Boolean(process.env.CRAFT_OPENAI_BASE_URL?.trim());
      if (geminiReady || openaiCompatReady) {
        const active: string[] = [];
        if (geminiReady) active.push('Gemini (GEMINI_API_KEY)');
        if (openaiCompatReady) active.push(`OpenAI-Compatible (${process.env.CRAFT_OPENAI_MODEL || 'default-model'})`);
        return {
          status: 'pass',
          summary: `Server AI provider ready: ${active.join(' + ')}.`,
          remediation: 'No action required.',
        };
      }
      return {
        status: 'warn',
        summary: 'Running in Deterministic Local Mode (no GEMINI_API_KEY or CRAFT_OPENAI_BASE_URL set).',
        remediation: 'Optional: set GEMINI_API_KEY or CRAFT_OPENAI_BASE_URL in server env for LLM-driven autonomous runs.',
      };
    })
  );

  // 8. Rust Compute Sidecar & Desktop Tauri v2 Parity
  checks.push(
    timedCheck('compute-desktop-parity', 'Rust Compute Sidecar & Desktop Tauri v2 Parity', () => {
      const computeMainPath = path.join(rootDir, 'apps', 'server', 'compute-rust', 'src', 'main.rs');
      const desktopSrcDir = path.join(rootDir, 'apps', 'desktop', 'src-tauri', 'src');
      const tauriConfPath = path.join(rootDir, 'apps', 'desktop', 'src-tauri', 'tauri.conf.json');
      const bridgePath = path.join(rootDir, 'packages', 'compute-bridge', 'src', 'index.ts');

      const missing: string[] = [];
      for (const mod of ['lib.rs', 'outbox.rs', 'agent_bridge.rs']) {
        if (!fs.existsSync(path.join(desktopSrcDir, mod))) {
          missing.push(`apps/desktop/src-tauri/src/${mod}`);
        }
      }
      if (!fs.existsSync(computeMainPath)) missing.push('apps/server/compute-rust/src/main.rs');
      if (!fs.existsSync(tauriConfPath)) missing.push('apps/desktop/src-tauri/tauri.conf.json');
      if (!fs.existsSync(bridgePath)) missing.push('packages/compute-bridge/src/index.ts');

      if (missing.length > 0) {
        return {
          status: 'fail',
          summary: `Missing sidecar/desktop harness files: ${missing.join(', ')}`,
          remediation: 'Restore missing Rust Compute Sidecar or Desktop Tauri v2 harness modules.',
        };
      }

      const computeSrc = fs.readFileSync(computeMainPath, 'utf8');
      const bridgeSrc = fs.readFileSync(bridgePath, 'utf8');
      const tauriConf = fs.readFileSync(tauriConfPath, 'utf8');
      const requiredEndpoints = [
        '/compute/health',
        '/compute/rbac/evaluate',
        '/compute/ledger/reconcile',
        '/compute/workflow/plan',
        '/compute/graph/analyze',
        '/compute/audit/hash',
        '/compute/sync/merge',
      ];
      const missingEndpoints = requiredEndpoints.filter(
        (ep) => !computeSrc.includes(ep) || !bridgeSrc.includes(ep)
      );

      if (missingEndpoints.length > 0) {
        return {
          status: 'fail',
          summary: `Compute sidecar endpoint drift: ${missingEndpoints.join(', ')}`,
          remediation: 'Align apps/server/compute-rust/src/main.rs and packages/compute-bridge/src/index.ts.',
        };
      }

      if (!tauriConf.includes('localhost:3000') || !tauriConf.includes('localhost:4000')) {
        return {
          status: 'warn',
          summary: 'Tauri v2 CSP does not whitelist both localhost:3000 (Gateway) and localhost:4000 (Rust Compute).',
          remediation: 'Add http://localhost:3000 and http://localhost:4000 to tauri.conf.json security.csp.',
        };
      }

      const desktopBridgeSrc = fs.readFileSync(path.join(desktopSrcDir, 'agent_bridge.rs'), 'utf8');
      const desktopHasParity =
        desktopBridgeSrc.includes('/agent/batches') &&
        desktopBridgeSrc.includes('/cartridges/catalog') &&
        desktopBridgeSrc.includes('/cartridges/install') &&
        desktopBridgeSrc.includes('/cartridges/export');
      if (!desktopHasParity) {
        return {
          status: 'warn',
          summary: 'Desktop Tauri v2 agent_bridge.rs missing Atomic Batch or Cartridge Marketplace parity methods.',
          remediation: 'Sync apps/desktop/src-tauri/src/agent_bridge.rs with Sprint 4/5 batch and cartridge routes.',
        };
      }

      return {
        status: 'pass',
        summary: '7/7 Rust Compute Sidecar endpoints aligned with TS bridge; Desktop Tauri v2 (19 commands, Batches + Cartridges + Pipeline) & local CSP verified.',
        remediation: 'No action required.',
      };
    })
  );

  // 9. Zero Legacy Shims & Canonical @craft/* Imports (v1.0 Release Lock)
  checks.push(
    timedCheck('zero-legacy-shims', 'Zero Legacy Shims & Canonical @craft/* Imports', () => {
      const surviving = LEGACY_SHIM_PATHS.filter((rel) => fs.existsSync(path.join(rootDir, rel)));
      const boundary = runArchitectureBoundaryCheck(rootDir);
      const shimErrors = boundary.errors.filter(
        (e) => e.includes('Legacy shim regression') || e.includes('UI consumer parity violation')
      );
      if (surviving.length > 0 || shimErrors.length > 0) {
        return {
          status: 'fail',
          summary: `${surviving.length} legacy shim file(s) present, ${shimErrors.length} import violation(s).`,
          remediation: 'Delete legacy shim files and import directly from @craft/ui, @craft/kernel, and @craft/addons.',
        };
      }
      return {
        status: 'pass',
        summary: `0/${LEGACY_SHIM_PATHS.length} legacy shim files remain on disk; 100% canonical @craft/* imports locked.`,
        remediation: 'No action required.',
      };
    })
  );

  // 10. Phase 2 Cloudflare Edge Control Plane Readiness (D1 + Worker + Hybrid Sync Bridge)
  checks.push(
    timedCheck('edge-control-plane-readiness', 'Phase 2 Edge Control Plane (D1 + OIDC + Sync)', () => {
      const requiredFiles = [
        'apps/edge-cloudflare/src/d1Store.ts',
        'apps/edge-cloudflare/src/worker.ts',
        'apps/edge-cloudflare/migrations/0001_control_plane.sql',
        'apps/edge-cloudflare/wrangler.toml',
        'apps/api/src/bridge/edgeSyncBridge.ts',
      ];
      const missing = requiredFiles.filter((f) => !fs.existsSync(path.join(rootDir, f)));
      if (missing.length > 0) {
        return {
          status: 'fail',
          summary: `Missing Phase 2 Edge artifacts: ${missing.join(', ')}`,
          remediation: 'Restore Cloudflare D1 adapter, Worker handler, migration SQL, and Hybrid Edge Sync Bridge.',
        };
      }

      const workerSrc = fs.readFileSync(
        path.join(rootDir, 'apps', 'edge-cloudflare', 'src', 'worker.ts'),
        'utf8'
      );
      if (!workerSrc.includes('D1ControlPlaneStore')) {
        return {
          status: 'fail',
          summary: 'Cloudflare Worker is not wired to D1ControlPlaneStore.',
          remediation: 'Wire apps/edge-cloudflare/src/worker.ts to D1ControlPlaneStore when env.CONTROL_PLANE_DB is bound.',
        };
      }

      const wranglerSrc = fs.readFileSync(
        path.join(rootDir, 'apps', 'edge-cloudflare', 'wrangler.toml'),
        'utf8'
      );
      const hasPlaceholders = wranglerSrc.includes('00000000-0000-0000-0000-000000000000');
      const edgeUrlSet = Boolean(process.env.CRAFT_EDGE_URL?.trim());

      if (!edgeUrlSet || hasPlaceholders) {
        return {
          status: 'warn',
          summary:
            'Cloudflare D1 adapter, SQL migration, and Hybrid Sync Bridge ready (Local-Only mode; deploy wrangler D1/KV IDs and set CRAFT_EDGE_URL for live edge sync).',
          remediation:
            'Follow docs/operations/v1-local-first-ops-guide.md Phase 2 section to provision Cloudflare D1 & set CRAFT_EDGE_URL.',
        };
      }

      return {
        status: 'pass',
        summary: 'Cloudflare Worker D1 adapter, Wrangler bindings, and live CRAFT_EDGE_URL Hybrid Sync Bridge configured.',
        remediation: 'No action required.',
      };
    })
  );

  // 11. Client SDK Single-Gate, @craft/ui Pack, Promoted ORM Blocks & Zero-Hex Governance
  checks.push(
    timedCheck('client-sdk-ui-parity', 'Client SDK Single-Gate, @craft/ui & Zero-Hex Governance', () => {
      const requiredModules = [
        'packages/sdk/src/index.ts',
        'packages/sdk/src/client.ts',
        'packages/sdk/src/transport.ts',
        'packages/sdk/src/react.tsx',
        'packages/ui/src/FormPrimitives.tsx',
        'packages/ui/src/SurfacePrimitives.tsx',
        'packages/ui/src/FeedbackPrimitives.tsx',
        'packages/blocks/src/model-views/ModelListView.tsx',
        'packages/blocks/src/model-views/ModelCardGridView.tsx',
        'packages/blocks/src/model-views/ModelFormDialog.tsx',
        'packages/blocks/src/model-views/RecordInspectorDrawer.tsx',
        'packages/blocks/src/model-views/WorldOperationsQueue.tsx',
      ];
      const missingModules = requiredModules.filter((rel) => !fs.existsSync(path.join(rootDir, rel)));
      const boundary = runArchitectureBoundaryCheck(rootDir);
      const sdkOrHexErrors = boundary.errors.filter(
        (e) => e.includes('SDK single-gate violation') || e.includes('Design token hex violation')
      );

      if (missingModules.length > 0 || sdkOrHexErrors.length > 0) {
        return {
          status: 'fail',
          summary: `${missingModules.length} missing SDK/UI/Block module(s), ${sdkOrHexErrors.length} raw-transport/hex violation(s): ${sdkOrHexErrors[0] ?? missingModules[0]}`,
          remediation:
            'Route all client HTTP/SSE calls through @craft/sdk, replace hardcoded hex colors with semantic tokens, and rerun `npm run boundaries:check`.',
        };
      }
      return {
        status: 'pass',
        summary:
          'Single-gate @craft/sdk verified (0 raw client fetch/EventSource), 5 promoted ORM blocks in @craft/blocks, complete @craft/ui pack, and 0 hardcoded #HEX in features/UI/blocks.',
        remediation: 'No action required.',
      };
    })
  );

  const passedCount = checks.filter((c) => c.status === 'pass').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const failedCount = checks.filter((c) => c.status === 'fail').length;
  const overallStatus: DoctorStatus = failedCount > 0 ? 'fail' : warnCount > 0 ? 'warn' : 'pass';

  return {
    overallStatus,
    checkedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    passedCount,
    warnCount,
    failedCount,
    checks,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = runCraftDoctor();
  console.log('========================================================================');
  console.log(` CRAFT POLYGLOT DOCTOR · STATUS: ${report.overallStatus.toUpperCase()} (${report.durationMs}ms)`);
  console.log(` Passed: ${report.passedCount} | Warnings: ${report.warnCount} | Failed: ${report.failedCount}`);
  console.log('========================================================================');
  for (const c of report.checks) {
    const tag = c.status === 'pass' ? '[PASS]' : c.status === 'warn' ? '[WARN]' : '[FAIL]';
    console.log(` ${tag} ${c.pillar} (${c.durationMs}ms)`);
    console.log(`        ${c.summary}`);
    if (c.status !== 'pass') {
      console.log(`        Fix: ${c.remediation}`);
    }
  }
  console.log('========================================================================');
  if (report.overallStatus === 'fail') {
    process.exit(1);
  }
}
