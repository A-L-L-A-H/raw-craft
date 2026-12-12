import fs from 'node:fs';
import path from 'node:path';

export interface BoundaryCheckResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export function runArchitectureBoundaryCheck(rootDir = process.cwd()): BoundaryCheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Zero root src/ directory
  if (fs.existsSync(path.join(rootDir, 'src'))) {
    errors.push('Root /src directory must not exist; all code must live under /apps, /services, or /packages.');
  }

  // 2. Verify /apps vs /services separation
  const appsDir = path.join(rootDir, 'apps');
  const servicesDir = path.join(rootDir, 'services');
  if (!fs.existsSync(appsDir)) {
    errors.push('Missing /apps root directory.');
  }
  if (!fs.existsSync(servicesDir)) {
    errors.push('Missing /services root directory.');
  }

  // 3. Verify packages use language prefixes (ts-*, rs-*, go-*)
  const packagesDir = path.join(rootDir, 'packages');
  if (fs.existsSync(packagesDir)) {
    const pkgEntries = fs.readdirSync(packagesDir, { withFileTypes: true });
    for (const entry of pkgEntries) {
      if (!entry.isDirectory()) continue;
      const name = entry.name;
      if (
        !name.startsWith('ts-') &&
        !name.startsWith('rs-') &&
        !name.startsWith('go-') &&
        !['contracts', 'kernel', 'addons', 'ui', 'sfx', 'theme', 'sdk', 'blocks', 'sync-client', 'compute-bridge', 'brain-engine'].includes(name)
      ) {
        warnings.push(`Package directory "packages/${name}" lacks standard language prefix (ts-*, rs-*, go-*).`);
      }
    }
  }

  // 4. Verify zero raw standalone #HEX color literals in packages/ts-ui/src/ (ignoring var(--craft-*, #HEX) fallbacks)
  const uiSrcDir = path.join(packagesDir, 'ts-ui', 'src');
  if (fs.existsSync(uiSrcDir)) {
    const files = fs.readdirSync(uiSrcDir);
    for (const file of files) {
      if (!file.endsWith('.tsx') && !file.endsWith('.ts')) continue;
      const content = fs.readFileSync(path.join(uiSrcDir, file), 'utf8');
      // Strip var(..., #HEX) or css color strings before checking
      const sanitized = content.replace(/var\([^)]+\)/g, '');
      const hexMatches = sanitized.match(/#[0-9a-fA-F]{3,8}/g);
      if (hexMatches && hexMatches.length > 0) {
        errors.push(`Found standalone #HEX color literals in packages/ts-ui/src/${file}: ${hexMatches.join(', ')}. Use CSS custom properties var(--craft-*).`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rootDir = process.cwd();
  const res = runArchitectureBoundaryCheck(rootDir);
  if (!res.ok) {
    console.error('[boundaries:check] Architecture boundary violations found:');
    for (const err of res.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  } else {
    console.log('[boundaries:check] Architecture boundary check passed successfully!');
    for (const w of res.warnings) {
      console.warn(`  [warn] ${w}`);
    }
  }
}
