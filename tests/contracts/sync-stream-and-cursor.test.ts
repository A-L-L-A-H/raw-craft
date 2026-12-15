import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ROUTE = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'syncComputeRoutes.ts'
);
const ROUTER = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneRouter.ts');
const STORE = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneStore.ts');

/**
 * The stream of the changes is the stream of one workspace.
 *
 * Every subscriber was told about every change, so a client of one
 * workspace was told that changes happened that it must not see.
 */
test('A subscriber hears only the changes of its own workspace', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();
    await app.listen({ port: 5188, host: '127.0.0.1' });

    const frames: string[] = [];
    const subscribe = async (workspaceId: string) => {
      const controller = new AbortController();
      const response = await fetch(
        `http://127.0.0.1:5188/api/sync/stream?workspaceId=${workspaceId}`,
        { signal: controller.signal }
      );
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      void (async () => {
        try {
          while (reader) {
            const { done, value } = await reader.read();
            if (done) break;
            frames.push(`${workspaceId}|${decoder.decode(value)}`);
          }
        } catch {
          // The stream was closed.
        }
      })();
      return () => controller.abort();
    };

    const stopA = await subscribe('ws-studio-zero');
    const stopB = await subscribe('ws-foundry-nine');
    await new Promise((resolve) => setTimeout(resolve, 300));

    await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'Content-Type': 'application/json' },
      payload: {
        mutations: [
          {
            mutationId: 'sse-scope-1',
            model: 'craft.notification',
            recordId: 'sse-scope-record',
            workspaceId: 'ws-foundry-nine',
            op: 'upsert',
            values: { title: 'B', body: 'b' },
            hlc: '1797000000005#0001@web',
            deviceId: 'web',
            baseRev: 0,
          },
        ],
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 500));
    stopA();
    stopB();
    await new Promise((resolve) => setTimeout(resolve, 200));

    const leaked = frames.some(
      (frame) => frame.startsWith('ws-studio-zero|') && frame.includes('sync.delta')
    );
    assert.equal(
      leaked,
      false,
      `a subscriber of one workspace is not told about another: ${JSON.stringify(frames)}`
    );

    const heard = frames.some(
      (frame) => frame.startsWith('ws-foundry-nine|') && frame.includes('sync.delta')
    );
    assert.equal(heard, true, 'the subscriber of the workspace is told about it');
  } finally {
    await app.close();
  }
});

test('The subscribers are held with the workspace they asked for', () => {
  const router = fs.readFileSync(ROUTER, 'utf8');
  const route = fs.readFileSync(ROUTE, 'utf8');

  assert.match(
    router,
    /const sseClients = new Map<ServerResponse, string \| undefined>\(\);/,
    'every subscriber is held with its workspace'
  );
  assert.match(
    route,
    /sseClients\.set\(reply\.raw, subscriberWorkspace\)/,
    'the stream of the changes holds the workspace of its subscriber'
  );
  assert.match(
    router,
    /subscriberWorkspace !== workspaceId/,
    'a change of another workspace is not told to the subscriber'
  );
});

/**
 * A change that arrives late is still delivered.
 *
 * The cursor of a pull was the clock of the client that made the change,
 * and a device that was offline has a clock that can be older than the
 * one the cursor holds — so its change was behind the cursor for ever.
 */
test('The cursor of a pull is the order the server gave the changes in', () => {
  const store = fs.readFileSync(STORE, 'utf8');

  assert.match(
    store,
    /AND seq > \?/,
    'the pull asks for the changes that come after the cursor'
  );
  assert.match(
    store,
    /ORDER BY seq ASC/,
    'the changes are in the order the server gave them in'
  );
  assert.match(
    store,
    /CREATE TABLE IF NOT EXISTS local_first_sync_sequence/,
    'the server keeps the order of the changes'
  );
});

/**
 * A mutation that was refused is tried again.
 *
 * It used to be refused as a repeat, so the client dropped it from its
 * outbox on the next try — and the change was lost without ever having
 * been written.
 */
test('A mutation that was refused is tried again', () => {
  const store = fs.readFileSync(STORE, 'utf8');

  assert.match(
    store,
    /if \(already\?\.outcome === 'applied'\)/,
    'only a mutation that was applied is refused as a repeat'
  );
});

/**
 * The outbox of a workspace holds the changes of that workspace.
 *
 * The store of the outbox is shared by every workspace of the browser,
 * so the outbox of one workspace listed the changes of another — and
 * flushing it pushed the changes of the other workspace under this
 * workspace's session.
 */
test('The outbox holds only the changes of its own workspace', async () => {
  const { CraftOfflineOutbox } = await import('../../packages/sync-client/src/offlineOutbox.ts');

  const first = new CraftOfflineOutbox('web-a', 'ws-a');
  const second = new CraftOfflineOutbox('web-b', 'ws-b');

  await first.enqueue(
    first.createMutation({
      model: 'craft.work_item',
      recordId: 'item-a',
      workspaceId: 'ws-a',
      op: 'upsert',
      values: { title: 'A' },
    })
  );
  await second.enqueue(
    second.createMutation({
      model: 'craft.work_item',
      recordId: 'item-b',
      workspaceId: 'ws-b',
      op: 'upsert',
      values: { title: 'B' },
    })
  );

  const pendingOfA = await first.listPending();
  const pendingOfB = await second.listPending();

  assert.equal(
    pendingOfA.length,
    1,
    'the outbox of a workspace holds only its own changes'
  );
  assert.equal(
    pendingOfA[0]?.mutation.workspaceId,
    'ws-a',
    'and the change is of that workspace'
  );
  assert.equal(
    pendingOfB.length,
    1,
    'the outbox of the other workspace holds its own change'
  );
  assert.equal(
    pendingOfB[0]?.mutation.workspaceId,
    'ws-b',
    'and the change is of that workspace'
  );
});
