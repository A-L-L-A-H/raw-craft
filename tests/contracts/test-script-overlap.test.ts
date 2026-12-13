import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PACKAGE = path.join(ROOT, 'package.json');
const LEFTHOOK = path.join(ROOT, 'lefthook.yml');

/**
 * The tests are not run twice.
 *
 * The contract files were run by the whole suite and by the contract script,
 * so a push ran every one of them twice. The contract script stays, because
 * the coding agent offers it as a tool, but the hook runs the whole suite
 * once.
 */
test('The two test scripts do not share a file', () => {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE, 'utf8')) as {
    scripts: Record<string, string>;
  };

  const contractFiles = pkg.scripts['contracts:test'].split(/\s+/).slice(2);
  const testFiles = pkg.scripts.test.split(/\s+/).slice(2);

  assert.ok(contractFiles.length > 0, 'the contract script runs files');
  assert.ok(testFiles.length > 0, 'the suite runs files');

  // The hook runs the whole suite, so the contract files are a part of it
  // rather than a second run of the same files.
  const shared = contractFiles.filter((f) => testFiles.includes(f));

  const hook = fs.readFileSync(LEFTHOOK, 'utf8');
  const hookRunsContractScript = /npm run contracts:test/.test(hook);
  const hookRunsSuite = /npm test\b/.test(hook);

  if (hookRunsContractScript) {
    assert.deepEqual(
      shared,
      [],
      'the hook runs the contract script, so the two scripts must not share a file'
    );
  } else {
    assert.ok(hookRunsSuite, 'the hook runs the whole suite');
  }
});

test('The contract script stays, because the agent offers it', () => {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE, 'utf8')) as {
    scripts: Record<string, string>;
  };
  assert.ok(pkg.scripts['contracts:test'], 'the contract script is declared');

  // The coding agent offers it as an allowlisted tool, so removing it would
  // take a tool away.
  const sandbox = fs.readFileSync(
    path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'toolSandbox.ts'),
    'utf8'
  );
  assert.match(
    sandbox,
    /contracts_test/,
    'the agent offers the contract tests as a tool'
  );
  assert.match(
    sandbox,
    /'run', 'contracts:test'/,
    'the tool runs the contract script'
  );
});
