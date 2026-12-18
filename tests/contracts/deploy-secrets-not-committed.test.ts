import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GITIGNORE = path.join(ROOT, '.gitignore');
const DEPLOY_SCRIPT = path.join(ROOT, 'scripts', 'deploy-public.sh');

/**
 * The secrets of a deployment are never in the history of the workspace.
 *
 * The secrets are given to the containers in the environment — so they
 * are visible in `docker inspect`. That is the accepted trade-off of
 * this design: the containers need them, and there is no other way to
 * give a secret to a container that is started with `docker compose up`.
 *
 * What is **not** accepted is that the file which holds them is
 * committed. A file of the secrets in the history is a file of the
 * secrets in every clone of the workspace, and in the mirror of it, and
 * in the archive of every fork — and the history cannot be cleaned
 * without rewriting it.
 *
 * So the file of the secrets is:
 *
 *   - written with mode `600`, so it is not readable by everybody on
 *     the machine
 *   - ignored by git, so it is not committed by accident
 *   - checked by this gate, so a commit that slips through is reported
 */

/**
 * The files of the secrets are not tracked by git.
 *
 * The gate asks git itself — not the `.gitignore` — because the
 * `.gitignore` is a wish, and the index is the truth. A file that is
 * already tracked stays tracked, whatever the `.gitignore` says.
 */
test('The file of the secrets is not tracked by git', () => {
  const tracked = execFileSync('git', ['ls-files', '--', 'deploy/.env.public', 'deploy/.env'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  assert.deepEqual(
    tracked,
    [],
    `the file of the secrets is in the history of the workspace — it has to be taken out of it: ${tracked.join(', ')}`
  );
});

/**
 * The file of the secrets is ignored.
 *
 * The rule is in the `.gitignore` — so a file that is written on a
 * machine is not committed by a `git add .` that somebody did without
 * thinking about it.
 */
test('The file of the secrets is ignored by git', () => {
  const ignore = fs.readFileSync(GITIGNORE, 'utf8');

  for (const file of ['deploy/.env.public', 'deploy/.env']) {
    assert.ok(
      ignore.includes(file),
      `${file} is ignored — the secrets of a deployment are never in the history of the workspace`
    );
  }
});

/**
 * The example of the file of the secrets is kept.
 *
 * The file of the example names the secrets that have to be set — and
 * it holds placeholders, not secrets. So it is tracked — because a
 * deployment that does not know which secrets it needs is a deployment
 * that starts with an empty secret.
 */
test('The example of the file of the secrets is kept', () => {
  const example = path.join(ROOT, 'deploy', '.env.public.example');
  assert.ok(fs.existsSync(example), 'the example of the file of the secrets is there');

  const tracked = execFileSync('git', ['ls-files', '--', 'deploy/.env.public.example'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim();

  assert.equal(
    tracked,
    'deploy/.env.public.example',
    'the example of the file of the secrets is in the history — it holds placeholders, not secrets'
  );
});

/**
 * The file of the secrets is written so that only its owner can read it.
 *
 * The secrets are in the file — so a file that everybody can read is a
 * file that every account of the machine can read. The mode `600` is
 * what holds it.
 */
test('The script writes the file of the secrets with mode 600', () => {
  const script = fs.readFileSync(DEPLOY_SCRIPT, 'utf8');

  assert.match(
    script,
    /chmod\s+600\s+"\$ENV_FILE"/,
    'the file of the secrets is written with mode 600 — only its owner can read it'
  );
});

/**
 * The file of the secrets is written before it is filled.
 *
 * The file is written with the secrets in it — so between the moment
 * it is created and the moment its mode is set, it is readable by
 * everybody. So the mode is set while the file is empty, and the
 * secrets are written into a file that is already closed.
 */
test('The file of the secrets is closed before the secrets are written into it', () => {
  const script = fs.readFileSync(DEPLOY_SCRIPT, 'utf8');

  const writtenAt = script.indexOf('cat > "$ENV_FILE"');
  const closedAt = script.indexOf('chmod 600 "$ENV_FILE"');

  assert.ok(writtenAt > 0, 'the script writes the file of the secrets');
  assert.ok(closedAt > 0, 'the script closes the file of the secrets');

  assert.ok(
    closedAt < writtenAt,
    'the file of the secrets is closed before the secrets are written into it — so it is never readable by everybody, even for a moment'
  );
});

/**
 * The secrets of a deployment are not in the history of the workspace.
 *
 * The scan of the history is the last line — because the rules of the
 * `.gitignore` and the index of git are about the file of the secrets,
 * and this is about a secret that was typed into a file that was
 * committed by mistake.
 */
test('No secret of a deployment is in the history of the workspace', () => {
  const history = execFileSync(
    'git',
    ['log', '--all', '--pretty=format:%H', '--', 'deploy/.env.public', 'deploy/.env'],
    { cwd: ROOT, encoding: 'utf8' }
  ).trim();

  assert.equal(
    history,
    '',
    'no commit of the workspace has ever held the file of the secrets — the history cannot be cleaned without rewriting it'
  );
});
