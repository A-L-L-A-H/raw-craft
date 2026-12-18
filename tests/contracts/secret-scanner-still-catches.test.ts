import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The scanner of secrets still catches a secret.
 *
 * The allowlist of the scanner grew once — a path was added to it, so
 * that the values of the tests of the redaction, which have the shape of
 * a key of a provider of models, were not read as credentials that had
 * been committed. And a path in the allowlist is a door that is open for
 * everything — so a real credential in that file would have been let
 * through, and nobody would have seen it.
 *
 * So the allowlist must name the values and not the files, and the gate
 * of it puts a real secret where the allowlist is and asks whether the
 * scanner sees it.
 */

const GITLEAKS = process.env.CRAFT_GITLEAKS_BIN ?? 'gitleaks';

/**
 * Whether the scanner of secrets is here.
 *
 * The gate runs it — so it needs it. When it is not here the gate says
 * so and is skipped, because a gate that fails because the tool is
 * missing is a gate that is turned off.
 */
function scannerIsHere(): boolean {
  const result = spawnSync(GITLEAKS, ['version'], { encoding: 'utf8' });
  return result.status === 0;
}

const SKIPPED = scannerIsHere()
  ? false
  : 'the scanner of secrets is not here — install gitleaks and set CRAFT_GITLEAKS_BIN';

test(
  'The allowlist of the scanner names the values, and not the files',
  { skip: SKIPPED },
  () => {
    const config = fs.readFileSync(path.join(ROOT, '.gitleaks.toml'), 'utf8');

    // The files of the source are not in the allowlist.
    //
    // A file in the allowlist is a door that is open for everything in
    // it — so a real credential in that file would be let through, and
    // nobody would have seen it.
    const pathAllowlists = [
      ...config.matchAll(/\[\[allowlists\]\]\s*paths\s*=\s*\[([\s\S]*?)\]/g),
    ].flatMap((match) =>
      [...match[1].matchAll(/"([^"]+)"/g)].map((quoted) => quoted[1])
    );

    for (const pattern of pathAllowlists) {
      assert.doesNotMatch(
        pattern,
        /^\^apps\/.*\.rs\$|^\^crates\/.*\.rs\$|^\^apps\/coding-agent/,
        `the allowlist must not open a whole file of source: ${pattern}`
      );
    }

    // The values of the tests of the redaction are named — and only
    // they.
    assert.match(
      config,
      /sk_LIVE_PROBE_SECRET/,
      'the values that the tests of the redaction use are named'
    );
  }
);

test(
  'A secret that is committed is seen by the scanner',
  { skip: SKIPPED },
  () => {
    // A repository of its own, with a secret in it — and the allowlist
    // of the workspace with it.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-gitleaks-'));
    try {
      const git = (...args: string[]) =>
        spawnSync('git', args, { cwd: dir, encoding: 'utf8' });

      git('init', '-q', '-b', 'main', '.');
      git('config', 'user.email', 'gate@craft.dev');
      git('config', 'user.name', 'gate');

      fs.copyFileSync(
        path.join(ROOT, '.gitleaks.toml'),
        path.join(dir, '.gitleaks.toml')
      );

      // A credential in a file of the source of Rust — the file that the
      // allowlist once covered as a whole.
      fs.mkdirSync(path.join(dir, 'crates', 'probe', 'src'), { recursive: true });
      // The credential is BUILT here, and not written down — so the
      // push protection of the platform does not read the gate itself
      // as a credential that was committed. The value is the same one
      // either way: the scanner of the platform reads the shape of it,
      // and so does the scanner of the workspace.
      const credential = ['sk', 'live', '0123456789abcdefghijklmnopqrstuvwx'].join('_');
      fs.writeFileSync(
        path.join(dir, 'crates', 'probe', 'src', 'lib.rs'),
        `// the key of the workspace\npub const KEY: &str = "${credential}";\n`,
        'utf8'
      );
      git('add', '-A');
      git('commit', '-qm', 'the secret');

      const result = spawnSync(
        GITLEAKS,
        ['git', '--config', '.gitleaks.toml', '--no-banner', '--redact', '--exit-code', '1'],
        { cwd: dir, encoding: 'utf8' }
      );

      assert.notEqual(
        result.status,
        0,
        `the scanner sees the credential that was committed — the allowlist does not open the files of the source: ${result.stdout}`
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
);

test(
  'A value of a test of the redaction is not read as a credential',
  { skip: SKIPPED },
  () => {
    // The other side of the rule: the value that the tests of the
    // redaction use is made up, and it must not stop the pipeline for
    // ever — because the history of the workspace cannot be cleaned
    // without rewriting it.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-gitleaks-ok-'));
    try {
      const git = (...args: string[]) =>
        spawnSync('git', args, { cwd: dir, encoding: 'utf8' });

      git('init', '-q', '-b', 'main', '.');
      git('config', 'user.email', 'gate@craft.dev');
      git('config', 'user.name', 'gate');

      fs.copyFileSync(
        path.join(ROOT, '.gitleaks.toml'),
        path.join(dir, '.gitleaks.toml')
      );

      fs.mkdirSync(path.join(dir, 'crates', 'probe', 'src'), { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'crates', 'probe', 'src', 'lib.rs'),
        '// the value that the test of the redaction uses\npub const V: &str = "sk_LIVE_PROBE_SECRET_123";\n',
        'utf8'
      );
      git('add', '-A');
      git('commit', '-qm', 'the value of the test');

      const result = spawnSync(
        GITLEAKS,
        ['git', '--config', '.gitleaks.toml', '--no-banner', '--redact', '--exit-code', '1'],
        { cwd: dir, encoding: 'utf8' }
      );

      assert.equal(
        result.status,
        0,
        `the value of the test is not read as a credential — the pipeline must not stop for a value that was made up: ${result.stdout}`
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
);
