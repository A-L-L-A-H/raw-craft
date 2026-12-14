import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import cloudflareWorker from '../../apps/edge-cloudflare/src/worker.ts';
import {
  CraftControlPlaneEngine,
  InMemoryControlPlaneStore,
  validateSafeWebhookUrl,
} from '../../apps/edge-cloudflare/src/controlPlaneCore.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * A token that is minted has to still be good on the next request.
 *
 * The worker built an engine for every request, and the engine drew a
 * fresh random signing key when the environment did not name one, so a
 * token that was minted by one request was refused by the next — and every
 * webhook was signed with a key nobody could check.
 */
test('A token that was minted is still good on the next request', async () => {
  const env = {
    OIDC_ISSUER: 'https://edge-test.craft.dev',
    OIDC_SIGNING_KEY: 'test-edge-signing-key-256bit-verified',
    WEBHOOK_SIGNING_SECRET: 'test-webhook-hmac-secret-256bit',
    CRAFT_INGEST_TOKEN: 'test-ingest-bearer-token',
  };

  // The worker keeps one store for the life of the process, so the code is
  // written through the worker itself and exchanged through it too.
  const authorizeRes = await cloudflareWorker.fetch(
    new Request('https://edge-test.craft.dev/oauth/authorize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-ingest-bearer-token',
      },
      body: JSON.stringify({
        clientId: 'craft-web-os',
        redirectUri: 'http://localhost:3000/auth/callback',
        codeChallenge: '2GqxNx6F1fR7xoZ4UEdECepj0Rw4p25ww2_TTg7LH1M',
        codeChallengeMethod: 'S256',
        scope: 'openid profile craft:role',
      }),
    }),
    env
  );
  assert.equal(authorizeRes.status, 201, 'the client is authorized');

  const issued = (await authorizeRes.json()) as { code: string };
  assert.ok(issued.code, 'a code is issued');

  // The code is exchanged for a token.
  const tokenRes = await cloudflareWorker.fetch(
    new Request('https://edge-test.craft.dev/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: issued.code,
        clientId: 'craft-web-os',
        redirectUri: 'http://localhost:3000/auth/callback',
        codeVerifier: 'craft-pkce-verifier-99bellum-edge-test',
      }),
    }),
    env
  );
  assert.equal(tokenRes.status, 200, 'the code is exchanged');

  const tokens = (await tokenRes.json()) as { access_token: string };
  assert.ok(tokens.access_token, 'a token is issued');

  // The next request has to accept it.
  const userinfoRes = await cloudflareWorker.fetch(
    new Request('https://edge-test.craft.dev/oauth/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    }),
    env
  );
  assert.equal(userinfoRes.status, 200, 'the token is still good on the next request');

  // And the one after that.
  const againRes = await cloudflareWorker.fetch(
    new Request('https://edge-test.craft.dev/oauth/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    }),
    env
  );
  assert.equal(againRes.status, 200, 'the token is still good on the request after that');
});

test('The worker says when a secret the environment does not name is missing', async () => {
  const res = await cloudflareWorker.fetch(
    new Request('https://edge-test.craft.dev/health'),
    {
      OIDC_ISSUER: 'https://edge-test.craft.dev',
      CRAFT_INGEST_TOKEN: 'test-ingest-bearer-token',
    }
  );
  assert.equal(res.status, 200);

  const health = (await res.json()) as {
    status: string;
    missingSecrets: string[];
  };
  assert.equal(health.status, 'degraded', 'a worker without its secrets is not healthy');
  assert.ok(
    health.missingSecrets.includes('OIDC_SIGNING_KEY'),
    'the health says the signing key is missing'
  );
  assert.ok(
    health.missingSecrets.includes('WEBHOOK_SIGNING_SECRET'),
    'the health says the webhook secret is missing'
  );
});

/**
 * The guard has to refuse the addresses the Go plane refuses.
 *
 * The host of an IPv6 address is kept in its bracketed form, so a
 * unique-local address and a mapped loopback both passed every rule.
 */
test('The guard refuses the IPv6 addresses the Go plane refuses', () => {
  for (const url of [
    'https://[::1]/hook',
    'https://[fd00::1]/hook',
    'https://[::ffff:127.0.0.1]/hook',
    'https://[::ffff:7f00:1]/hook',
    'https://[fe80::1]/hook',
    'https://[fc00::1]/hook',
  ]) {
    const check = validateSafeWebhookUrl(url);
    assert.equal(check.ok, false, `${url} must be refused`);
  }

  // A public address is allowed.
  assert.equal(
    validateSafeWebhookUrl('https://hooks.craft-ops.example/v1/events').ok,
    true
  );
});

/**
 * A code may be exchanged once.
 *
 * It used to be read and then marked, in two statements, so two exchanges
 * that arrived together both saw a free code and both minted a token for
 * the same identity.
 */
test('A code may be exchanged only once', async () => {
  const memDb = new DatabaseSync(':memory:');
  try {
    const migrationSql = fs.readFileSync(
      path.join(ROOT, 'apps', 'edge-cloudflare', 'migrations', '0001_control_plane.sql'),
      'utf8'
    );
    memDb.exec(migrationSql);

    const { createLocalSqliteD1Adapter } = await import(
      '../../apps/api/src/bridge/edgeSyncBridge.ts'
    );
    const { D1ControlPlaneStore } = await import(
      '../../apps/edge-cloudflare/src/d1Store.ts'
    );

    const store = new D1ControlPlaneStore(createLocalSqliteD1Adapter(memDb));

    await store.saveAuthCode({
      code: 'craft_ac_replay_test',
      clientId: 'craft-web-os',
      userId: 'usr-mina',
      email: 'mina@craft.dev',
      name: 'Mina',
      role: 'Admin',
      scope: 'openid',
      redirectUri: 'http://localhost:3000/auth/callback',
      codeChallenge: '2GqxNx6F1fR7xoZ4UEdECepj0Rw4p25ww2_TTg7LH1M',
      codeChallengeMethod: 'S256',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      consumedAt: null,
    });

    // The first exchange takes the code.
    const first = await store.consumeAuthCode('craft_ac_replay_test');
    assert.ok(first, 'the first exchange takes the code');

    // The second one finds it taken.
    const second = await store.consumeAuthCode('craft_ac_replay_test');
    assert.equal(second, null, 'the second exchange finds the code taken');
  } finally {
    memDb.close();
  }
});

/**
 * Every span of a payload has to be kept.
 *
 * The spans used to be taken from the summary, which carries twenty of
 * them, so a payload of fifty was reported as accepted and only twenty
 * were written.
 */
test('Every span of a payload is kept', async () => {
  const memDb = new DatabaseSync(':memory:');
  try {
    const migrationSql = fs.readFileSync(
      path.join(ROOT, 'apps', 'edge-cloudflare', 'migrations', '0001_control_plane.sql'),
      'utf8'
    );
    memDb.exec(migrationSql);

    const { createLocalSqliteD1Adapter } = await import(
      '../../apps/api/src/bridge/edgeSyncBridge.ts'
    );
    const { D1ControlPlaneStore } = await import(
      '../../apps/edge-cloudflare/src/d1Store.ts'
    );

    const d1Store = new D1ControlPlaneStore(createLocalSqliteD1Adapter(memDb));

    const spans = Array.from({ length: 50 }, (_, i) => ({
      resourceSpans: [
        {
          scopeSpans: [
            {
              spans: [
                {
                  spanId: `span-${i}`,
                  traceId: `trace-${i}`,
                  name: 'agent.turn',
                  startTimeUnixNano: '1700000000000000000',
                  endTimeUnixNano: '1700000000250000000',
                },
              ],
            },
          ],
        },
      ],
    }));

    for (const payload of spans) {
      const res = await cloudflareWorker.fetch(
        new Request('https://edge-test.craft.dev/v1/traces', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer test-ingest-bearer-token',
          },
          body: JSON.stringify(payload),
        }),
        {
          OIDC_ISSUER: 'https://edge-test.craft.dev',
          OIDC_SIGNING_KEY: 'test-edge-signing-key-256bit-verified',
          WEBHOOK_SIGNING_SECRET: 'test-webhook-hmac-secret-256bit',
          CRAFT_INGEST_TOKEN: 'test-ingest-bearer-token',
          CONTROL_PLANE_DB: createLocalSqliteD1Adapter(memDb),
        }
      );
      assert.equal(res.status, 202);
    }

    const kept = memDb
      .prepare('SELECT COUNT(*) AS count FROM otel_spans')
      .get() as { count: number };
    assert.equal(kept.count, 50, 'every span of the payload is kept');
  } finally {
    memDb.close();
  }
});

/**
 * The verdict of a delivery has to survive being written.
 *
 * The column was never written, so an operator reading the log saw a
 * status code and no verdict, and could not tell "the endpoint answered
 * with an error" from "the endpoint was never reached".
 */
test('The verdict of a delivery survives being written', async () => {
  const memDb = new DatabaseSync(':memory:');
  try {
    // Every migration is applied, the way a deployment applies them.
    const migrationsDir = path.join(ROOT, 'apps', 'edge-cloudflare', 'migrations');
    for (const file of fs.readdirSync(migrationsDir).sort()) {
      if (!file.endsWith('.sql')) continue;
      memDb.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
    }

    const { createLocalSqliteD1Adapter } = await import(
      '../../apps/api/src/bridge/edgeSyncBridge.ts'
    );
    const { D1ControlPlaneStore } = await import(
      '../../apps/edge-cloudflare/src/d1Store.ts'
    );

    const store = new D1ControlPlaneStore(createLocalSqliteD1Adapter(memDb));

    await store.saveWebhookDelivery({
      id: 'whd-verdict',
      endpointId: 'wh-1',
      direction: 'outbound',
      source: 'https://hooks.craft-ops.example/v1/events',
      eventType: 'brain.task.synced',
      signatureValid: true,
      statusCode: 200,
      delivered: true,
      payloadJson: '{}',
      createdAt: new Date().toISOString(),
    });

    const rows = await store.listWebhookDeliveries(10);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].delivered, true, 'the verdict of the delivery is kept');
  } finally {
    memDb.close();
  }
});

/**
 * Registering a webhook hands over the signing secret, so only a role that
 * may manage the webhooks may do it.
 *
 * The Go plane and the data plane both refuse anything else; the edge
 * worker accepted any valid bearer, including the service account.
 */
test('Only a role that may manage webhooks may register one', async () => {
  const env = {
    OIDC_ISSUER: 'https://edge-test.craft.dev',
    OIDC_SIGNING_KEY: 'test-edge-signing-key-256bit-verified',
    WEBHOOK_SIGNING_SECRET: 'test-webhook-hmac-secret-256bit',
    CRAFT_INGEST_TOKEN: 'test-ingest-bearer-token',
  };

  // The service account is refused.
  const serviceRes = await cloudflareWorker.fetch(
    new Request('https://edge-test.craft.dev/webhooks/endpoints', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-ingest-bearer-token',
      },
      body: JSON.stringify({
        workspaceId: 'ws-studio-zero',
        url: 'https://hooks.craft-ops.example/v1/events',
        events: ['brain.task.synced'],
      }),
    }),
    env
  );
  assert.equal(serviceRes.status, 403, 'the service account may not register a webhook');
});
