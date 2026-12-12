import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CraftDatabase } from './db.ts';
import { CraftAiService, validateAgentToolCall } from './aiService.ts';

describe('CraftAiService Security Allowlist & Human-in-the-Loop Execution', () => {
  it('accepts allowlisted tools with valid World slugs and rejects unknown tools or slugs', () => {
    const valid = validateAgentToolCall('create_work_item', {
      destinationSlug: 'mission-yard',
      title: 'Ship Q4 Release Checklist',
      priority: 'urgent',
    });
    assert.equal(valid.toolName, 'create_work_item');
    assert.equal(valid.args.destinationSlug, 'mission-yard');

    assert.throws(
      () => validateAgentToolCall('drop_database', { target: 'all' }),
      /Disallowed agent tool/
    );
    assert.throws(
      () =>
        validateAgentToolCall('create_work_item', {
          destinationSlug: 'non-existent-world',
          title: 'Invalid',
        }),
      /Invalid destinationSlug/
    );
  });

  it('executes an approved pending proposal atomically in SQLite and blocks re-execution', () => {
    const db = new CraftDatabase(':memory:');
    const ai = new CraftAiService(db);

    const beforeCount = db.listWorkItems('ws-studio-zero', 'garage').length;
    const now = new Date().toISOString();
    db.getRawDb()
      .prepare(
        `INSERT INTO agent_proposals
          (id, workspace_id, agent_persona, mission_prompt, tool_name, tool_args_json, rationale, status, execution_result, created_at, decided_at)
         VALUES ('agp-test-1', 'ws-studio-zero', 'Ops Bot', 'Queue build task', 'create_work_item', ?, 'Needed for CI', 'pending', NULL, ?, NULL)`
      )
      .run(
        JSON.stringify({
          destinationSlug: 'garage',
          title: 'Verify Rust & Express Parity',
          kind: 'task',
          priority: 'high',
          assignee: 'Ops Bot',
        }),
        now
      );

    const executed = ai.approveProposal('agp-test-1');
    assert.equal(executed.status, 'executed');
    assert.ok(executed.executionResult?.includes('Created work item'));
    assert.equal(db.listWorkItems('ws-studio-zero', 'garage').length, beforeCount + 1);

    assert.throws(() => ai.approveProposal('agp-test-1'), /already executed/);
  });
});
