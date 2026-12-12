import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  CodingAgentOrchestrator,
  DEFAULT_POLICY_GUARD_CONFIG,
  evaluatePatchPolicy,
  ForgeDurableStore,
} from '../../apps/coding-agent/ts-cli/src/index.ts';
import {
  buildBrainIndex,
  deleteBrainTaskMarkdown,
  upsertBrainTaskMarkdown,
} from '../../packages/brain-engine/src/index.ts';

function makeTempWorkspace(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-forge-loom-'));
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'brain', 'tasks'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'src', 'sample.ts'),
    'export const version = "1.0.0";\nexport function greet(name: string) {\n  return `Hello ${name}`;\n}\n',
    'utf8'
  );
  return dir;
}

test('Policy Guard enforces protected globs, admin-only paths, and diff line ceilings', () => {
  const envEval = evaluatePatchPolicy(DEFAULT_POLICY_GUARD_CONFIG, {
    filePath: '.env.local',
    unifiedDiff: '+SECRET=123',
    actorRole: 'Admin',
  });
  assert.equal(envEval.allowed, false);
  assert.ok(envEval.violations.some((v) => v.includes('Protected read-only')));

  const adminPathAsEngineer = evaluatePatchPolicy(DEFAULT_POLICY_GUARD_CONFIG, {
    filePath: 'contracts/universe-99.json',
    unifiedDiff: '+{"a":1}',
    actorRole: 'Engineer',
  });
  assert.equal(adminPathAsEngineer.allowed, false);
  assert.equal(adminPathAsEngineer.requiresAdmin, true);

  const adminPathAsAdmin = evaluatePatchPolicy(DEFAULT_POLICY_GUARD_CONFIG, {
    filePath: 'contracts/universe-99.json',
    unifiedDiff: '+{"a":1}',
    actorRole: 'Admin',
  });
  assert.equal(adminPathAsAdmin.allowed, true);

  const hugeDiff = Array.from({ length: 210 }, (_, i) => `+line ${i}`).join('\n');
  const ceilingEval = evaluatePatchPolicy(DEFAULT_POLICY_GUARD_CONFIG, {
    filePath: 'src/sample.ts',
    unifiedDiff: hugeDiff,
    actorRole: 'Engineer',
  });
  assert.equal(ceilingEval.allowed, false);
  assert.ok(ceilingEval.violations.some((v) => v.includes('exceeds maxDiffLinesPerPatch')));
});

test('SQLite durability, Auto-Verify + Auto-Rollback, and 1-Click Manual Rollback', async () => {
  const ws = makeTempWorkspace();
  const dbPath = path.join(ws, 'forge.sqlite');
  const db1 = new DatabaseSync(dbPath);
  const sampleAbs = path.join(ws, 'src', 'sample.ts');
  const originalContent = fs.readFileSync(sampleAbs, 'utf8');

  try {
    const agent1 = new CodingAgentOrchestrator({ workspaceRoot: ws, db: db1 });
    const staged1 = agent1.stageDurablePatch({
      sessionId: 'sess-test-1',
      subAgent: 'coder',
      filePath: 'src/sample.ts',
      oldSnippet: 'export const version = "1.0.0";',
      newSnippet: 'export const version = "2.0.0-broken";',
      rationale: 'Simulate patch that fails Auto-Verify gate',
    });

    // Re-open fresh orchestrator on same SQLite file to prove durability across restarts
    db1.close();
    const db2 = new DatabaseSync(dbPath);
    const agent2 = new CodingAgentOrchestrator({ workspaceRoot: ws, db: db2 });
    assert.ok(agent2.store.getPatch(staged1.id), 'Staged patch must survive DB reconnect');

    // 1. Auto-Verify fails -> Auto-Rollback must restore exact original file verbatim!
    const autoRb = await agent2.approveAndVerifyPatch(
      staged1.id,
      { id: 'usr-mina', role: 'Admin' },
      {
        customCheckRunner: async (check) => ({
          check,
          label: `Mock fail ${check}`,
          ok: false,
          exitCode: 1,
          durationMs: 5,
          stdout: '',
          stderr: 'Simulated boundary failure',
        }),
      }
    );
    assert.equal(autoRb.autoRolledBack, true);
    assert.equal(autoRb.patch.status, 'rolled_back_auto');
    assert.equal(fs.readFileSync(sampleAbs, 'utf8'), originalContent);

    // 2. Stage clean patch, approve with passing checks, then 1-click manual rollback!
    const staged2 = agent2.stageDurablePatch({
      sessionId: 'sess-test-2',
      subAgent: 'coder',
      filePath: 'src/sample.ts',
      oldSnippet: 'export const version = "1.0.0";',
      newSnippet: 'export const version = "1.1.0";',
      rationale: 'Clean bump for manual rollback test',
    });
    const okRes = await agent2.approveAndVerifyPatch(
      staged2.id,
      { id: 'usr-mina', role: 'Engineer' },
      {
        customCheckRunner: async (check) => ({
          check,
          label: `Mock pass ${check}`,
          ok: true,
          exitCode: 0,
          durationMs: 4,
          stdout: 'PASS',
          stderr: '',
        }),
      }
    );
    assert.equal(okRes.autoRolledBack, false);
    assert.equal(okRes.patch.status, 'applied');
    assert.ok(fs.readFileSync(sampleAbs, 'utf8').includes('1.1.0'));

    const rolled = agent2.rollbackAppliedPatch(staged2.id, 'usr-mina', 'Revert test');
    assert.equal(rolled.status, 'rolled_back');
    assert.equal(fs.readFileSync(sampleAbs, 'utf8'), originalContent);
    db2.close();
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('OpenAI-Compatible Dual Provider executes real tool call loop and persists session', async () => {
  const ws = makeTempWorkspace();
  let turnCount = 0;

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      turnCount += 1;
      res.setHeader('Content-Type', 'application/json');
      if (turnCount === 1) {
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  role: 'assistant',
                  content: '',
                  tool_calls: [
                    {
                      id: 'call_read_1',
                      type: 'function',
                      function: {
                        name: 'read_file',
                        arguments: JSON.stringify({ filePath: 'src/sample.ts', startLine: 1, endLine: 10 }),
                      },
                    },
                  ],
                },
              },
            ],
            usage: { total_tokens: 120 },
          })
        );
      } else {
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  role: 'assistant',
                  content: 'Verified src/sample.ts exports version 1.0.0 and greet().',
                },
              },
            ],
            usage: { total_tokens: 95 },
          })
        );
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  const prevUrl = process.env.CRAFT_OPENAI_BASE_URL;
  const prevModel = process.env.CRAFT_OPENAI_MODEL;
  process.env.CRAFT_OPENAI_BASE_URL = `http://127.0.0.1:${port}/v1`;
  process.env.CRAFT_OPENAI_MODEL = 'qwen2.5-coder:7b';

  try {
    const agent = new CodingAgentOrchestrator({ workspaceRoot: ws });
    const session = await agent.runAutonomousCodingSession({
      prompt: 'Inspect src/sample.ts and report its exports.',
      provider: 'openai-compatible',
      pinnedFiles: ['src/sample.ts'],
    });
    assert.equal(session.provider, 'openai-compatible');
    assert.equal(session.status, 'completed');
    assert.equal(session.toolCalls.length, 1);
    assert.equal(session.toolCalls[0].toolName, 'read_file');
    assert.equal(session.toolCalls[0].ok, true);
    assert.ok(session.summary.includes('1.0.0'));
    assert.equal(agent.listSessions().length, 1);
  } finally {
    if (prevUrl === undefined) delete process.env.CRAFT_OPENAI_BASE_URL;
    else process.env.CRAFT_OPENAI_BASE_URL = prevUrl;
    if (prevModel === undefined) delete process.env.CRAFT_OPENAI_MODEL;
    else process.env.CRAFT_OPENAI_MODEL = prevModel;
    server.close();
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('Built-in Local MCP Broker handles JSON-RPC 2.0 tools/list, tools/call & disabled rejection', async () => {
  const ws = makeTempWorkspace();
  try {
    const agent = new CodingAgentOrchestrator({ workspaceRoot: ws });
    const listRes = await agent.mcpBroker.handleJsonRpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
    });
    assert.ok(!listRes.error);
    const tools = (listRes.result as { tools: Array<{ name: string }> }).tools;
    assert.ok(tools.some((t) => t.name === 'fs.list_files'));
    assert.ok(tools.some((t) => t.name === 'sqlite.list_tables'));
    assert.ok(tools.some((t) => t.name === 'policy.evaluate_path'));

    const callRes = await agent.mcpBroker.handleJsonRpc({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'sqlite.list_tables', arguments: {} },
    });
    assert.ok(!callRes.error);
    const tables = (callRes.result as { data: { tables: Array<{ table: string }> } }).data.tables;
    assert.ok(tables.some((t) => t.table === 'forge_skills'));

    // Disabling server must block calls to its tools
    const srv = agent.store.getMcpServer('mcp-sqlite-inspector')!;
    agent.store.saveMcpServer({ ...srv, enabled: false });
    const blockedRes = await agent.mcpBroker.handleJsonRpc({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'sqlite.list_tables', arguments: {} },
    });
    assert.ok(blockedRes.error?.message.includes('disabled'));
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('Brain Markdown CRUD writes tasks, compiles DAG, rejects cycles, and deletes cleanly', () => {
  const ws = makeTempWorkspace();
  const brainDir = path.join(ws, 'brain');
  try {
    const t1 = upsertBrainTaskMarkdown(brainDir, {
      id: 'TASK-101',
      title: 'Foundation Root Task',
      status: 'ready',
      priority: 'P0',
      domain: 'platform',
      worldSlug: 'mission-yard',
      owner: 'coding-agent',
      dependsOn: [],
      tags: ['core'],
    });
    assert.equal(t1.index.stats.totalTasks, 1);
    assert.deepEqual(t1.graph.readyQueue, ['TASK-101']);

    const t2 = upsertBrainTaskMarkdown(brainDir, {
      id: 'TASK-102',
      title: 'Dependent Feature Task',
      status: 'backlog',
      priority: 'P1',
      domain: 'platform',
      worldSlug: 'crew-district',
      owner: 'coding-agent',
      dependsOn: ['TASK-101'],
      tags: ['forge'],
    });
    assert.equal(t2.graph.edges.length, 1);

    // Attempting to make TASK-101 depend on TASK-102 must reject cycle before disk write!
    assert.throws(
      () =>
        upsertBrainTaskMarkdown(brainDir, {
          id: 'TASK-101',
          title: 'Foundation Root Task',
          status: 'ready',
          priority: 'P0',
          domain: 'platform',
          worldSlug: 'mission-yard',
          owner: 'coding-agent',
          dependsOn: ['TASK-102'],
        }),
      /Dependency cycle rejected/
    );

    const verified = buildBrainIndex(brainDir);
    assert.equal(verified.graph.cycles.length, 0);

    const del = deleteBrainTaskMarkdown(brainDir, 'TASK-102');
    assert.equal(del.deletedId, 'TASK-102');
    assert.equal(del.index.stats.totalTasks, 1);
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('Offline Workspace Snapshot seals with SHA-256, rejects tampering, and restores into fresh DB', () => {
  const ws = makeTempWorkspace();
  const brainDir = path.join(ws, 'brain');
  try {
    const storeA = new ForgeDurableStore();
    storeA.savePolicy({ ...storeA.getPolicy(), maxDiffLinesPerPatch: 95 });
    const snapshot = storeA.exportOfflineSnapshot(brainDir);
    assert.equal(snapshot.formatVersion, 'craft-forge-snapshot-v1');
    assert.equal(snapshot.checksumSha256.length, 64);

    // Tampered snapshot must be rejected
    const tampered = structuredClone(snapshot);
    tampered.payload.policy.maxDiffLinesPerPatch = 9999;
    const storeBad = new ForgeDurableStore();
    assert.throws(() => storeBad.importOfflineSnapshot(tampered), /integrity check failed/i);

    // Valid snapshot restores cleanly into fresh SQLite store
    const storeB = new ForgeDurableStore();
    const restored = storeB.importOfflineSnapshot(snapshot);
    assert.equal(restored.verified, true);
    assert.equal(storeB.getPolicy().maxDiffLinesPerPatch, 95);
    assert.equal(storeB.listMcpServers().length, 5);
    assert.equal(storeB.listSkills().length, 6);
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});
