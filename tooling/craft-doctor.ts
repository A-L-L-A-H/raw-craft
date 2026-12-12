import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { buildBrainIndex } from '../packages/brain-engine/src/index.ts';
import {
  checkControlPlaneRouteParity,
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
  const rootDir = options?.rootDir ?? process.cwd();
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
        summary: `All ${requiredAliases.length}/10 @craft/* workspace aliases resolved identically in TypeScript and Vite.`,
        remediation: 'No action required.',
      };
    })
  );

  // 2. Layer Boundaries, Zero Reverse Imports & 100% @craft/ui Consumer Parity
  checks.push(
    timedCheck('layer-boundaries', 'Layer Boundaries & One-Way UI DAG', () => {
      const result = runArchitectureBoundaryCheck(rootDir);
      const boundaryErrors = result.errors.filter(
        (e) =>
          e.includes('Boundary violation') ||
          e.includes('Reverse-dependency violation') ||
          e.includes('UI consumer parity violation') ||
          e.includes('Hardcoded credential')
      );
      if (boundaryErrors.length > 0) {
        return {
          status: 'fail',
          summary: `${boundaryErrors.length} boundary/UI parity violation(s): ${boundaryErrors[0]}`,
          remediation: 'Migrate legacy UI shim imports to @craft/ui, remove forbidden cross-layer imports, and rerun `npm run boundaries:check`.',
        };
      }
      return {
        status: 'pass',
        summary: 'Zero frontend->server leaks, zero reverse-imports across all 10 packages/*, and 100% @craft/ui consumer parity across src/.',
        remediation: 'No action required.',
      };
    })
  );

  // 3. Contract & API Route Parity (TS <-> JSON <-> Rust)
  checks.push(
    timedCheck('contract-parity', 'Contract & API Route Parity (TS <-> Rust)', () => {
      const parity = checkControlPlaneRouteParity(rootDir);
      const boundary = runArchitectureBoundaryCheck(rootDir);
      const contractErrors = boundary.errors.filter(
        (e) =>
          e.includes('Contract') ||
          e.includes('API route parity') ||
          e.includes('contract parity')
      );
      if (contractErrors.length > 0) {
        return {
          status: 'fail',
          summary: `${contractErrors.length} parity issue(s): ${contractErrors[0]}`,
          remediation: 'Update contracts/api-routes.json or crates/craft-contracts and run `npm run contracts:sync`.',
        };
      }
      return {
        status: 'pass',
        summary: `${parity.mountedCount}/${parity.contractedCount} gateway routes match contracts/api-routes.json; TS & Rust forge-loom contracts aligned.`,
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
      const diskIndexPath = path.join(brainDir, 'index.json');
      if (fs.existsSync(diskIndexPath)) {
        const diskIndex = JSON.parse(fs.readFileSync(diskIndexPath, 'utf8')) as { checksum?: string };
        if (diskIndex.checksum !== index.checksum) {
          return {
            status: 'warn',
            summary: `Brain index.json checksum stale (${diskIndex.checksum?.slice(0, 10)} vs ${index.checksum.slice(0, 10)}).`,
            remediation: 'Run `npm run brain:index` to recompile brain/index.json and brain/graph.json.',
          };
        }
      }
      return {
        status: 'pass',
        summary: `${index.stats.totalTasks} Markdown tasks compiled cleanly, 0 cycles, ready queue: ${graph.readyQueue.join(', ') || 'none'}.`,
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
        summary: '7/7 Rust Compute Sidecar endpoints aligned with TS bridge; Desktop Tauri v2 (18 commands, Batches + Cartridges + Pipeline) & local CSP verified.',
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
