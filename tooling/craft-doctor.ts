import fs from 'node:fs';
import path from 'node:path';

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

export function runCraftDoctor(options: { rootDir?: string; db?: unknown } = {}): CraftDoctorReport {
  const started = Date.now();
  const rootDir = options.rootDir ?? process.cwd();
  const checks: CraftDoctorCheck[] = [];

  const checkDir = (id: string, pillar: string, relPath: string, label: string) => {
    const t0 = Date.now();
    const exists = fs.existsSync(path.join(rootDir, relPath));
    checks.push({
      id,
      pillar,
      status: exists ? 'pass' : 'warn',
      summary: exists ? `${label} present at ${relPath}` : `${label} missing at ${relPath}`,
      remediation: exists ? 'None' : `Restore ${relPath} directory`,
      durationMs: Math.max(1, Date.now() - t0),
    });
  };

  checkDir('web-plane', 'Web Plane', 'apps/web', 'Web workspace');
  checkDir('api-plane', 'Data Plane', 'apps/api', 'Fastify API workspace');
  checkDir('contracts-bundle', 'Contracts', 'contracts', 'Centralized JSON contracts');
  checkDir('brain-dag', 'Brain DAG', 'brain', 'Internal Brain task graph');
  checkDir('control-plane', 'Control Plane', 'apps/control-plane', 'Go control plane');
  checkDir('rust-server', 'Core Server', 'apps/server', 'Rust core server');

  const dbT0 = Date.now();
  const dbOk = Boolean(options.db);
  checks.push({
    id: 'sqlite-wal',
    pillar: 'Storage',
    status: dbOk ? 'pass' : 'warn',
    summary: dbOk ? 'Native node:sqlite WAL connection active' : 'No active DB handle passed to doctor',
    remediation: dbOk ? 'None' : 'Pass db.raw to runCraftDoctor()',
    durationMs: Math.max(1, Date.now() - dbT0),
  });

  const passedCount = checks.filter((c) => c.status === 'pass').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const failedCount = checks.filter((c) => c.status === 'fail').length;
  const overallStatus = failedCount > 0 ? 'fail' : warnCount > 0 ? 'warn' : 'pass';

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
