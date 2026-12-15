import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { CodingAgentOrchestrator } from '../../apps/coding-agent/ts-cli/src/index.ts';
import cloudflareWorker from '../../apps/edge-cloudflare/src/worker.ts';
import { CraftControlPlaneEngine } from '../../apps/edge-cloudflare/src/controlPlaneCore.ts';
import { createSqliteControlPlaneEngine } from '../../apps/api/src/bridge/controlPlaneStore.ts';
import {
  createLocalSqliteD1Adapter,
  HybridEdgeSyncBridge,
  validateSafeEdgeUpstreamUrl,
} from '../../apps/api/src/bridge/edgeSyncBridge.ts';
import {
  LEGACY_SHIM_PATHS,
  runArchitectureBoundaryCheck,
} from '../../tooling/boundary-check.ts';
import { runCraftDoctor } from '../../tooling/craft-doctor.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function pkceS256(verifier: string): string {
  return crypto
    .createHash('sha256')
    .update(verifier)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

test('v1.0 Release Lock: all 17 legacy compatibility shims are deleted and boundary check passes', () => {
  for (const rel of LEGACY_SHIM_PATHS) {
    assert.equal(
      fs.existsSync(path.join(ROOT, rel)),
      false,
      `Legacy shim file should be deleted: ${rel}`
    );
  }
  const boundary = runArchitectureBoundaryCheck(ROOT);
  assert.equal(boundary.ok, true, boundary.errors.join('\n'));
});

test('Coding Agent Eval Arena runs deterministic suite, persists across SQLite reopen, computes scorecard, and replays sessions with 0 drift', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-eval-db-'));
  const dbPath = path.join(tmpDir, 'eval.sqlite');

  try {
    const db1 = new DatabaseSync(dbPath);
    const agent1 = new CodingAgentOrchestrator({ workspaceRoot: ROOT, db: db1 });

    // 1. Run full 5-case deterministic offline evaluation suite
    const run = await agent1.evalArena.runEvaluationSuite({
      mode: 'deterministic',
      label: 'Release Pack v1.0 Baseline',
    });

    assert.equal(run.status, 'passed', JSON.stringify(run.results, null, 2));
    assert.equal(run.totalCases, 5);
    assert.equal(run.passedCases, 5);
    assert.equal(run.overallScorePct, 100);
    assert.equal(run.patchAccuracyPct, 100);
    assert.equal(run.autoVerifyPassRatePct, 100);
    assert.equal(run.totalTokens, 0);

    // 2. Run a deterministic Verifier session and deterministically replay it
    const verifierSession = await agent1.runVerifierPipeline({
      checks: ['brain_verify'],
      pinnedFiles: ['apps/coding-agent/ts-cli/src/policyGuard.ts'],
    });
    const replay = await agent1.evalArena.replaySession(verifierSession.id);
    assert.equal(replay.sourceSessionId, verifierSession.id);
    assert.ok(replay.replayedStepsCount >= 1);
    assert.equal(replay.driftCount, 0, JSON.stringify(replay.steps, null, 2));
    assert.equal(replay.reproducibilityScorePct, 100);

    db1.close();

    // 3. Reopen SQLite file and confirm runs, replays, and scorecard survived
    const db2 = new DatabaseSync(dbPath);
    const agent2 = new CodingAgentOrchestrator({ workspaceRoot: ROOT, db: db2 });
    const persistedRuns = agent2.evalArena.listRuns(10);
    const persistedReplays = agent2.evalArena.listReplays(10);
    const scorecard = agent2.evalArena.getScorecard();

    assert.equal(persistedRuns.length, 1);
    assert.equal(persistedRuns[0].id, run.id);
    assert.equal(persistedReplays.length, 1);
    assert.equal(persistedReplays[0].id, replay.id);

    const detScore = scorecard.find((s) => s.provider === 'deterministic');
    assert.equal(detScore?.runsCount, 1);
    assert.equal(detScore?.avgOverallScorePct, 100);

    db2.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 2 Cloudflare Worker + D1ControlPlaneStore persists OIDC PKCE + revocation, SSRF-guarded webhooks, OTel, and HLC Brain Sync', async () => {
  const memDb = new DatabaseSync(':memory:');
  try {
    const migrationSql = fs.readFileSync(
      path.join(ROOT, 'apps', 'edge-cloudflare', 'migrations', '0001_control_plane.sql'),
      'utf8'
    );
    memDb.exec(migrationSql);

    const kvStore = new Map<string, string>();
    const env = {
      OIDC_ISSUER: 'https://edge-test.craft.dev',
      OIDC_SIGNING_KEY: 'test-edge-signing-key-256bit-verified',
      WEBHOOK_SIGNING_SECRET: 'test-webhook-hmac-secret-256bit',
      CRAFT_INGEST_TOKEN: 'test-ingest-bearer-token',
      CONTROL_PLANE_DB: createLocalSqliteD1Adapter(memDb),
      // The binding is named OIDC_SESSIONS_KV, the way the worker and the
      // wrangler configuration name it. The test used to name it
      // CONTROL_PLANE_KV, which the worker never reads, so the whole path
      // of the revocation through the key-value store was never walked.
      OIDC_SESSIONS_KV: {
        async get(key: string) {
          return kvStore.get(key) ?? null;
        },
        async put(key: string, value: string) {
          kvStore.set(key, value);
        },
        async delete(key: string) {
          kvStore.delete(key);
        },
      },
    };

    // 1. Health reports cloudflare-d1 storage backend
    const healthRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/health'),
      env
    );
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { storageBackend: string; d1Bound: boolean };
    assert.equal(health.storageBackend, 'cloudflare-d1');
    assert.equal(health.d1Bound, true);

    // 2. The authorization of a client needs a caller.
    //
    // The edge worker used to take the identity of the operator from the
    // body of the request, so an anonymous caller could ask for a code that
    // carried a role they chose for themselves.
    const verifier = 'craft-pkce-verifier-99bellum-d1-test';
    const challenge = pkceS256(verifier);
    const authorizeBody = {
      clientId: 'craft-web-os',
      redirectUri: 'http://localhost:3000/auth/callback',
      codeChallenge: challenge,
      codeChallengeMethod: 'S256',
    };

    const anonymousRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/oauth/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...authorizeBody,
          user: {
            id: 'usr-attacker',
            email: 'attacker@craft.dev',
            name: 'Attacker',
            role: 'Admin',
          },
        }),
      }),
      env
    );
    assert.equal(
      anonymousRes.status,
      401,
      'a caller without a token may not authorize a client'
    );

    // The operator signs in first, and the identity of that token is the
    // identity the code carries.
    const operatorToken = new CraftControlPlaneEngine({
      store: new Map() as never,
      issuer: 'https://edge-test.craft.dev',
      signingKey: env.OIDC_SIGNING_KEY,
      webhookMasterSecret: env.WEBHOOK_SIGNING_SECRET,
    }).signJwt({
      iss: 'https://edge-test.craft.dev',
      sub: 'usr-edge-admin',
      aud: 'craft-web-os',
      jti: `at_edge_admin_${Date.now()}`,
      email: 'admin@craft.dev',
      name: 'Edge Admin',
      role: 'Admin',
      scope: 'openid profile craft:role',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    const authRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/oauth/authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${operatorToken}`,
        },
        body: JSON.stringify(authorizeBody),
      }),
      env
    );
    assert.equal(authRes.status, 201);
    const { code } = (await authRes.json()) as { code: string };

    const tokenRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          clientId: 'craft-web-os',
          redirectUri: 'http://localhost:3000/auth/callback',
          codeVerifier: verifier,
        }),
      }),
      env
    );
    assert.equal(tokenRes.status, 200);
    const tokens = (await tokenRes.json()) as { access_token: string };

    const uiRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/oauth/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      }),
      env
    );
    assert.equal(uiRes.status, 200);
    const userinfo = (await uiRes.json()) as { sub: string; role: string };
    assert.equal(userinfo.sub, 'usr-edge-admin');
    assert.equal(userinfo.role, 'Admin');

    // 3. SSRF-guarded webhook endpoint rejects private IP and accepts public HTTPS
    const badWhRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/webhooks/endpoints', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokens.access_token}`,
        },
        body: JSON.stringify({
          workspaceId: 'ws-studio-zero',
          url: 'http://169.254.169.254/latest/meta-data',
          events: ['brain.task.synced'],
        }),
      }),
      env
    );
    assert.equal(badWhRes.status, 400);

    const goodWhRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/webhooks/endpoints', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokens.access_token}`,
        },
        body: JSON.stringify({
          workspaceId: 'ws-studio-zero',
          url: 'https://hooks.craft-ops.example/v1/d1-events',
          events: ['brain.task.synced'],
        }),
      }),
      env
    );
    assert.equal(goodWhRes.status, 201);

    // 4. OTel trace ingestion + DX summary + HLC Brain push/pull on D1
    const traceRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/v1/traces', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokens.access_token}`,
        },
        body: JSON.stringify({
          resourceSpans: [
            {
              resource: {
                attributes: [{ key: 'service.name', value: { stringValue: 'craft-d1-test' } }],
              },
              scopeSpans: [
                {
                  spans: [
                    { name: 'd1.edge.verify', durationMs: 14, status: { code: 'OK' } },
                  ],
                },
              ],
            },
          ],
        }),
      }),
      env
    );
    assert.equal(traceRes.status, 202);

    const brainPushRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/v1/brain/sync/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.CRAFT_INGEST_TOKEN}`,
        },
        body: JSON.stringify({
          tasks: [
            {
              taskId: 'TASK-901',
              title: 'Verify Cloudflare D1 HLC Persistence',
              status: 'done',
              priority: 'P0',
              domain: 'control-plane',
              worldSlug: 'portal-gate',
              owner: 'platform-eng',
              dependsOn: [],
              tags: ['d1', 'edge'],
              contentHash: 'abc123def456',
              // The clock of the task is a clock of the protocol: the
              // milliseconds of the time, a counter of four digits, and
              // the device.
              hlc: '1797079200000#0001@node-a',
              deviceId: 'node-a',
              updatedAt: '2026-12-12T10:00:00.000Z',
            },
          ],
        }),
      }),
      env
    );
    assert.equal(brainPushRes.status, 200);
    const pullRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/v1/brain/sync/pull', {
        headers: { Authorization: `Bearer ${env.CRAFT_INGEST_TOKEN}` },
      }),
      env
    );
    assert.equal(pullRes.status, 200);
    const pullJson = (await pullRes.json()) as { tasks: Array<{ taskId: string }>; count: number };
    assert.equal(pullJson.count, 1);
    assert.equal(pullJson.tasks[0].taskId, 'TASK-901');

    // 5. Token revocation blocks subsequent userinfo access via KV revocation cache
    const revokeRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/oauth/revoke', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      }),
      env
    );
    assert.equal(revokeRes.status, 200);

    // The revocation is written to the key-value store, so a token is
    // refused by a worker that never touches the database for it.
    assert.ok(
      [...kvStore.keys()].some((k) => k.startsWith('revoked:')),
      'the revocation is written to the key-value store'
    );

    const revokedUiRes = await cloudflareWorker.fetch(
      new Request('https://edge-test.craft.dev/oauth/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      }),
      env
    );
    assert.equal(revokedUiRes.status, 401);
  } finally {
    memDb.close();
  }
});

test('HybridEdgeSyncBridge enforces SSRF validation and runs in-process Cloudflare D1 dry-run & local-first sync', async () => {
  // SSRF checks
  assert.equal(validateSafeEdgeUpstreamUrl('https://control-plane.craft.dev').ok, true);
  assert.equal(validateSafeEdgeUpstreamUrl('http://localhost:8787').ok, true);
  assert.equal(validateSafeEdgeUpstreamUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateSafeEdgeUpstreamUrl('https://10.0.0.15/edge').ok, false);
  assert.equal(validateSafeEdgeUpstreamUrl('http://public-insecure.example.com').ok, false);

  const memDb = new DatabaseSync(':memory:');
  try {
    const { store, engine } = createSqliteControlPlaneEngine(memDb);
    const bridge = new HybridEdgeSyncBridge({ db: memDb, store, engine, rootDir: ROOT });

    const status = bridge.getReadinessStatus();
    assert.equal(status.d1MigrationReady, true);
    assert.equal(status.wranglerConfigReady, true);
    assert.ok(status.envChecklist.length >= 6);

    // Run in-process Cloudflare Worker + D1 dry-run
    const dryRun = await bridge.probeOrDryRun({ forceDryRun: true });
    assert.equal(dryRun.entry.ok, true);
    assert.equal(dryRun.entry.mode, 'in-process-d1-dryrun');
    assert.equal(dryRun.health.storageBackend, 'cloudflare-d1');
    assert.ok(dryRun.entry.tasksCount >= 1);

    // Local-first push & pull work cleanly even without remote CRAFT_EDGE_URL
    const pushed = await bridge.pushLocalStateToEdge();
    assert.equal(pushed.entry.ok, true);
    assert.ok(pushed.pushedTasks >= 1);

    const pulled = await bridge.pullDeltasFromEdge();
    assert.equal(pulled.entry.ok, true);
    assert.ok(pulled.tasksCount >= 1);

    // History ledger persists all 3 events
    assert.equal(bridge.listHistory(10).length, 3);
  } finally {
    memDb.close();
  }
});

test('11-pillar Polyglot Monorepo Doctor reports 0 failures for Release Pack v1.0', () => {
  const report = runCraftDoctor({ rootDir: ROOT });
  assert.equal(report.checks.length, 11);
  assert.equal(report.failedCount, 0, JSON.stringify(report.checks, null, 2));
  const zeroShims = report.checks.find((c) => c.id === 'zero-legacy-shims');
  const edgeReady = report.checks.find((c) => c.id === 'edge-control-plane-readiness');
  const sdkUiParity = report.checks.find((c) => c.id === 'client-sdk-ui-parity');
  assert.equal(zeroShims?.status, 'pass');
  assert.equal(sdkUiParity?.status, 'pass');
  assert.ok(edgeReady && edgeReady.status !== 'fail');
});
