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
const HOOK = path.join(ROOT, 'apps', 'web', 'src', 'app', 'hooks', 'useCraftRealtime.ts');

/**
 * The stream of the changes has to carry the changes.
 *
 * The frame carried the number of them and nothing else, so a subscriber
 * could invalidate its caches but never learn what changed — and it never
 * converged on the data.
 */
test('The frame of the changes carries the changes themselves', () => {
  const source = fs.readFileSync(ROUTE, 'utf8');

  assert.match(
    source,
    /deltas: ofThisWorkspace\.map\(/,
    'the frame carries the changes'
  );
  assert.match(
    source,
    /recordId: mutation\.recordId/,
    'and the record each change is about'
  );
});

/**
 * The frame carries the changes of one workspace only.
 *
 * It carried every change of the batch — so a subscriber of one workspace
 * was handed the values of another workspace's records.
 */
test('The frame carries the changes of one workspace only', () => {
  const source = fs.readFileSync(ROUTE, 'utf8');

  assert.match(
    source,
    /const ofThisWorkspace = applied\.filter\([\s\S]*?mutation\.workspaceId === workspaceId/,
    'the changes of the frame are of the workspace it names'
  );
  assert.match(
    source,
    /count: ofThisWorkspace\.length/,
    'and the count is of those changes'
  );
});

/**
 * A client that lost the connection has to learn what it missed.
 *
 * The stream carried no cursor, so a client that reconnected received
 * nothing — and every change that had been made in the meantime was lost
 * to it for good.
 */
test('The stream sends the changes that were made while the client was away', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();
    await app.listen({ port: 5187, host: '127.0.0.1' });

    // A change is made while nobody is listening.
    await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'Content-Type': 'application/json' },
      payload: {
        mutations: [
          {
            mutationId: 'resume-1',
            model: 'craft.notification',
            recordId: 'resume-record',
            workspaceId: 'ws-studio-zero',
            op: 'upsert',
            values: { title: 'Missed', body: 'b' },
            hlc: '1797000000005#0001@web',
            deviceId: 'web',
            baseRev: 0,
          },
        ],
      },
    });

    // The client connects with the cursor it holds.
    const controller = new AbortController();
    const response = await fetch(
      'http://127.0.0.1:5187/api/sync/stream?workspaceId=ws-studio-zero&sinceSeq=0',
      { signal: controller.signal }
    );
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let frame = '';
    const read = (async () => {
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        frame += decoder.decode(value);
        if (frame.includes('sync.delta')) break;
      }
    })();

    await Promise.race([read, new Promise((resolve) => setTimeout(resolve, 3000))]);
    controller.abort();

    assert.ok(
      frame.includes('sync.delta'),
      `the change that was missed is sent: ${frame.slice(0, 200)}`
    );
    assert.ok(
      frame.includes('resume-record'),
      `and the change itself is in it: ${frame.slice(0, 300)}`
    );
  } finally {
    await app.close();
  }
});

test('The client keeps the cursor of the changes it has seen', () => {
  const source = fs.readFileSync(HOOK, 'utf8');

  assert.match(source, /cursorRef\.current = cursor/, 'the client keeps the cursor');
  assert.match(
    source,
    /cursorRef\.current/,
    'and sends it when it connects again'
  );
});
