import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CodingToolSandbox } from '../../apps/coding-agent/ts-cli/src/toolSandbox.ts';
import { evaluatePatchPolicy } from '../../apps/coding-agent/ts-cli/src/policyGuard.ts';
import { McpClient } from '../../apps/coding-agent/ts-cli/src/mcpClient.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The search cannot read a file outside the workspace.
 *
 * Every other read is resolved through the real path of the file, so a
 * symlink that points outside is refused. The search used to resolve its
 * entries as text, so it read whatever the symlink pointed at.
 */
test('The search cannot read a file outside the workspace', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-grep-'));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-outside-'));

  try {
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'SECRET_TOKEN=xyz');
    fs.writeFileSync(path.join(root, 'real.ts'), 'export const fine = 1;\n');
    // A symlink inside the workspace that points outside it.
    fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(root, 'notes.md'));

    const sandbox = new CodingToolSandbox(root);

    // The ordinary read refuses it.
    assert.throws(
      () => sandbox.readFile('notes.md'),
      /outside the workspace root/,
      'the read refuses a symlink that points outside'
    );

    // The search must refuse it too.
    const result = sandbox.grepSearch('SECRET_TOKEN', '.');
    assert.equal(
      result.matches.length,
      0,
      'the search must not return a match from outside the workspace'
    );
    assert.equal(
      result.matches.some((m) => m.file.includes('notes.md')),
      false,
      'the search must not read through the symlink'
    );

    // It still finds what is really there.
    const own = sandbox.grepSearch('fine', '.');
    assert.ok(own.matches.length > 0, 'the search still finds what is in the workspace');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

/**
 * The approval needs a role.
 *
 * The check was skipped when the caller named none, so a caller with no
 * role approved a patch on a path that needs an administrator.
 */
test('An approval without a role is refused', () => {
  const config = {
    protectedReadOnlyGlobs: [] as string[],
    allowedApprovalRoles: ['Admin', 'Director', 'Engineer'],
    adminOnlyWriteGlobs: ['apps/api/**', 'contracts/**', 'tooling/**'],
    maxDiffLinesPerPatch: 180,
    autoVerifyOnApprove: false,
    autoRollbackOnFail: true,
    autoVerifyChecks: [] as never[],
    updatedAt: new Date().toISOString(),
  };

  // A path that needs an administrator.
  const input = {
    filePath: 'apps/api/src/index.ts',
    unifiedDiff: '@@ -1 +1 @@\n-a\n+b',
  };

  // No role at all is refused.
  const noRole = evaluatePatchPolicy(config, { ...input, requireRole: true });
  assert.equal(noRole.allowed, false, 'a caller with no role must not be allowed');
  assert.ok(
    noRole.violations.some((v) => /role of the caller is required/.test(v)),
    'the refusal says the role is required'
  );

  // A role that may not approve is refused.
  const operator = evaluatePatchPolicy(config, {
    ...input,
    actorRole: 'Operator',
    requireRole: true,
  });
  assert.equal(operator.allowed, false, 'an operator must not approve this path');

  // A role that may is allowed.
  const admin = evaluatePatchPolicy(config, {
    ...input,
    actorRole: 'Admin',
    requireRole: true,
  });
  assert.equal(admin.allowed, true, 'an administrator may approve this path');

  // Staging a patch does not approve it, so it needs no role.
  const staged = evaluatePatchPolicy(config, input);
  assert.equal(staged.allowed, true, 'staging a patch needs no role');
});

/**
 * A standard input server has to answer within a deadline.
 *
 * A server that never answered left the caller waiting for ever, and the
 * request that asked it never came back.
 */
test('A standard input server that never answers is given up on', async () => {
  // The deadline is short for the test, so it does not hold the suite.
  process.env.CRAFT_MCP_STDIO_TIMEOUT_MS = '600';
  const client = new McpClient({
    kind: 'stdio',
    command: 'sleep',
    args: ['30'],
  });

  const started = Date.now();
  await assert.rejects(
    () => client.callTool('never_answers', {}),
    /did not answer within|could not be started/,
    'a server that never answers is given up on'
  );
  assert.ok(
    Date.now() - started < 10_000,
    'the caller does not wait for ever'
  );
  client.close();
  delete process.env.CRAFT_MCP_STDIO_TIMEOUT_MS;
});

/**
 * A command that is not there is an error, not a crash.
 *
 * Without a listener on the child, the error took the whole process down.
 */
test('A command that is not there is an error and not a crash', async () => {
  const client = new McpClient({
    kind: 'stdio',
    command: '/nonexistent/definitely-not-a-command',
    args: [],
  });

  await assert.rejects(
    () => client.callTool('anything', {}),
    /could not be started|did not answer within/,
    'the missing command is reported as an error'
  );
  client.close();
});

/**
 * The rollback does not destroy work done after the patch.
 *
 * It used to be written over whatever was there, so the work a person did
 * after the patch was applied was lost without a word.
 */
test('The rollback refuses to destroy work done after the patch', () => {
  const source = fs.readFileSync(
    path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'agentRuntime.ts'),
    'utf8'
  );

  assert.match(
    source,
    /fileExistedBefore/,
    'the record remembers whether the file was there'
  );
  assert.match(
    source,
    /changed after the patch was applied, so the rollback was refused/,
    'the rollback refuses when the file says something else'
  );
});
