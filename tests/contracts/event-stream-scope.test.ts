import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const BUS = path.join(ROOT, 'apps', 'api', 'src', 'realtime', 'eventBus.ts');
const ROUTE = path.join(ROOT, 'apps', 'api', 'src', 'routes', 'dataPlane.ts');

/**
 * The events of a workspace are the events of that workspace.
 *
 * The stream was filtered, but the events that were sent when it opened
 * were not — so a subscriber of one workspace saw the events of another,
 * and with them the summary of what happened in it.
 */
test('The events that are sent when the stream opens are of its workspace', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();
    await app.listen({ port: 5184, host: '127.0.0.1' });

    // Something happens in another workspace.
    await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'Content-Type': 'application/json' },
      payload: {
        mutations: [
          {
            mutationId: 'recent-scope-1',
            model: 'craft.notification',
            recordId: 'recent-scope-record',
            workspaceId: 'ws-foundry-nine',
            op: 'upsert',
            values: { title: 'Of another workspace', body: 'b' },
            hlc: '1797000000005#0001@web',
            deviceId: 'web',
            baseRev: 0,
          },
        ],
      },
    });

    const controller = new AbortController();
    const response = await fetch(
      'http://127.0.0.1:5184/api/events/stream?workspaceId=ws-studio-zero',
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
        if (frame.split('\n\n').length > 2) break;
      }
    })();
    // The first frame is the one that matters — it carries the events that
    // were published lately.
    await Promise.race([
      read,
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
    controller.abort();

    assert.equal(
      frame.includes('ws-foundry-nine'),
      false,
      `the events of another workspace are not sent: ${frame.slice(0, 300)}`
    );
  } finally {
    await app.close();
  }
});

test('The bus reads the recent events of one workspace', () => {
  const bus = fs.readFileSync(BUS, 'utf8');
  const route = fs.readFileSync(ROUTE, 'utf8');

  assert.match(
    bus,
    /getRecent\(limit = 20, workspaceId\?: string\)/,
    'the bus reads the events of one workspace'
  );
  assert.match(
    route,
    /getRecent\(10, workspaceFilter\)/,
    'the stream sends the events of the workspace it was asked for'
  );
});
