import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  AGENT_STREAM_EVENT_NAMES,
  STREAM_OPEN_EVENT_NAME,
  SYNC_STREAM_EVENT_NAMES,
  normalizeAgentStreamEvent,
} from '@craft/sdk';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const API_SRC = path.join(ROOT, 'apps', 'api', 'src');

/**
 * Every event the server names has to reach the browser.
 *
 * A browser hands a frame only to a listener registered under the name the
 * server wrote, so a name the client does not listen for is a frame that
 * never arrives. The client listened for one name out of the seven the
 * server wrote, and the live activity strip never showed a session.
 */
test('Every event the server names is one the client listens for', () => {
  const sources = [
    path.join(API_SRC, 'bridge', 'controlPlaneRouter.ts'),
    path.join(API_SRC, 'bridge', 'routes', 'syncComputeRoutes.ts'),
    path.join(API_SRC, 'bridge', 'routes', 'oidcWebhooksEdgeRoutes.ts'),
  ];

  const serverNames = new Set<string>();
  for (const source of sources) {
    const text = fs.readFileSync(source, 'utf8');
    for (const match of text.matchAll(/broadcastSse\(\s*'([a-z0-9._-]+)'/g)) {
      serverNames.add(match[1]);
    }
    // A frame that is written directly rather than through the helper.
    for (const match of text.matchAll(/`event: ([a-z0-9._-]+)\\n/g)) {
      serverNames.add(match[1]);
    }
  }

  assert.ok(
    serverNames.size >= 5,
    `the server names several events, found ${serverNames.size}`
  );

  // The names the client listens for.
  const listened = new Set<string>([...AGENT_STREAM_EVENT_NAMES, ...SYNC_STREAM_EVENT_NAMES]);

  for (const name of serverNames) {
    // The frame that opens the stream is not an event of its own.
    if (name === STREAM_OPEN_EVENT_NAME) continue;
    assert.ok(
      listened.has(name),
      `the server names '${name}' but the client does not listen for it`
    );
  }
});

test('The client listens for names the server does not write', () => {
  const sources = [
    path.join(API_SRC, 'bridge', 'controlPlaneRouter.ts'),
    path.join(API_SRC, 'bridge', 'routes', 'syncComputeRoutes.ts'),
    path.join(API_SRC, 'bridge', 'routes', 'oidcWebhooksEdgeRoutes.ts'),
  ];

  const serverNames = new Set<string>();
  for (const source of sources) {
    const text = fs.readFileSync(source, 'utf8');
    for (const match of text.matchAll(/broadcastSse\(\s*'([a-z0-9._-]+)'/g)) {
      serverNames.add(match[1]);
    }
    for (const match of text.matchAll(/`event: ([a-z0-9._-]+)\\n/g)) {
      serverNames.add(match[1]);
    }
  }

  for (const name of AGENT_STREAM_EVENT_NAMES) {
    assert.ok(
      serverNames.has(name),
      `the client listens for '${name}' but the server never writes it`
    );
  }
});

test('The sync stream carries the deltas the server writes', () => {
  // The sync stream names every frame it writes, and the client listened for
  // none of them, so the stream carried nothing at all.
  assert.ok(
    SYNC_STREAM_EVENT_NAMES.includes('sync.delta'),
    'the sync stream listens for the deltas the server writes'
  );

  const source = fs.readFileSync(
    path.join(API_SRC, 'bridge', 'routes', 'syncComputeRoutes.ts'),
    'utf8'
  );
  assert.match(
    source,
    /broadcastSse\(\s*'sync\.delta'/,
    'the server writes the delta the client now listens for'
  );

  // The frame names the workspace it happened in, so a subscriber of
  // another workspace is not told about it.
  assert.match(
    source,
    /workspaceId\s*\}/,
    'the frame names the workspace of the change'
  );
});

test('A frame is normalised into the shape the interface reads', () => {
  // A session frame names the session and its status, not a type.
  const sessionEvent = normalizeAgentStreamEvent('agent.session', {
    id: 'session-123',
    status: 'running',
  });
  assert.equal(sessionEvent.type, 'session.status');
  assert.equal(sessionEvent.sessionId, 'session-123');
  assert.ok(sessionEvent.timestamp, 'the frame says when it happened');
  assert.deepEqual(sessionEvent.data, { id: 'session-123', status: 'running' });

  // A forge frame already names its type, so it is taken as it is.
  const forgeEvent = normalizeAgentStreamEvent('forge.event', {
    type: 'patch.staged',
    sessionId: 'session-9',
    timestamp: '2026-12-13T00:00:00.000Z',
    data: { patchId: 'patch-1' },
  });
  assert.equal(forgeEvent.type, 'patch.staged');
  assert.equal(forgeEvent.sessionId, 'session-9');
  assert.equal(forgeEvent.timestamp, '2026-12-13T00:00:00.000Z');

  // A frame of any other kind keeps its payload and names itself.
  const brainEvent = normalizeAgentStreamEvent('brain.synced', { taskId: 'TASK-001' });
  assert.equal(brainEvent.type, 'brain.synced');
  assert.deepEqual(brainEvent.data, { taskId: 'TASK-001' });
});
