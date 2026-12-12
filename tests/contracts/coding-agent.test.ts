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
