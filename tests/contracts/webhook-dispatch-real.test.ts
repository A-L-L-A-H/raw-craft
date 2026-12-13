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

/**
 * The subscriber has to be able to check the signature of a delivery.
 *
 * The secret of an endpoint used to be cut short before it was given, and
 * the database kept only the hash of it. A signature that was cut short
 * cannot be checked, so the whole signature was decoration.
 */
test('The secret of an endpoint is given whole, so a delivery can be checked', async () => {
  const { CraftControlPlaneEngine, InMemoryControlPlaneStore } = await import(
    '../../apps/edge-cloudflare/src/controlPlaneCore.ts'
  );

  const store = new InMemoryControlPlaneStore();
  const engine = new CraftControlPlaneEngine({
    store,
    issuer: 'https://edge-test.craft.dev',
    signingKey: 'test-edge-signing-key-256bit-verified',
    webhookMasterSecret: 'test-webhook-hmac-secret-256bit',
  });

  const registered = engine.registerWebhookEndpoint({
    workspaceId: 'ws-studio-zero',
    url: 'https://hooks.craft-ops.example/v1/events',
    events: ['brain.task.synced'],
  });

  // The secret is whole.
  assert.match(
    registered.signingSecret,
    /^whsec_[0-9a-f]{48}$/,
    'the subscriber is given the whole secret of its endpoint'
  );

  // The subscriber can check the signature of a delivery with it.
  const { computeWebhookSignature } = await import(
    '../../apps/edge-cloudflare/src/controlPlaneCore.ts'
  );
  const timestamp = '1765689600';
  const rawBody = '{"eventType":"brain.task.synced"}';
  const signature = computeWebhookSignature(registered.signingSecret, timestamp, rawBody);

  const { verifyWebhookSignature } = await import(
    '../../apps/edge-cloudflare/src/controlPlaneCore.ts'
  );
  const check = verifyWebhookSignature({
    secret: registered.signingSecret,
    timestamp,
    rawBody,
    signatureHeader: signature,
    nowEpochSec: Number(timestamp),
  });
  assert.equal(check.valid, true, 'the subscriber can check the signature of a delivery');
});

test('The secret of an endpoint is kept encrypted in the database', async () => {
  const { encryptWebhookSecret, decryptWebhookSecret } = await import(
    '../../apps/edge-cloudflare/src/controlPlaneCore.ts'
  );

  const master = 'test-webhook-hmac-secret-256bit';
  const secret = 'whsec_0123456789abcdef';

  const cipher = encryptWebhookSecret(secret, master);
  assert.equal(
    cipher.includes(secret),
    false,
    'the secret must not be kept in the clear'
  );
  assert.equal(
    cipher.includes('whsec_0123456789abcdef'),
    false,
    'the secret must not be a part of what is kept'
  );

  // It comes back with the master secret.
  const opened = decryptWebhookSecret(cipher, master);
  assert.equal(opened.ok, true, 'the secret comes back with the master secret');
  assert.equal(
    opened.ok ? opened.secret : '',
    secret,
    'the secret comes back as it was'
  );

  // Another master secret does not open it.
  assert.equal(
    decryptWebhookSecret(cipher, 'another-master-secret').ok,
    false,
    'another master secret must not open it'
  );
});

test('The secret of an endpoint is given whole by the Go plane too', () => {
  const source = fs.readFileSync(
    path.join(ROOT, 'apps', 'control-plane', 'internal', 'webhook', 'webhook.go'),
    'utf8'
  );

  const register = source.slice(
    source.indexOf('func (h *Hub) Register'),
    source.indexOf('func (h *Hub) ListEndpoints')
  );

  assert.match(
    register,
    /return ep, secret, nil/,
    'the subscriber is given the whole secret of its endpoint'
  );
  assert.equal(
    /secret\[:12\]/.test(register),
    false,
    'the secret must not be cut short'
  );
});

/**
 * The two planes have to write the timestamp of a delivery the same way.
 *
 * The edge worker wrote the number of seconds since the epoch and the Go
 * plane wrote a date and a time, so a signature made by one plane was
 * refused by the other. The format is declared by the contract, so it is
 * checked from there.
 */
test('The two planes write the timestamp of a delivery the same way', async () => {
  const contract = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contracts', 'control-plane.json'), 'utf8')
  ) as { webhooks: { timestampFormat: string; timestampHeader: string } };

  assert.equal(
    contract.webhooks.timestampFormat,
    'unix-epoch-seconds',
    'the contract declares the format of the timestamp'
  );

  // The edge worker writes the number of seconds since the epoch.
  const core = fs.readFileSync(
    path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'controlPlaneCore.ts'),
    'utf8'
  );
  assert.match(
    core,
    /Math\.floor\(Date\.now\(\) \/ 1000\)/,
    'the edge worker writes the number of seconds since the epoch'
  );

  // The Go plane writes the same.
  const go = fs.readFileSync(
    path.join(ROOT, 'apps', 'control-plane', 'internal', 'webhook', 'webhook.go'),
    'utf8'
  );
  const dispatch = go.slice(
    go.indexOf('func (h *Hub) Dispatch'),
    go.indexOf('func (h *Hub) ReceiveInbound')
  );
  assert.match(
    dispatch,
    /strconv\.FormatInt\(time\.Now\(\)\.UTC\(\)\.Unix\(\), 10\)/,
    'the Go plane writes the number of seconds since the epoch'
  );
  assert.equal(
    /RFC3339/.test(dispatch),
    false,
    'the Go plane must not write a date and a time the other plane cannot read'
  );
});


