import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildCanonicalTree,
  checkContractDrift,
  writeCanonicalTree,
} from '../../tooling/sync-contracts.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PACKAGE = path.join(ROOT, 'package.json');

/**
 * The release gate has to SEE a drift, not repair it.
 *
 * The release verification started with a sync of the contracts — and the
 * sync overwrites the contract files. So the first step of the gate
 * repaired any drift in the committed contracts: a contract that was
 * changed by hand, or a merge that dropped a change, was put back to its
 * canonical form before anything looked at it. The gate advertised as
 * verifying contract drift never detected contract drift.
 *
 * The check never writes, and the release runs it FIRST — so a drift stops
 * the release and names the file that drifted.
 */

/**
 * The parts of the workspace the check reads that are NOT the contracts.
 *
 * The contracts themselves are built by the tool, so the copy of the
 * workspace holds the canonical ones — the copy is a workspace that is
 * whole to begin with, and the gate tampers with it.
 */
const COPIED_SOURCES = [
  'packages/contracts/src',
  'crates/craft-contracts/src',
] as const;

/**
 * A copy of the workspace the check can run against.
 *
 * The real contracts are never touched — the copy is what is tampered
 * with — so the gate cannot leave the repository dirty.
 *
 * The copy is built by the SAME code the release uses, so it holds the
 * canonical contracts: the gate then tampers with a known-good workspace
 * and asks whether the check sees it. The gate does not depend on the
 * state of the committed contracts, which may be the work of somebody
 * else while it runs.
 */
function copyCanonicalWorkspace(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-contract-drift-'));

  for (const relative of COPIED_SOURCES) {
    const from = path.join(ROOT, relative);
    const to = path.join(dir, relative);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.cpSync(from, to, { recursive: true });
  }

  // The modules of the workspace, so the binding of the routes can be
  // read from the copy exactly as it is read from the workspace.
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'dir');

  // The canonical contracts and the bundles that embed them.
  writeCanonicalTree(buildCanonicalTree(ROOT), dir);

  return dir;
}

/**
 * The digest of a file.
 */
function digestOf(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/**
 * The state of a file, as the gate looks at it.
 */
function stateOf(file: string): { exists: boolean; digest: string | null } {
  if (!fs.existsSync(file)) return { exists: false, digest: null };
  return { exists: true, digest: digestOf(file) };
}

/**
 * The check the release gate runs, as a process.
 *
 * The check is run as a process and not as a function, so the exit code
 * of the tool is part of what the gate looks at — a release gate reads
 * the exit code of the step, not the return value of a function.
 */
function runCheck(root: string): { status: number; stdout: string; stderr: string } {
  const result = spawnSync(
    process.execPath,
    [
      path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
      path.join(ROOT, 'tooling', 'sync-contracts.ts'),
      '--check',
      '--root',
      root,
    ],
    {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 240_000,
    }
  );

  return {
    status: result.status ?? -1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

/**
 * The copy of the workspace is whole to begin with.
 *
 * The gate is only worth anything if the workspace it starts from is one
 * the check accepts — so the gate says so before it tampers with
 * anything.
 */
test('The copy of the workspace the gate uses is whole', async () => {
  const workspace = copyCanonicalWorkspace();

  try {
    const result = await checkContractDrift(workspace);
    assert.equal(
      result.ok,
      true,
      `the copy of the workspace holds the canonical contracts: ${result.drifts
        .map((drift) => `${drift.file}: ${drift.reason}`)
        .join(' | ')}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The check of the contracts reports a drift and names the file.
 */
test('The check of the contracts reports a drift and names the file', async () => {
  const workspace = copyCanonicalWorkspace();
  const models = path.join(workspace, 'contracts', 'models.json');

  try {
    // A contract that was changed by hand.
    const document = JSON.parse(fs.readFileSync(models, 'utf8')) as Record<string, unknown>;
    document.version = '4.2.0-TAMPERED';
    fs.writeFileSync(models, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

    const result = await checkContractDrift(workspace);
    assert.equal(result.ok, false, 'the drift is seen');

    const named = result.drifts.filter((drift) => drift.file === 'contracts/models.json');
    assert.ok(
      named.length > 0,
      `the drift names the file that drifted: ${result.drifts
        .map((drift) => drift.file)
        .join(', ')}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The check does not repair the drift it finds.
 *
 * The sync overwrites the contract files — so a check that called it
 * would put the contract back and report nothing. The check never writes,
 * so the tampered contract is still tampered after the check has run.
 */
test('The check does not repair the drift it finds', async () => {
  const workspace = copyCanonicalWorkspace();
  const models = path.join(workspace, 'contracts', 'models.json');

  try {
    const document = JSON.parse(fs.readFileSync(models, 'utf8')) as Record<string, unknown>;
    document.version = '4.2.0-TAMPERED';
    fs.writeFileSync(models, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

    const before = stateOf(models);

    const result = await checkContractDrift(workspace);
    assert.equal(result.ok, false, 'the drift is seen');

    const after = stateOf(models);
    assert.deepEqual(after, before, 'the tampered contract was NOT silently rewritten');
    assert.equal(
      (JSON.parse(fs.readFileSync(models, 'utf8')) as Record<string, unknown>).version,
      '4.2.0-TAMPERED',
      'and the tamper is still there'
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The tool exits with a failure when there is a drift.
 *
 * The release gate reads the exit code of its step, so a tool that
 * reported a drift and exited with zero would let the release go on.
 */
test('The tool exits with a failure when there is a drift', () => {
  const workspace = copyCanonicalWorkspace();
  const models = path.join(workspace, 'contracts', 'models.json');

  try {
    const document = JSON.parse(fs.readFileSync(models, 'utf8')) as Record<string, unknown>;
    document.version = '4.2.0-TAMPERED';
    fs.writeFileSync(models, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

    const result = runCheck(workspace);
    assert.notEqual(result.status, 0, `the tool fails: ${result.stdout}${result.stderr}`);
    assert.match(
      `${result.stdout}${result.stderr}`,
      /contracts\/models\.json/,
      'and it names the file that drifted'
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The check covers the bundles the other languages embed.
 *
 * The Go planes embed a COPY of the contracts. A copy that had drifted
 * from the contract is a plane that answers from a contract the other
 * planes do not have — so the check has to look at the copies too.
 */
test('The check covers the bundles the other languages embed', async () => {
  const workspace = copyCanonicalWorkspace();
  const bundle = path.join(workspace, 'packages', 'go-contracts', 'bundle', 'universe-99.json');

  try {
    const document = JSON.parse(fs.readFileSync(bundle, 'utf8')) as Record<string, unknown>;
    document.version = '4.2.0-TAMPERED';
    fs.writeFileSync(bundle, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

    const result = await checkContractDrift(workspace);
    assert.equal(result.ok, false, 'the drift of the bundle is seen');

    const named = result.drifts.filter(
      (drift) => drift.file === 'packages/go-contracts/bundle/universe-99.json'
    );
    assert.ok(
      named.length > 0,
      `the drift of the bundle names the file: ${result.drifts
        .map((drift) => drift.file)
        .join(', ')}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The check covers the manifest that describes the contracts.
 *
 * The manifest carries the digest of every contract — so a contract that
 * was changed without its manifest is a contract whose checksum does not
 * describe it.
 */
test('The check covers the manifest that describes the contracts', async () => {
  const workspace = copyCanonicalWorkspace();
  const manifest = path.join(workspace, 'contracts', 'schema-version.json');

  try {
    const document = JSON.parse(fs.readFileSync(manifest, 'utf8')) as {
      masterChecksum: string;
    };
    document.masterChecksum = '0'.repeat(64);
    fs.writeFileSync(manifest, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

    const result = await checkContractDrift(workspace);
    assert.equal(result.ok, false, 'the drift of the manifest is seen');

    const named = result.drifts.filter((drift) => drift.file === 'contracts/schema-version.json');
    assert.ok(
      named.length > 0,
      `the drift of the manifest names the file: ${result.drifts
        .map((drift) => drift.file)
        .join(', ')}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The check covers the contracts the Rust core server embeds.
 *
 * The core server embeds the contracts with `include_str!`, so a contract
 * that was changed without the crate knowing is a core server that
 * answers from a contract the other planes do not have. The check has to
 * look at the targets of the crate, and not only at the contracts.
 */
test('The check covers the contracts the Rust core server embeds', async () => {
  const workspace = copyCanonicalWorkspace();
  const crate = path.join(workspace, 'crates', 'craft-contracts', 'src', 'lib.rs');

  try {
    const source = fs.readFileSync(crate, 'utf8');
    const targets = [
      ...source.matchAll(/include_str!\("([^"]+)"\)/g),
    ].map((match) => match[1]);

    assert.ok(targets.length > 0, 'the core server embeds contracts');

    // The contract the crate embeds is changed, and the crate is not.
    const embedded = targets.find((target) => target.includes('models.json'));
    assert.ok(embedded, 'the core server embeds the contract of the models');

    const models = path.join(
      workspace,
      'crates',
      'craft-contracts',
      'src',
      '..',
      '..',
      '..',
      'contracts',
      'models.json'
    );
    const document = JSON.parse(fs.readFileSync(models, 'utf8')) as Record<string, unknown>;
    document.version = '4.2.0-TAMPERED';
    fs.writeFileSync(models, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

    const result = await checkContractDrift(workspace);
    assert.equal(result.ok, false, 'the drift of the embedded contract is seen');

    const named = result.drifts.filter((drift) => drift.file === 'contracts/models.json');
    assert.ok(
      named.length > 0,
      `the drift names the contract the core server embeds: ${result.drifts
        .map((drift) => `${drift.file} (${drift.reason})`)
        .join(', ')}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The check covers what the Rust core server embeds.
 *
 * The crate embeds the contracts with `include_str!`, so an embed of a
 * file that is not a contract of the workspace is a core server that
 * carries something nobody checks — and the digest of the manifest can
 * never describe it. The check has to see it.
 */
test('The check sees an embed that is not a contract of the workspace', async () => {
  const workspace = copyCanonicalWorkspace();
  const crate = path.join(workspace, 'crates', 'craft-contracts', 'src', 'lib.rs');

  try {
    const source = fs.readFileSync(crate, 'utf8');
    fs.writeFileSync(
      crate,
      `${source}\npub const NOT_A_CONTRACT_RAW: &str = include_str!("../../../crates/craft-contracts/craft.manifest.json");\n`,
      'utf8'
    );

    const result = await checkContractDrift(workspace);
    assert.equal(result.ok, false, 'the embed that is not a contract is seen');

    const named = result.drifts.filter(
      (drift) => drift.file === 'crates/craft-contracts/src/lib.rs'
    );
    assert.ok(
      named.length > 0,
      `the drift names the crate that embeds it: ${result.drifts
        .map((drift) => `${drift.file} (${drift.reason})`)
        .join(', ')}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The check covers the TypeScript binding of the routes.
 *
 * The binding is the Zod registry the data plane validates every request
 * and every answer with, and the contract is the list of the routes the
 * workspace declares. A route the contract names and the binding does not
 * is a route that was never validated — so the check has to look at the
 * binding too.
 */
test('The check covers the TypeScript binding of the routes', async () => {
  const workspace = copyCanonicalWorkspace();
  const binding = path.join(workspace, 'packages', 'contracts', 'src', 'apiSchemas.ts');

  try {
    const source = fs.readFileSync(binding, 'utf8');

    // A route the binding names and the contract does not.
    const marker = 'export const FASTIFY_API_ZOD_CONTRACTS';
    assert.ok(source.includes(marker), 'the binding holds the registry of the routes');

    const injected = source.replace(
      marker,
      `${marker} = {\n  'GET /api/route-that-was-never-declared': { method: 'GET', path: '/api/route-that-was-never-declared', response: z.object({ ok: z.boolean() }) },`
    );
    fs.writeFileSync(binding, injected, 'utf8');

    const result = await checkContractDrift(workspace);
    assert.equal(result.ok, false, 'the drift of the binding is seen');

    const named = result.drifts.filter(
      (drift) => drift.file === 'packages/contracts/src/apiSchemas.ts'
    );
    assert.ok(
      named.length > 0,
      `the drift names the binding: ${result.drifts
        .map((drift) => drift.file)
        .join(', ')}`
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The release script checks the contracts before anything else, and never
 * writes them.
 *
 * The script used to start with a sync — and the sync overwrites the
 * contracts, so the gate repaired the drift it was meant to report. The
 * script has to run the check first, and it must not run the writing
 * sync at all.
 */
test('The release script checks the contracts before it writes them', () => {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE, 'utf8')) as {
    scripts: Record<string, string>;
  };

  const release = pkg.scripts['release:verify'];
  assert.ok(release, 'the release verification is declared');

  const steps = release.split('&&').map((step) => step.trim());
  const checkIndex = steps.findIndex((step) => /contracts:check/.test(step));
  const writeIndex = steps.findIndex((step) => /contracts:sync/.test(step));

  assert.notEqual(checkIndex, -1, 'the release verification checks the contracts');
  assert.equal(
    writeIndex,
    -1,
    'the release verification does NOT run the writing sync — it would repair the drift it is meant to report'
  );
  assert.equal(
    checkIndex,
    0,
    'the check of the contracts is the FIRST step, so a drift stops the release before anything else runs'
  );

  // The check the release runs is the check that does not write.
  const check = pkg.scripts['contracts:check'];
  assert.ok(check, 'the check of the contracts is declared');
  assert.match(check, /sync-contracts\.ts\s+--check/, 'and it is the check mode of the tool');
  assert.doesNotMatch(
    check,
    /sync-contracts\.ts\s*$/,
    'and it is not the writing mode of the tool'
  );
});

/**
 * The check the release runs is the check that does not write.
 *
 * The tool itself is asked, as a process — so the mode that the release
 * script names is known to be the mode that refuses to write.
 */
test('The check the release runs does not write the contracts', () => {
  const workspace = copyCanonicalWorkspace();
  const models = path.join(workspace, 'contracts', 'models.json');

  try {
    const before = stateOf(models);

    const result = runCheck(workspace);
    assert.equal(
      result.status,
      0,
      `the whole workspace holds the canonical contracts: ${result.stdout}${result.stderr}`
    );

    const after = stateOf(models);
    assert.deepEqual(after, before, 'the check wrote nothing');
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

/**
 * The repository is left as it was.
 *
 * The gate works on a copy of the workspace, so the contracts of the
 * repository are the ones it started with — a gate that tampered with
 * them and put them back would leave the tree dirty if it ever failed
 * half way.
 *
 * The state of the repository is compared with the state it had before
 * the gate ran, so the gate is asked whether it changed anything — and
 * not whether the repository was clean to begin with.
 */
test('The repository is left as it was', async () => {
  const contractDir = path.join(ROOT, 'contracts');
  const before = fs
    .readdirSync(contractDir)
    .sort()
    .map((name) => `${name}:${stateOf(path.join(contractDir, name)).digest}`);

  const beforeStatus = spawnSync('git', ['status', '--porcelain', '--', 'contracts/'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).stdout;

  const workspace = copyCanonicalWorkspace();
  try {
    // The gate runs against the copy — and the copy is tampered with.
    const models = path.join(workspace, 'contracts', 'models.json');
    const document = JSON.parse(fs.readFileSync(models, 'utf8')) as Record<string, unknown>;
    document.version = '4.2.0-TAMPERED';
    fs.writeFileSync(models, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

    const result = await checkContractDrift(workspace);
    assert.equal(result.ok, false, 'the drift is seen');
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }

  const after = fs
    .readdirSync(contractDir)
    .sort()
    .map((name) => `${name}:${stateOf(path.join(contractDir, name)).digest}`);

  assert.deepEqual(after, before, 'the contracts of the repository were NOT touched by the gate');

  const afterStatus = spawnSync('git', ['status', '--porcelain', '--', 'contracts/'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).stdout;

  assert.equal(
    afterStatus,
    beforeStatus,
    `the gate did not make the working tree any dirtier: ${afterStatus}`
  );
});
