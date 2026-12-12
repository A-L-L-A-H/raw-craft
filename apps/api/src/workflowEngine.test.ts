import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createCraftKernel } from '@craft/addons';
import { CraftDatabase } from './db.ts';
import { buildWorkflowStepPlan, WorkflowRunEngine } from './workflowEngine.ts';

describe('WorkflowRunEngine & Step Planning (Workflows A–J)', () => {
  it('builds a valid ordered step plan for Workflow A through J', () => {
    for (const code of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']) {
      const plan = buildWorkflowStepPlan(code);
      assert.equal(plan.code, code);
      assert.ok(plan.steps.length >= 2, `WF-${code} should have at least 2 steps`);
    }
    assert.throws(() => buildWorkflowStepPlan('Z'), /Unknown workflow code/);
  });

  it('steps through a preview run without mutating work_items or nexus_events', () => {
    const db = new CraftDatabase(':memory:');
    const engine = new WorkflowRunEngine(db);

    const beforeItems = db.listWorkItems('ws-studio-zero').length;
    const beforeEvents = db.listNexusEvents('ws-studio-zero', 50).length;

    const run = engine.startRun('ws-studio-zero', 'A', 'preview');
    assert.equal(run.status, 'running');
    assert.equal(run.currentStepIndex, 0);
    assert.equal(run.steps[0].status, 'active');

    let latest = run;
    for (let i = 0; i < run.steps.length; i++) {
      const res = engine.stepRun(run.id);
      latest = res.run;
    }

    assert.equal(latest.status, 'completed');
    assert.equal(db.listWorkItems('ws-studio-zero').length, beforeItems);
    assert.equal(db.listNexusEvents('ws-studio-zero', 50).length, beforeEvents);

    const reset = engine.resetRun(run.id);
    assert.equal(reset.status, 'running');
    assert.equal(reset.currentStepIndex, 0);
    assert.equal(reset.steps[0].status, 'active');
  });

  it('commits real SQLite work items and Nexus pulses during a live run', () => {
    const db = new CraftDatabase(':memory:', createCraftKernel());
    const engine = new WorkflowRunEngine(db);

    const beforeItems = db.listWorkItems('ws-studio-zero').length;
    const beforeEvents = db.listNexusEvents('ws-studio-zero', 100).length;

    const run = engine.startRun('ws-studio-zero', 'B', 'live');
    let latest = run;
    for (let i = 0; i < run.steps.length; i++) {
      const res = engine.stepRun(run.id);
      latest = res.run;
      assert.ok(res.committedEventSummary, 'Live mode should emit a summary per step');
    }

    assert.equal(latest.status, 'completed');
    assert.ok(latest.workItemId, 'Live mode should track the created work item ID');
    assert.equal(db.listWorkItems('ws-studio-zero').length, beforeItems + 1);
    assert.ok(db.listNexusEvents('ws-studio-zero', 100).length > beforeEvents);

    // Verify WF-B executed across operational 99-Bellum Sub-Worlds and committed a live SQLite ledger row in Billing Mint
    const slugs = latest.steps.map((s) => s.worldSlug);
    assert.deepEqual(slugs, [
      'lead-foundry',
      'deal-desk',
      'billing-mint',
      'order-wharf',
      'warehouse-grid',
    ]);
    const billingRows = db.orm.search('bellum.billing_mint', { workspaceId: 'ws-studio-zero' });
    assert.ok(
      billingRows.some((r) => String(r.ref_code) === 'WFB-S3'),
      'WF-B live run must commit a real operational ledger row in bellum.billing_mint'
    );
  });
});
