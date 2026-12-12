import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  FORGE_LOOM_CONTRACT,
  getAllContractedGatewayRoutes,
  getContractParitySummary,
} from '../../packages/contracts/src/index.ts';
import {
  checkControlPlaneRouteParity,
  runArchitectureBoundaryCheck,
} from '../../tooling/boundary-check.ts';
import { runCraftDoctor } from '../../tooling/craft-doctor.ts';
import { CodingAgentOrchestrator } from '../../apps/coding-agent/ts-cli/src/index.ts';

test('Centralized UI/Theme boundaries, bi-directional API route parity, and TS<->Rust contract parity pass', () => {
  const boundary = runArchitectureBoundaryCheck(process.cwd());
  assert.equal(boundary.ok, true, `Expected 0 boundary errors, got: ${boundary.errors.join(' | ')}`);

  const routeParity = checkControlPlaneRouteParity(process.cwd());
  assert.equal(routeParity.missingFromContract.length, 0);
  assert.equal(routeParity.missingFromRouter.length, 0);
  assert.equal(routeParity.mountedCount, routeParity.contractedCount);
  assert.ok(routeParity.contractedCount >= 50);

  const summary = getContractParitySummary();
  assert.equal(summary.contractedGatewayRoutesCount, getAllContractedGatewayRoutes().length);
  assert.deepEqual(FORGE_LOOM_CONTRACT.pipelineStageOrder, [
    'architect',
    'coder',
    'reviewer',
    'verifier',
  ]);
});

test('4-Stage Autonomous Pipeline runs HITL checkpoint pause, blocks premature resume, resumes after approval, and persists in SQLite', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-pipeline-test-'));
  const dbPath = path.join(tmpDir, 'forge.sqlite');

  try {
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'src', 'sample.ts'), 'export const version = 1;\n', 'utf8');

    const db1 = new DatabaseSync(dbPath);
    const liveEvents: string[] = [];
    const orch1 = new CodingAgentOrchestrator({
      workspaceRoot: tmpDir,
      db: db1,
      onLiveEvent: (ev) => liveEvents.push(ev.type),
    });

    // Launch pipeline with a staged patch -> must pause at Stage 2 (Coder) HITL checkpoint
    const paused = await orch1.pipelines.launchPipeline({
      goal: 'Upgrade sample version safely',
      checks: ['git_status'],
      stagePatch: {
        filePath: 'src/sample.ts',
        oldSnippet: 'export const version = 1;',
        newSnippet: 'export const version = 2;',
        rationale: 'Bump sample version',
      },
    });

    assert.equal(paused.status, 'awaiting_hitl');
    assert.equal(paused.stages[0].status, 'completed');
    assert.equal(paused.stages[1].status, 'awaiting_hitl');
    assert.equal(paused.stages[2].status, 'pending');
    assert.equal(paused.pendingPatchIds.length, 1);
    assert.ok(liveEvents.includes('pipeline.checkpoint'));

    // Premature resume while patch is still pending must throw
    await assert.rejects(
      () => orch1.pipelines.resumePipeline(paused.id, { id: 'usr-mina', role: 'Admin' }),
      /must be approved or rejected before resuming/
    );

    // Approve patch (skipping workspace-wide npm gates inside isolated temp dir)
    const patchId = paused.pendingPatchIds[0];
    await orch1.approveAndVerifyPatch(
      patchId,
      { id: 'usr-mina', role: 'Admin' },
      { skipAutoVerify: true }
    );
    assert.equal(
      fs.readFileSync(path.join(tmpDir, 'src', 'sample.ts'), 'utf8'),
      'export const version = 2;\n'
    );

    // Simulate process restart against the same SQLite DB
    db1.close();
    const db2 = new DatabaseSync(dbPath);
    const orch2 = new CodingAgentOrchestrator({ workspaceRoot: tmpDir, db: db2 });
    const reloaded = orch2.pipelines.getPipeline(paused.id);
    assert.ok(reloaded);
    assert.equal(reloaded.status, 'awaiting_hitl');

    // Abort test on a second pipeline
    const toAbort = await orch2.pipelines.launchPipeline({
      goal: 'Cancelable draft change',
      stagePatch: {
        filePath: 'src/sample.ts',
        oldSnippet: 'export const version = 2;',
        newSnippet: 'export const version = 3;',
        rationale: 'Draft change',
      },
    });
    const aborted = orch2.pipelines.abortPipeline(toAbort.id, 'Superseded by operator');
    assert.equal(aborted.status, 'aborted');
    assert.equal(aborted.stages[2].status, 'skipped');
    db2.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Polyglot Monorepo Doctor executes all diagnostic pillars cleanly with zero failures', () => {
  const db = new DatabaseSync(':memory:');
  const orch = new CodingAgentOrchestrator({ workspaceRoot: process.cwd(), db });
  assert.ok(orch.store.listMcpServers().length >= 5);

  const report = runCraftDoctor({ rootDir: process.cwd(), db });
  assert.ok(report.checks.length >= 8);
  assert.equal(report.failedCount, 0, JSON.stringify(report.checks, null, 2));
  assert.ok(report.passedCount >= 7);
  db.close();
});
