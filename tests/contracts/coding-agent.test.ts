import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  CodingAgentOrchestrator,
  CodingToolSandbox,
  SUB_AGENT_REGISTRY,
} from '../../apps/coding-agent/ts-cli/src/index.ts';

test('CodingToolSandbox enforces workspace path confinement and blocks secret files', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-sandbox-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'hello.ts'), 'export const greeting = "hello";\n', 'utf8');
    fs.writeFileSync(path.join(tmpDir, '.env'), 'SECRET=topsecret\n', 'utf8');
    const sandbox = new CodingToolSandbox(tmpDir);

    // Allowed read
    const read = sandbox.readFile('hello.ts');
    assert.match(read.content, /greeting = "hello"/);

    // Path traversal blocked
    assert.throws(() => sandbox.resolveSafePath('../etc/passwd'), /escapes workspace root/i);

    // Secret .env blocked
    assert.throws(() => sandbox.readFile('.env'), /blocked/i);

    // Protected .git directory blocked
    assert.throws(() => sandbox.resolveSafePath('.git/config'), /protected directory/i);

    // Grep search returns accurate line number
    const grep = sandbox.grepSearch('greeting');
    assert.equal(grep.matches.length, 1);
    assert.equal(grep.matches[0].file, 'hello.ts');
    assert.equal(grep.matches[0].line, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('CodingToolSandbox confines symlinks that point outside the workspace', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-symlink-'));
  const workspace = path.join(root, 'ws');
  const outside = path.join(root, 'outside');
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(outside, { recursive: true });
  try {
    fs.writeFileSync(path.join(outside, 'secret.env'), 'SECRET_TOKEN=xyz\n', 'utf8');
    fs.writeFileSync(path.join(outside, 'plain.txt'), 'outside content\n', 'utf8');
    fs.mkdirSync(path.join(outside, 'dir'), { recursive: true });
    fs.writeFileSync(path.join(outside, 'dir', 'inner.txt'), 'inner\n', 'utf8');

    // A symlink with an innocuous name pointing at a secret file outside.
    fs.symlinkSync(path.join(outside, 'secret.env'), path.join(workspace, 'notes.ts'));
    // A symlink pointing at a whole directory outside.
    fs.symlinkSync(outside, path.join(workspace, 'outdir'));
    // A symlink pointing at a directory named like a protected one.
    fs.mkdirSync(path.join(outside, '.git'), { recursive: true });
    fs.symlinkSync(path.join(outside, '.git'), path.join(workspace, 'innocent'));

    const sandbox = new CodingToolSandbox(workspace);

    // The symlink target is outside the workspace: reading it must be refused.
    assert.throws(
      () => sandbox.resolveSafePath('notes.ts'),
      /resolves outside the workspace root|secret file|protected/i
    );
    assert.throws(() => sandbox.readFile('notes.ts'), /resolves outside the workspace root|secret file|protected/i);

    // The same for a symlinked directory.
    assert.throws(
      () => sandbox.resolveSafePath('outdir/plain.txt'),
      /resolves outside the workspace root|secret file|protected/i
    );

    // A symlinked directory that hides a protected name is still refused.
    assert.throws(
      () => sandbox.resolveSafePath('innocent/config'),
      /resolves outside the workspace root|protected/i
    );

    // An ordinary file inside the workspace still works.
    fs.writeFileSync(path.join(workspace, 'ok.ts'), 'export const ok = true;\n', 'utf8');
    assert.match(sandbox.readFile('ok.ts').content, /ok = true/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('CodingToolSandbox Human-in-the-Loop patch staging requires explicit approval before disk write', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-hitl-'));
  try {
    const file = path.join(tmpDir, 'counter.ts');
    fs.writeFileSync(file, 'export const count = 1;\n', 'utf8');
    const sandbox = new CodingToolSandbox(tmpDir);

    const staged = sandbox.stagePatch({
      sessionId: 'sess-test',
      subAgent: 'coder',
      filePath: 'counter.ts',
      oldSnippet: 'export const count = 1;',
      newSnippet: 'export const count = 2;',
      rationale: 'Increment counter value',
    });

    assert.equal(staged.status, 'pending_approval');
    assert.match(staged.unifiedDiff, /-   1 \| export const count = 1;/);
    assert.match(staged.unifiedDiff, /\+   1 \| export const count = 2;/);

    // Disk must remain unchanged until explicit approval
    assert.equal(fs.readFileSync(file, 'utf8'), 'export const count = 1;\n');

    // Explicit approval applies the change
    const applied = sandbox.applyStagedPatch(staged.id, 'usr-mina');
    assert.equal(applied.status, 'applied');
    assert.equal(applied.decidedBy, 'usr-mina');
    assert.equal(fs.readFileSync(file, 'utf8'), 'export const count = 2;\n');

    // Second patch can be rejected without altering disk
    const staged2 = sandbox.stagePatch({
      sessionId: 'sess-test',
      subAgent: 'coder',
      filePath: 'counter.ts',
      oldSnippet: 'export const count = 2;',
      newSnippet: 'export const count = 999;',
      rationale: 'Unwanted mutation',
    });
    const rejected = sandbox.rejectStagedPatch(staged2.id, 'usr-mina');
    assert.equal(rejected.status, 'rejected');
    assert.equal(fs.readFileSync(file, 'utf8'), 'export const count = 2;\n');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Patch approval cannot bypass the Policy Guard or re-apply a rejected patch', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-policy-'));
  try {
    const protectedFile = path.join(tmpDir, 'contracts', 'schema-version.json');
    fs.mkdirSync(path.dirname(protectedFile), { recursive: true });
    fs.writeFileSync(protectedFile, '{"v":1}\n', 'utf8');

    const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: tmpDir });

    const staged = orchestrator.stageDurablePatch({
      sessionId: 'sess-policy',
      subAgent: 'coder',
      filePath: 'contracts/schema-version.json',
      oldSnippet: '{"v":1}',
      newSnippet: '{"v":999}',
      rationale: 'Protected path mutation',
    });

    // The guard rejects it at approval time.
    await assert.rejects(
      () =>
        orchestrator.approveAndVerifyPatch(staged.id, { id: 'usr-min', role: 'Engineer' }),
      /Policy Guard blocked approval/i
    );

    // The protected file is untouched.
    assert.equal(fs.readFileSync(protectedFile, 'utf8'), '{"v":1}\n');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('A rejected patch can never be applied afterwards', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-reject-'));
  try {
    const file = path.join(tmpDir, 'value.ts');
    fs.writeFileSync(file, 'export const value = 1;\n', 'utf8');

    const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: tmpDir });

    const staged = orchestrator.stageDurablePatch({
      sessionId: 'sess-reject',
      subAgent: 'coder',
      filePath: 'value.ts',
      oldSnippet: 'export const value = 1;',
      newSnippet: 'export const value = 2;',
      rationale: 'Rejected mutation',
    });

    orchestrator.rejectPatch(staged.id, 'usr-min');
    assert.equal(fs.readFileSync(file, 'utf8'), 'export const value = 1;\n');

    // Approving a rejected patch must fail rather than apply it.
    await assert.rejects(
      () => orchestrator.approveAndVerifyPatch(staged.id, { id: 'usr-min', role: 'Admin' }),
      /already 'rejected'/i
    );
    assert.equal(fs.readFileSync(file, 'utf8'), 'export const value = 1;\n');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('CodingAgentOrchestrator exposes 4 scoped sub-agents and runs Verifier Pipeline with OTel spans', async () => {
  assert.deepEqual(Object.keys(SUB_AGENT_REGISTRY).sort(), [
    'architect',
    'coder',
    'reviewer',
    'verifier',
  ]);
  assert.equal(SUB_AGENT_REGISTRY.architect.readOnly, true);
  assert.equal(SUB_AGENT_REGISTRY.coder.readOnly, false);

  const emittedSpans: Array<{ name: string; status: string }> = [];
  const emittedMetrics: Array<{ name: string; value: number }> = [];

  const orchestrator = new CodingAgentOrchestrator({
    workspaceRoot: process.cwd(),
    emitter: {
      emitSpans: (spans) => {
        for (const s of spans) emittedSpans.push({ name: s.name, status: s.status });
      },
      emitMetrics: (metrics) => {
        for (const m of metrics) emittedMetrics.push({ name: m.name, value: m.value });
      },
    },
  });

  const session = await orchestrator.runVerifierPipeline({
    checks: ['boundaries', 'brain_verify'],
  });

  assert.equal(session.status, 'completed');
  assert.equal(session.subAgentRuns.length, 2);
  assert.equal(session.subAgentRuns[0].role, 'architect');
  assert.equal(session.subAgentRuns[1].role, 'verifier');
  assert.ok(emittedSpans.some((s) => s.name === 'agent.subagent.architect'));
  assert.ok(emittedSpans.some((s) => s.name === 'agent.subagent.verifier'));
  assert.ok(emittedSpans.some((s) => s.name === 'agent.session.verifier_pipeline'));
  assert.ok(emittedMetrics.some((m) => m.name === 'agent.turn.duration_ms'));
});

test('CodingAgentOrchestrator never fakes LLM output when GEMINI_API_KEY is missing', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: process.cwd() });
    await assert.rejects(
      () => orchestrator.runAutonomousCodingSession({ prompt: 'Refactor control plane' }),
      /GEMINI_API_KEY is not configured/i
    );
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});
