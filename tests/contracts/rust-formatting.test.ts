import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The Rust of the workspace passes the lint.
 *
 * The lint was only run in the pipeline — so a change that broke it
 * passed the whole suite and stopped the pipeline afterwards. The suite is
 * where a change is proved, so the lint is checked there too.
 */
test('The Rust of the workspace passes the lint', { timeout: 600_000 }, () => {
  const probe = spawnSync('cargo', ['--version'], { encoding: 'utf8' });
  if (probe.status !== 0) {
    assert.ok(true, 'the toolchain of Rust is not in this job — the pipeline checks it');
    return;
  }

  // The lint covers the core server and the crates it is made of.
  //
  // The desktop and the mobile surfaces are Tauri applications, and they
  // need the libraries of the graphical layer — which are not in every
  // job. The job of the Rust workspace installs them and lints the whole
  // workspace, so nothing is left unchecked there; this gate is about
  // the change at hand, and it must be quick enough to run on every
  // change.
  const lint = spawnSync(
    'cargo',
    [
      'clippy',
      '-p',
      'craft-server',
      '-p',
      'craft-contracts',
      '-p',
      'craft-rbac',
      '-p',
      'craft-sync-core',
      '-p',
      'craft-ledger',
      '-p',
      'craft-workflow',
      '-p',
      'craft-graph',
      '-p',
      'craft-audit',
      '-p',
      'craft-brain-core',
      '--all-targets',
      '--',
      '-D',
      'warnings',
    ],
    {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 560_000,
    }
  );

  assert.equal(
    lint.status,
    0,
    `the Rust of the workspace passes the lint: ${(lint.stdout ?? '').slice(-2000)}${(lint.stderr ?? '').slice(-2000)}`
  );
});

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
