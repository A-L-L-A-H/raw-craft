import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildOpenApi31Document,
  FASTIFY_API_ZOD_CONTRACTS,
  getAllContractedRoutes,
} from '@craft/contracts';
import { CraftOfflineOutbox } from '@craft/sync-client';
import {
  CraftDatabase,
  craftEventBus,
  createCraftFastifyApp,
} from '../../apps/api/src/index.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';

test('Wave 1: Fastify HTTP perimeter headers, correlation ID, bidirectional Zod header, and SQLite WAL pragmas', async () => {
  // Verify WAL journal mode activates on file-backed SQLite databases
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-wal-'));
  const tmpDbPath = path.join(tmpDir, 'wal-test.sqlite');
  const fileDb = new CraftDatabase(tmpDbPath);
  try {
    const modeRow = fileDb.raw.prepare('PRAGMA journal_mode').get() as { journal_mode?: string };
    assert.equal(String(modeRow?.journal_mode ?? '').toLowerCase(), 'wal');
    const busyRow = fileDb.raw.prepare('PRAGMA busy_timeout').get() as { timeout?: number; busy_timeout?: number };
    const timeoutVal = busyRow?.timeout ?? busyRow?.busy_timeout ?? 0;
    assert.ok(timeoutVal >= 5000, `Expected busy_timeout >= 5000, got ${timeoutVal}`);
  } finally {
    fileDb.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    const healthRes = await app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { 'x-request-id': 'req-mega-wave-001' },
    });
    assert.equal(healthRes.statusCode, 200);
    assert.equal(healthRes.headers['x-request-id'], 'req-mega-wave-001');
    assert.equal(healthRes.headers['x-craft-contract-checked'], 'pass');
    assert.ok(
      healthRes.headers['x-content-type-options'] === 'nosniff',
      'Expected Helmet security header x-content-type-options: nosniff'
    );

    const openApiRes = await app.inject({ method: 'GET', url: '/api/openapi.json' });
    assert.equal(openApiRes.statusCode, 200);
    const spec = openApiRes.json() as {
      openapi: string;
      info: { title: string; version: string };
      paths: Record<string, Record<string, unknown>>;
    };
    assert.equal(spec.openapi, '3.1.0');
    assert.ok(spec.info.title.includes('CRAFT'));

    let operationCount = 0;
    for (const methods of Object.values(spec.paths)) {
      operationCount += Object.keys(methods).length;
    }
    // The document holds every route the contract declares.
    //
    // It was made of the Zod registry alone — so the routes that have no
    // schema of their own were not in it: the routes of the ORM, the
    // routes of the workspaces, the endpoints of the compute sidecar and
    // the routes of the core server. So a client that was made from the
    // document could not call them, while the contract says they are
    // there.
    assert.equal(
      operationCount,
      getAllContractedRoutes().length,
      'OpenAPI 3.1.0 operations must match the contracted routes 1-for-1'
    );
    assert.ok(
      operationCount >= Object.keys(FASTIFY_API_ZOD_CONTRACTS).length,
      'and every route the Zod registry holds is in it'
    );

    const directDoc = buildOpenApi31Document();
    assert.equal(directDoc.openapi, '3.1.0');

    const docsRes = await app.inject({ method: 'GET', url: '/api/docs' });
    assert.equal(docsRes.statusCode, 200);
    assert.ok(String(docsRes.headers['content-type']).includes('text/html'));
    assert.ok(docsRes.body.includes('CRAFT OpenAPI 3.1 Contract Explorer'));
  } finally {
    await app.close();
    db.close();
  }
});

test('Wave 3: Single-roundtrip /api/bootstrap, live EventBus mutation broadcast, and CraftOfflineOutbox', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    const bootRes = await app.inject({
      method: 'GET',
      url: '/api/bootstrap?workspaceId=ws-studio-zero',
    });
    assert.equal(bootRes.statusCode, 200);
    const boot = bootRes.json() as {
      workspaceId: string;
      health: { status: string };
      meta: { product: string };
      workspaces: unknown[];
      settings: Record<string, unknown>;
      workItems: unknown[];
      notifications: unknown[];
      nexusEvents: unknown[];
      demoUsers: unknown[];
    };
    assert.equal(boot.workspaceId, 'ws-studio-zero');
    assert.equal(boot.health.status, 'ok');
    assert.equal(boot.meta.product, 'CRAFT');
    assert.ok(Array.isArray(boot.workspaces) && boot.workspaces.length >= 1);
    assert.ok(Array.isArray(boot.workItems));
    assert.ok(Array.isArray(boot.demoUsers) && boot.demoUsers.length >= 1);

    // Subscribe to craftEventBus and verify POST /api/work-items broadcasts work_item:created
    const observedEvents: Array<{ type: string; workspaceId: string }> = [];
    const unsubscribe = craftEventBus.subscribe((evt) => {
      observedEvents.push({ type: evt.type, workspaceId: evt.workspaceId });
    });

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    const { token } = loginRes.json() as { token: string };

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/work-items',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'sprint-yard',
        title: 'Realtime SSE broadcast verification item',
        kind: 'task',
        priority: 'high',
      },
    });
    unsubscribe();
    assert.equal(createRes.statusCode, 201);
    assert.ok(
      observedEvents.some((e) => e.type === 'work_item:created' && e.workspaceId === 'ws-studio-zero'),
      `Expected work_item:created event on craftEventBus, got ${JSON.stringify(observedEvents)}`
    );

    // Offline outbox enqueue + flush + conflict capture
    const outbox = new CraftOfflineOutbox('test-device-mega');
    const mutOk = outbox.createMutation({
      model: 'work_item',
      recordId: 'wi-offline-1',
      workspaceId: 'ws-studio-zero',
      op: 'upsert',
      values: { title: 'Offline queued item' },
    });
    const mutConflict = outbox.createMutation({
      model: 'ledger.journal_entry',
      recordId: 'je-offline-2',
      workspaceId: 'ws-studio-zero',
      op: 'upsert',
      values: { amountCents: 9500 },
    });

    await outbox.enqueue(mutOk);
    await outbox.enqueue(mutConflict);
    assert.equal((await outbox.listPending()).length, 2);

    const flushSummary = await outbox.flush(async (mutations) => ({
      cursorHlc: mutations[mutations.length - 1].hlc,
      results: mutations.map((m) =>
        m.recordId === 'je-offline-2'
          ? {
              mutationId: m.mutationId,
              outcome: 'conflict_review' as const,
              winningHlc: '9999999999999-0001-server',
              reason: 'Financial ledger entry diverged on server.',
            }
          : {
              mutationId: m.mutationId,
              outcome: 'applied' as const,
            }
      ),
    }));

    assert.equal(flushSummary.applied, 1);
    assert.equal(flushSummary.conflicts, 1);
    assert.equal((await outbox.listPending()).length, 0);
    const conflicts = await outbox.listConflicts();
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0].mutation.recordId, 'je-offline-2');
    await outbox.dismissConflict(conflicts[0].id);
    assert.equal((await outbox.listConflicts()).length, 0);
  } finally {
    await app.close();
    db.close();
  }
});

test('Wave 4: Forge Loom Parallel Swarm DAG executes concurrent lanes with SQLite Per-File Lock Guard and Blackboard', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
  });

  try {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    const { token } = loginRes.json() as { token: string };
    const authHeaders = { authorization: `Bearer ${token}` };

    // 1. Clean parallel run across disjoint files
    const cleanRunRes = await app.inject({
      method: 'POST',
      url: '/api/control-plane/agent/swarm/run',
      headers: authHeaders,
      payload: {
        objective: 'Verify parallel execution across disjoint workspaces',
        lanes: [
          {
            id: 'lane-api',
            role: 'coder',
            title: 'API lane',
            targetPaths: ['apps/api/src/routes/dataPlane.ts'],
          },
          {
            id: 'lane-web',
            role: 'coder',
            title: 'Web lane',
            targetPaths: ['apps/web/src/App.tsx'],
          },
        ],
      },
    });
    assert.equal(cleanRunRes.statusCode, 201);
    const cleanPayload = cleanRunRes.json() as {
      run: {
        id: string;
        status: string;
        parallelismFactor: number;
        lockConflictsCount: number;
        nodes: unknown[];
      };
    };
    assert.equal(cleanPayload.run.status, 'completed');
    assert.equal(cleanPayload.run.parallelismFactor, 2);
    assert.equal(cleanPayload.run.lockConflictsCount, 0);
    assert.ok(cleanPayload.run.nodes.length >= 5);

    // 2. Contended parallel run targeting the SAME file triggers SQLite Per-File Lock Guard
    const contendedRunRes = await app.inject({
      method: 'POST',
      url: '/api/control-plane/agent/swarm/run',
      headers: authHeaders,
      payload: {
        objective: 'Test Per-File Lock Guard contention detection',
        lanes: [
          {
            id: 'lane-a',
            role: 'coder',
            title: 'Coder A',
            targetPaths: ['packages/sdk/src/client.ts'],
          },
          {
            id: 'lane-b',
            role: 'coder',
            title: 'Coder B',
            targetPaths: ['packages/sdk/src/client.ts'],
          },
        ],
      },
    });
    assert.equal(contendedRunRes.statusCode, 201);
    const contendedPayload = contendedRunRes.json() as {
      run: {
        id: string;
        status: string;
        lockConflictsCount: number;
      };
    };
    assert.equal(contendedPayload.run.status, 'completed');
    assert.ok(
      contendedPayload.run.lockConflictsCount >= 1,
      'Expected Per-File Lock Guard to flag lock conflict when two parallel lanes claim the same file'
    );

    // Verify all file locks are released after completion and detail endpoint returns blackboard notes
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/control-plane/agent/swarm/${contendedPayload.run.id}`,
    });
    assert.equal(detailRes.statusCode, 200);
    const detail = detailRes.json() as {
      run: { id: string };
      blackboard: Array<{ kind: string; topic: string }>;
      fileLocks: Array<{ status: string }>;
    };
    assert.equal(detail.run.id, contendedPayload.run.id);
    assert.ok(detail.blackboard.some((b) => b.kind === 'lock_conflict'));
    assert.ok(
      detail.fileLocks.every((l) => l.status !== 'locked'),
      'Locks must be cleanly released after Swarm DAG finishes'
    );

    const overviewRes = await app.inject({
      method: 'GET',
      url: '/api/control-plane/agent/swarm',
    });
    assert.equal(overviewRes.statusCode, 200);
    const overview = overviewRes.json() as {
      runs: unknown[];
      activeLocks: unknown[];
      blackboardCount: number;
    };
    assert.ok(overview.runs.length >= 2);
    assert.equal(overview.activeLocks.length, 0);
    assert.ok(overview.blackboardCount >= 4);
  } finally {
    await app.close();
    db.close();
  }
});

test('Wave 5: Hydrated apps/landing, apps/mobile, and polyglot Rust/Go parity artifacts exist and are valid', () => {
  const rootDir = process.cwd();

  const landingHtmlPath = path.join(rootDir, 'apps', 'landing', 'index.html');
  const landingCssPath = path.join(rootDir, 'apps', 'landing', 'styles.css');
  assert.ok(fs.existsSync(landingHtmlPath), 'apps/landing/index.html must exist');
  assert.ok(fs.existsSync(landingCssPath), 'apps/landing/styles.css must exist');
  const landingHtml = fs.readFileSync(landingHtmlPath, 'utf8');
  assert.ok(landingHtml.includes('CRAFT'), 'Landing page must feature CRAFT identity');
  assert.ok(landingHtml.includes('/api/docs'), 'Landing page should link to OpenAPI docs');

  const mobileConfPath = path.join(rootDir, 'apps', 'mobile', 'src-tauri', 'tauri.conf.json');
  const mobileLibPath = path.join(rootDir, 'apps', 'mobile', 'src-tauri', 'src', 'lib.rs');
  assert.ok(fs.existsSync(mobileConfPath), 'apps/mobile Tauri config must exist');
  assert.ok(fs.existsSync(mobileLibPath), 'apps/mobile Rust bridge must exist');
  const mobileConf = JSON.parse(fs.readFileSync(mobileConfPath, 'utf8')) as {
    productName?: string;
    identifier?: string;
  };
  assert.equal(mobileConf.productName, 'CRAFT Mobile');
  assert.ok(String(mobileConf.identifier).startsWith('com.craft.'));

  const rustMeta = fs.readFileSync(
    path.join(rootDir, 'apps', 'server', 'src', 'controllers', 'meta.rs'),
    'utf8'
  );
  assert.ok(rustMeta.includes('3.1.0'), 'Rust meta controller should declare OpenAPI 3.1.0 parity');

  const goRouter = fs.readFileSync(
    path.join(rootDir, 'apps', 'control-plane', 'internal', 'httpapi', 'router.go'),
    'utf8'
  );
  assert.ok(goRouter.includes('X-Request-Id'), 'Go Control Plane should propagate X-Request-Id');
});
