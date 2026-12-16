import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import Fastify from 'fastify';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { getContractParitySummary } from '../../packages/contracts/src/index.ts';
import { buildBrainIndex, searchBrainTasks } from '../../packages/brain-engine/src/index.ts';
import { HybridLogicalClock, resolveSyncConflict } from '../../packages/sync-client/src/index.ts';
import { CraftComputeBridge } from '../../packages/compute-bridge/src/index.ts';
import {
  computePkceS256,
  computeWebhookSignature,
  validateSafeWebhookUrl,
} from '../../apps/edge-cloudflare/src/controlPlaneCore.ts';
import { registerControlPlaneRoutes } from '../../apps/api/src/index.ts';
import { runCodingAgentEdgeSync } from '../../apps/coding-agent/ts-cli/src/index.ts';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import { registerKernelRoutes } from '../../apps/api/src/ormRouter.ts';
import { createFullKernelDatabase } from './helpers/pluginHarness.ts';
import { runArchitectureBoundaryCheck } from '../../tooling/boundary-check.ts';

test('Polyglot Gate A: Architecture boundaries, SSOT contracts (99 Worlds), and Rust Cargo Workspace members pass', () => {
  const boundary = runArchitectureBoundaryCheck();
  assert.deepEqual(boundary.errors, []);
  assert.equal(boundary.ok, true);

  const summary = getContractParitySummary();
  assert.equal(summary.totalWorlds, 99);
  assert.equal(summary.primaryWorlds, 27);
  assert.equal(summary.expansionWorlds, 72);
  assert.equal(summary.rbacPoliciesCount, 99);
  assert.equal(summary.workflowsCount, 10);
});

test('Polyglot Gate B: Internal Brain index builds deterministically with zero dependency cycles', () => {
  const { index, graph } = buildBrainIndex(path.resolve(process.cwd(), 'brain'));
  assert.ok(index.stats.totalTasks >= 5);
  assert.equal(graph.cycles.length, 0);
  assert.ok(graph.readyQueue.includes('TASK-005'));

  const oidcMatches = searchBrainTasks(index, { text: 'oidc' });
  assert.ok(oidcMatches.some((t) => t.id === 'TASK-001'));
});

test('Polyglot Gate C: Local-First HLC clock ordering & financial conflict_review invariant', () => {
  const hlc = new HybridLogicalClock('desktop-mac-01');
  const t1 = hlc.tick(1797063000000);
  const t2 = hlc.tick(1797063000000);
  assert.ok(t2 > t1);

  const financialConflict = resolveSyncConflict({
    worldSlug: 'billing-mint',
    currentHlc: t2,
    currentRev: 4,
    incomingHlc: hlc.tick(1797063005000),
    incomingBaseRev: 2,
  });
  assert.equal(financialConflict.outcome, 'conflict_review');

  const standardLww = resolveSyncConflict({
    worldSlug: 'sprint-yard',
    currentHlc: t1,
    currentRev: 2,
    incomingHlc: t2,
    incomingBaseRev: 1,
  });
  assert.equal(standardLww.outcome, 'applied');
});

test('Polyglot Gate D: SSRF guard blocks loopback, private LAN, and cloud metadata webhook URLs', () => {
  assert.equal(validateSafeWebhookUrl('http://127.0.0.1:8080/hook').ok, false);
  assert.equal(validateSafeWebhookUrl('https://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(validateSafeWebhookUrl('https://10.0.0.12/internal').ok, false);
  assert.equal(validateSafeWebhookUrl('https://192.168.1.50/hook').ok, false);
  assert.equal(validateSafeWebhookUrl('https://hooks.example.com/craft/events').ok, true);
});

test('Polyglot Gate E: Live HTTP Control Plane (OIDC PKCE, Webhooks HMAC, OTel DX, Brain Sync, Local-First Sync & Compute Bridge)', async () => {
  // This gate drives the live Control Plane over HTTP, including the local auth
  // plugin, so it runs against the complete add-on kernel with auth enabled.
  const db = createFullKernelDatabase(':memory:');
  const app = Fastify({ logger: false });
  registerKernelRoutes(app, db);
  const cp = registerControlPlaneRoutes(app, db);
  await app.listen({ port: 0, host: '127.0.0.1' });

  try {
    const { port } = app.server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;
    const edgeBase = `${base}/api/control-plane`;

    // 1. OIDC Discovery & JWKS
    const discRes = await fetch(`${edgeBase}/.well-known/openid-configuration`);
    assert.equal(discRes.status, 200);
    const disc = (await discRes.json()) as { code_challenge_methods_supported: string[] };
    assert.ok(disc.code_challenge_methods_supported.includes('S256'));

    const jwksRes = await fetch(`${edgeBase}/.well-known/jwks.json`);
    assert.equal(jwksRes.status, 200);

    // 2. Tampered PKCE verifier must be rejected (400)
    const verifier = crypto.randomBytes(32).toString('hex');
    const authzBad = await fetch(`${edgeBase}/oauth/authorize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: 'craft-coding-agent-tui',
        redirectUri: 'craft://callback',
        codeChallenge: computePkceS256(verifier),
        demoUserId: 'usr-mina',
      }),
    });
    assert.equal(authzBad.status, 201);
    const { code: badCode } = (await authzBad.json()) as { code: string };
    const badExchange = await fetch(`${edgeBase}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: badCode,
        clientId: 'craft-coding-agent-tui',
        redirectUri: 'craft://callback',
        codeVerifier: 'wrong-verifier-value',
      }),
    });
    assert.equal(badExchange.status, 400);

    // 3. Full Coding Agent -> Edge Control Plane cycle (OIDC PKCE + Brain Task Sync + OTLP DX)
    const report = await runCodingAgentEdgeSync({ edgeUrl: edgeBase });
    assert.equal(report.oidcAuthenticated, true);
    assert.ok(report.tasksSynced >= 5);
    assert.equal(report.otelSpansAccepted, 2);
    assert.equal(report.otelMetricsAccepted, 2);

    // The tasks of the brain are the state of the workspace, so the caller
    // has to say who it is — the way the Go control plane asks.
    const adminLogin = db.auth.demoLogin('usr-mina');
    const pullBrainRes = await fetch(`${edgeBase}/v1/brain/sync/pull`, {
      headers: { Authorization: `Bearer ${adminLogin.token}` },
    });
    assert.equal(pullBrainRes.status, 200);
    const pulledBrain = (await pullBrainRes.json()) as { count: number };
    assert.ok(pulledBrain.count >= 5);

    // 4. HMAC-SHA256 Webhook Registration (SSRF blocked, valid accepted, inbound signature verified)
    const engLogin = db.auth.demoLogin('usr-kade');

    const engBlocked = await fetch(`${edgeBase}/webhooks/endpoints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${engLogin.token}`,
      },
      body: JSON.stringify({
        workspaceId: 'ws-studio-zero',
        url: 'https://hooks.example.com/craft',
      }),
    });
    assert.equal(engBlocked.status, 403);

    const ssrfBlocked = await fetch(`${edgeBase}/webhooks/endpoints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminLogin.token}`,
      },
      body: JSON.stringify({
        workspaceId: 'ws-studio-zero',
        url: 'https://169.254.169.254/metadata',
      }),
    });
    assert.equal(ssrfBlocked.status, 400);

    const whOk = await fetch(`${edgeBase}/webhooks/endpoints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminLogin.token}`,
      },
      body: JSON.stringify({
        workspaceId: 'ws-studio-zero',
        url: 'https://hooks.example.com/craft-dx',
        events: ['brain.task.synced'],
      }),
    });
    assert.equal(whOk.status, 201);

    const ts = String(Math.floor(Date.now() / 1000));
    const inboundPayload = JSON.stringify({ event: 'github.push', branch: 'dev' });
    const validSig = computeWebhookSignature(
      cp.controlPlaneEngine.getMasterWebhookSecretForTesting(),
      ts,
      inboundPayload
    );

    const inboundValid = await fetch(`${edgeBase}/webhooks/inbound/github`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Craft-Timestamp': ts,
        'X-Craft-Signature-256': validSig,
        'X-Craft-Event': 'github.push',
      },
      body: inboundPayload,
    });
    assert.equal(inboundValid.status, 200);

    const inboundBad = await fetch(`${edgeBase}/webhooks/inbound/github`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Craft-Timestamp': ts,
        'X-Craft-Signature-256': 'sha256=deadbeef',
      },
      body: inboundPayload,
    });
    assert.equal(inboundBad.status, 401);

    // 5. Local-First HLC Sync Push & Pull + Compute Bridge Double-Entry Reconciliation + Audit Chain
    const hlc = new HybridLogicalClock('desktop-tauri-01');
    const syncPushRes = await fetch(`${base}/api/sync/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminLogin.token}`,
      },
      body: JSON.stringify({
        mutations: [
          {
            mutationId: 'mut-offline-001',
            workspaceId: 'ws-studio-zero',
            model: 'bellum.sprint_yard',
            recordId: 'rec-local-1',
            op: 'upsert',
            values: { title: 'Offline Desktop Sprint Card' },
            hlc: hlc.tick(),
            deviceId: 'desktop-tauri-01',
          },
        ],
      }),
    });
    assert.equal(syncPushRes.status, 200);

    const syncPullRes = await fetch(`${base}/api/sync/pull?workspaceId=ws-studio-zero`, {
      // The changes are the state of the workspace, so the route asks the
      // caller who it is.
      headers: { Authorization: `Bearer ${adminLogin.token}` },
    });
    assert.equal(syncPullRes.status, 200);
    const pulled = (await syncPullRes.json()) as { deltas: Array<{ mutationId: string }> };
    assert.ok(pulled.deltas.some((d) => d.mutationId === 'mut-offline-001'));

    const reconcileRes = await fetch(`${base}/api/compute/reconcile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminLogin.token}`,
      },
      body: JSON.stringify({
        entries: [
          { refCode: 'GL-101', debitCents: 250000, creditCents: 0, currency: 'USD' },
          { refCode: 'GL-102', debitCents: 0, creditCents: 250000, currency: 'USD' },
        ],
      }),
    });
    assert.equal(reconcileRes.status, 200);
    const rec = (await reconcileRes.json()) as { balanced: boolean; varianceCents: string };
    assert.equal(rec.balanced, true);
    assert.equal(rec.varianceCents, '0');

    const auditRes = await fetch(
      `${base}/api/audit/chain?workspaceId=ws-studio-zero`,
      {
        headers: { Authorization: `Bearer ${adminLogin.token}` },
      }
    );
    assert.equal(auditRes.status, 200);
    const auditJson = (await auditRes.json()) as { entries: Array<{ entryHash: string }> };
    assert.ok(auditJson.entries.length >= 2);

    // Direct Compute Bridge unit check
    const bridge = new CraftComputeBridge();
    assert.equal(bridge.getMode(), 'ts-parity-fallback');
  } finally {
    await app.close();
    db.close();
  }
});
