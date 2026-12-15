import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { CodingAgentOrchestrator } from '../../apps/coding-agent/ts-cli/src/agentRuntime.ts';

/**
 * One row that cannot be read does not take the whole status with it.
 *
 * Every read parsed the column without a guard — so one row that was
 * written half way, or that was written by another version, made the
 * read throw. And the status of the agent is made of those reads — so
 * one corrupt row took the whole status of the agent with it, and not
 * only the row that was corrupt.
 */
test('One row that cannot be read does not take the whole status with it', () => {
  const db = new DatabaseSync(':memory:');
  const runtime = new CodingAgentOrchestrator({ db });

  // A row that was written half way.
  db.prepare(
    "INSERT INTO forge_sessions (id, payload_json, started_at) VALUES ('s-bad', '{not json', 'now')"
  ).run();

  const snapshot = runtime.getStatusSnapshot();

  assert.equal(typeof snapshot, 'object', 'the status was read');
  assert.equal(
    snapshot.recentSessions.length,
    0,
    'and the row that could not be read was left out'
  );
});

/**
 * A row that can be read is still read.
 *
 * The guard must not throw away the rows that are whole — or the store
 * would lose everything the moment one row was corrupt.
 */
test('A row that can be read is still read', () => {
  const db = new DatabaseSync(':memory:');
  const runtime = new CodingAgentOrchestrator({ db });

  runtime.store.saveSession({
    id: 's-good',
    traceId: 'trace-1',
    taskId: null,
    provider: 'gemini',
    model: 'gemini-2.5-pro',
    prompt: 'a prompt',
    pinnedFiles: [],
    mountedSkills: [],
    mode: 'autonomous_llm',
    status: 'completed',
    summary: 'a summary',
    error: null,
    startedAt: new Date().toISOString(),
    endedAt: null,
    turns: [],
    totalTokens: 0,
  } as never);

  assert.ok(
    runtime.store.listSessions(10).some((row) => row.id === 's-good'),
    'the session was written'
  );

  const snapshot = runtime.getStatusSnapshot();
  assert.ok(
    snapshot.recentSessions.some((row: { id: string }) => row.id === 's-good'),
    'and it is in the status'
  );
});
