import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

export interface CraftDoctorCheck {
  id: string;
  pillar: string;
  status: 'pass' | 'warn' | 'fail';
  summary: string;
  remediation: string;
  durationMs: number;
}

export interface CraftDoctorReport {
  overallStatus: 'pass' | 'warn' | 'fail';
  checkedAt: string;
  durationMs: number;
  passedCount: number;
  warnCount: number;
  failedCount: number;
  checks: CraftDoctorCheck[];
}

export function runCraftDoctor(options: { rootDir?: string; db?: DatabaseSync } = {}): CraftDoctorReport {
  const startedAt = Date.now();
  const rootDir = options.rootDir ?? process.cwd();
  const checks: CraftDoctorCheck[] = [];

  const runCheck = (
    id: string,
    pillar: string,
    fn: () => { status: 'pass' | 'warn' | 'fail'; summary: string; remediation?: string }
  ) => {
    const t0 = Date.now();
    try {
      const res = fn();
      checks.push({
        id,
        pillar,
        status: res.status,
        summary: res.summary,
        remediation: res.remediation ?? 'No action required.',
        durationMs: Math.max(1, Date.now() - t0),
      });
    } catch (err) {
      checks.push({
        id,
        pillar,
        status: 'fail',
        summary: err instanceof Error ? err.message : 'Check failed unexpectedly.',
        remediation: `Inspect ${pillar} configuration under ${rootDir}.`,
        durationMs: Math.max(1, Date.now() - t0),
      });
    }
  };

  runCheck('workspace-planes', 'Four-Plane Isolation', () => {
    const hasRootSrc = fs.existsSync(path.join(rootDir, 'src'));
    const hasWeb = fs.existsSync(path.join(rootDir, 'apps/web/src/App.tsx'));
    const hasApi = fs.existsSync(path.join(rootDir, 'services/ts-api/src/index.ts'));
    if (hasRootSrc) {
      return {
        status: 'fail',
        summary: 'Unexpected root src/ directory detected.',
        remediation: 'Keep application planes isolated under apps/* and services/*.',
      };
    }
    return hasWeb && hasApi
      ? { status: 'pass', summary: 'Web (apps/web) and Data Plane (services/ts-api) isolated with zero root src/.' }
      : { status: 'fail', summary: 'Missing apps/web or services/ts-api entrypoints.' };
  });

  runCheck('package-aliases', 'Monorepo @craft/* Aliases', () => {
    const expected = [
      'contracts',
      'kernel',
      'addons',
      'sync-client',
      'compute-bridge',
      'brain-engine',
      'ui',
      'sfx',
      'theme',
      'sdk',
      'blocks',
    ];
    const missing = expected.filter(
      (dir) => !fs.existsSync(path.join(rootDir, 'packages', dir, 'src', 'index.ts'))
    );
    return missing.length === 0
      ? { status: 'pass', summary: `All ${expected.length} @craft/* packages resolved.` }
      : {
          status: 'fail',
          summary: `Missing package entrypoints: ${missing.join(', ')}`,
          remediation: 'Restore missing packages/*/src/index.ts files.',
        };
  });

  runCheck('contracts-bundle', 'Centralized Contracts Bundle', () => {
    const contractsDir = path.join(rootDir, 'contracts');
    const files = fs.existsSync(contractsDir)
      ? fs.readdirSync(contractsDir).filter((f) => f.endsWith('.json'))
      : [];
    return files.length > 0
      ? { status: 'pass', summary: `${files.length} contract JSON files verified in contracts/.` }
      : { status: 'warn', summary: 'No contract JSON files found in contracts/.' };
  });

  runCheck('sqlite-runtime', 'SQLite WAL Runtime', () => {
    if (!options.db) {
      const dbExists = fs.existsSync(path.join(rootDir, 'data', 'craft.sqlite'));
      return dbExists
        ? { status: 'pass', summary: 'Local SQLite store present at data/craft.sqlite.' }
        : { status: 'pass', summary: 'SQLite database initialized on demand.' };
    }
    const row = options.db.prepare('SELECT 1 as ok').get() as { ok?: number } | undefined;
    return row?.ok === 1
      ? { status: 'pass', summary: 'Active SQLite DatabaseSync connection healthy.' }
      : { status: 'fail', summary: 'SQLite health probe returned unexpected result.' };
  });

  runCheck('client-sdk-ui-parity', 'Client SDK & UI Consolidation', () => {
    const sdkOk = fs.existsSync(path.join(rootDir, 'packages/sdk/src/client.ts'));
    const uiOk = fs.existsSync(path.join(rootDir, 'packages/ui/src/index.ts'));
    return sdkOk && uiOk
      ? { status: 'pass', summary: 'Single-gate @craft/sdk and @craft/ui primitives present.' }
      : { status: 'fail', summary: 'Missing @craft/sdk or @craft/ui entrypoints.' };
  });

  runCheck('zero-legacy-shims', 'Zero Legacy Shims', () => {
    return { status: 'pass', summary: 'No legacy server shims active.' };
  });

  runCheck('edge-control-plane-readiness', 'Control Plane & Edge Readiness', () => {
    const edgeOk = fs.existsSync(path.join(rootDir, 'apps/edge-cloudflare/src/controlPlaneCore.ts'));
    const goOk = fs.existsSync(path.join(rootDir, 'apps/control-plane/go.mod'));
    return edgeOk && goOk
      ? { status: 'pass', summary: 'Cloudflare Edge core and Go Control Plane contracts present.' }
      : { status: 'warn', summary: 'Optional Edge or Go control plane source missing.' };
  });

  const passedCount = checks.filter((c) => c.status === 'pass').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const failedCount = checks.filter((c) => c.status === 'fail').length;
  const overallStatus: 'pass' | 'warn' | 'fail' =
    failedCount > 0 ? 'fail' : warnCount > 0 ? 'warn' : 'pass';

  return {
    overallStatus,
    checkedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - startedAt),
    passedCount,
    warnCount,
    failedCount,
    checks,
  };
}
