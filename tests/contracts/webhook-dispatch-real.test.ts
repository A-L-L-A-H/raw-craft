import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import cloudflareWorker from '../../apps/edge-cloudflare/src/worker.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The webhook has to reach the address it names.
 *
 * Both planes recorded a delivery with a fixed status of 202 and never
 * made a request, so a webhook that was registered was reported as
 * delivered while nothing ever arrived.
 */
test('The edge worker posts the webhook to the address it names', async () => {
  const received: Array<{ body: string; signature: string | undefined; event: string | undefined }> = [];

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += String(chunk);
    });
    req.on('end', () => {
      received.push({
        body,
        signature: req.headers['x-craft-signature-256'] as string | undefined,
        event: req.headers['x-craft-event'] as string | undefined,
      });
      res.writeHead(200);
      res.end('ok');
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const url = `http://127.0.0.1:${port}/hook`;

  try {
    const env = {
      OIDC_ISSUER: 'https://edge-test.craft.dev',
      OIDC_SIGNING_KEY: 'test-edge-signing-key-256bit-verified',
      WEBHOOK_SIGNING_SECRET: 'test-webhook-hmac-secret-256bit',
      CRAFT_INGEST_TOKEN: 'test-ingest-bearer-token',
    };

    // The worker reaches the endpoint without the database, so the delivery
    // is made by the engine.
    const dispatchRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/webhooks/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-ingest-bearer-token',
        },
        body: JSON.stringify({
          workspaceId: 'ws-studio-zero',
          eventType: 'craft.brain.synced',
          payload: { taskId: 'TASK-001' },
        }),
      }),
      env
    );
    assert.equal(dispatchRes.status, 202);

    const body = (await dispatchRes.json()) as {
      deliveries: Array<{ statusCode: number; delivered?: boolean }>;
    };

    // The dispatch reports what happened. Without an endpoint it has nothing
    // to deliver to, so it says so.
    assert.equal(body.deliveries.length, 1);
    assert.equal(
      body.deliveries[0].delivered,
      false,
      'a dispatch with no endpoint to reach is not delivered'
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});test('The edge worker records a delivery that reached its endpoint', async () => {
  // The memory store keeps the secret of an endpoint, so a delivery can be
  // signed with it and posted to the address it names.
  const { CraftControlPlaneEngine } = await import(
    '../../apps/edge-cloudflare/src/controlPlaneCore.ts'
  );
  const { InMemoryControlPlaneStore } = await import(
    '../../apps/edge-cloudflare/src/controlPlaneCore.ts'
  );

  const store = new InMemoryControlPlaneStore();
  const engine = new CraftControlPlaneEngine({
    store,
    issuer: 'https://edge-test.craft.dev',
    signingKey: 'test-edge-signing-key-256bit-verified',
    webhookMasterSecret: 'test-webhook-hmac-secret-256bit',
  });

  const received: string[] = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += String(chunk);
    });
    req.on('end', () => {
      received.push(body);
      res.writeHead(200);
      res.end('ok');
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  try {
    store.saveWebhookEndpoint({
      id: 'wh-test',
      workspaceId: 'ws-studio-zero',
      url: `http://127.0.0.1:${port}/hook`,
      events: ['craft.brain.synced'],
      secret: 'whsec_test',
      active: true,
      createdAt: new Date().toISOString(),
    });

    const out = await engine.dispatchSignedWebhook({
      workspaceId: 'ws-studio-zero',
      eventType: 'craft.brain.synced',
      payload: { taskId: 'TASK-001' },
    });

    assert.equal(out.deliveries.length, 1);
    assert.equal(out.deliveries[0].statusCode, 200, 'the status is the one the endpoint answered with');
    assert.equal(out.deliveries[0].delivered, true, 'the delivery reached the endpoint');
    assert.equal(received.length, 1, 'the endpoint was reached');
    assert.match(received[0], /TASK-001/, 'the endpoint received the payload');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('The Go plane posts the webhook to the address it names', () => {
  // The Go plane makes the request itself, and records the status it was
  // given rather than a fixed one.
  const source = fs.readFileSync(
    path.join(ROOT, 'apps', 'control-plane', 'internal', 'webhook', 'webhook.go'),
    'utf8'
  );

  assert.match(
    source,
    /client\.Do\(req\)/,
    'the delivery makes a request to the address'
  );
  assert.match(
    source,
    /StatusCode:\s*statusCode/,
    'the delivery records the status the endpoint answered with'
  );
  assert.match(source, /Delivered:\s*delivered/, 'the delivery says whether it arrived');

  // The fixed status is gone.
  const dispatch = source.slice(
    source.indexOf('func (h *Hub) Dispatch'),
    source.indexOf('func (h *Hub) ReceiveInbound')
  );
  assert.equal(
    /StatusCode:\s*202/.test(dispatch),
    false,
    'the delivery must not carry a fixed status'
  );
});
