import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WEB_FEATURES = path.join(ROOT, 'apps', 'web', 'src', 'features');

/**
 * Every file of the features is read.
 */
function featureFiles(): Array<{ path: string; source: string }> {
  const files: Array<{ path: string; source: string }> = [];
  const walk = (dir: string): void => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.tsx?$/.test(entry.name)) {
        files.push({ path: path.relative(ROOT, full), source: fs.readFileSync(full, 'utf8') });
      }
    }
  };
  walk(WEB_FEATURES);
  return files;
}

/**
 * The address of a download is given back after the download has begun.
 *
 * It was given back at once — and a browser that is given the address
 * back before the download has begun cancels it. So the file that was
 * exported was never written.
 */
test('The address of a download is given back after the download has begun', () => {
  const offenders: string[] = [];

  for (const file of featureFiles()) {
    const lines = file.source.split('\n');
    for (const [index, line] of lines.entries()) {
      if (!/URL\.revokeObjectURL\(/.test(line)) continue;

      // The address is given back at once when the download was started
      // a few lines above it.
      const before = lines.slice(Math.max(0, index - 12), index).join('\n');
      if (/\.click\(\);/.test(before) && !/setTimeout/.test(line)) {
        offenders.push(`${file.path}:${index + 1} — ${line.trim()}`);
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `the address of a download is given back after it has begun: ${offenders.join(' | ')}`
  );
});
