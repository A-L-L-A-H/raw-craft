import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The Rust of the workspace is formatted the way the formatter has it.
 *
 * The gate of the formatting is only in the pipeline — so a change that
 * was not formatted passed the whole suite and stopped the pipeline
 * afterwards. The suite is where a change is proved, so the formatting
 * is checked there too.
 */
test('The Rust of the workspace is formatted the way the formatter has it', { timeout: 180_000 }, () => {
  const probe = spawnSync('cargo', ['--version'], { encoding: 'utf8' });
  if (probe.status !== 0) {
    assert.ok(true, 'the toolchain of Rust is not in this job — the pipeline checks it');
    return;
  }

  const check = spawnSync('cargo', ['fmt', '--all', '--', '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 150_000,
  });

  assert.equal(
    check.status,
    0,
    `the Rust of the workspace is formatted: ${(check.stdout ?? '').slice(0, 1200)}${(check.stderr ?? '').slice(0, 600)}`
  );
});
