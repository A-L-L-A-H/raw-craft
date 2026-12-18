import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { claimedWorkspace } from './helpers/claimedWorkspace.ts';
import { validateSafeControlPlaneUrl } from '../../apps/api/src/routes/controlPlaneProxy.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';

const ROOT = process.cwd();

test('Zero root src/ directory — all 4 polyglot planes live strictly under apps/', () => {
  assert.equal(
    fs.existsSync(path.join(ROOT, 'src')),
    false,
    'Root /src directory must not exist; all code must be isolated under apps/* and packages/*'
  );

  // 1. Web Plane (Next.js App Router + Vite preview parity)
  const webFiles = [
    'apps/web/package.json',
    'apps/web/next.config.ts',
    'apps/web/tsconfig.json',
    'apps/web/app/layout.tsx',
    'apps/web/app/CraftClientShell.tsx',
    'apps/web/app/[[...slug]]/page.tsx',
    'apps/web/index.html',
    'apps/web/src/main.tsx',
  ];
  for (const rel of webFiles) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing Web Plane file: ${rel}`);
  }

  // 2. Data Plane API (Fastify 5)
  const apiFiles = [
    'apps/api/package.json',
    'apps/api/tsconfig.json',
    'apps/api/src/index.ts',
    'apps/api/src/routes/dataPlane.ts',
    'apps/api/src/routes/controlPlaneProxy.ts',
    'apps/api/src/db.ts',
    'apps/api/src/ormRouter.ts',
  ];
  for (const rel of apiFiles) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing Data Plane API file: ${rel}`);
  }

  // 3. Control Plane (Go 1.23 stdlib microservice)
  const goFiles = [
    'apps/control-plane/go.mod',
    'apps/control-plane/cmd/control-plane/main.go',
    'apps/control-plane/internal/config/config.go',
    'apps/control-plane/internal/oidc/oidc.go',
    'apps/control-plane/internal/webhook/webhook.go',
    'apps/control-plane/internal/telemetry/otel.go',
    'apps/control-plane/internal/brain/hlc_sync.go',
    'apps/control-plane/internal/httpapi/router.go',
  ];
  for (const rel of goFiles) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing Go Control Plane file: ${rel}`);
  }

  const goMod = fs.readFileSync(path.join(ROOT, 'apps/control-plane/go.mod'), 'utf8');
  assert.match(goMod, /module github\.com\/craft-universe\/craft-control-plane/);
  const goRouter = fs.readFileSync(path.join(ROOT, 'apps/control-plane/internal/httpapi/router.go'), 'utf8');
  for (const route of [
    'GET /health',
    '/api/control-plane/.well-known/openid-configuration',
    '/api/control-plane/oauth/token',
    '/api/control-plane/webhooks/endpoints',
    '/api/control-plane/v1/traces',
    '/api/control-plane/v1/brain/sync/push',
  ]) {
    assert.ok(goRouter.includes(route), `Go Control Plane missing route: ${route}`);
  }

  // 4. Core Server & Compute Engine (Rust)
  const rustFiles = [
    'apps/server/Cargo.toml',
    'apps/server/src/app.rs',
    'apps/server/compute-rust/Cargo.toml',
    'apps/server/compute-rust/src/main.rs',
  ];
  for (const rel of rustFiles) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing Rust Core Server file: ${rel}`);
  }
});

test('Fastify 5 Data Plane serves /api/data-plane/health, /api/planes/topology, and /api/health', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
  });

  try {
    const dpHealth = await app.inject({ method: 'GET', url: '/api/data-plane/health' });
    assert.equal(dpHealth.statusCode, 200);
    const dpBody = dpHealth.json() as {
      status: string;
      plane: string;
      runtime: string;
      isolatedWorkspace: string;
    };
    assert.equal(dpBody.status, 'ok');
    assert.equal(dpBody.plane, 'data-plane');
    assert.equal(dpBody.runtime, 'fastify');
    assert.equal(dpBody.isolatedWorkspace, 'apps/api');

    const topo = await app.inject({ method: 'GET', url: '/api/planes/topology' });
    assert.equal(topo.statusCode, 200);
    const topoBody = topo.json() as {
      rootSrcRemoved: boolean;
      planes: {
        web: { workspace: string; nextConfigPresent: boolean; appRouterPresent: boolean };
        apiDataPlane: { workspace: string; status: string };
        controlPlane: { workspace: string; goModulePresent: boolean };
        coreServer: { workspace: string; cargoManifestPresent: boolean };
      };
    };
    assert.equal(topoBody.rootSrcRemoved, true);
    assert.equal(topoBody.planes.web.workspace, 'apps/web');
    assert.equal(topoBody.planes.web.nextConfigPresent, true);
    assert.equal(topoBody.planes.web.appRouterPresent, true);
    assert.equal(topoBody.planes.apiDataPlane.workspace, 'apps/api');
    assert.equal(topoBody.planes.controlPlane.workspace, 'apps/control-plane');
    assert.equal(topoBody.planes.controlPlane.goModulePresent, true);
    assert.equal(topoBody.planes.coreServer.workspace, 'apps/server');
    assert.equal(topoBody.planes.coreServer.cargoManifestPresent, true);

    const legacyHealth = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(legacyHealth.statusCode, 200);
  } finally {
    await app.close();
    db.close();
  }
});

test('Control Plane proxy SSRF guard rejects private metadata IPs and insecure remote URLs', () => {
  // Allowed: localhost dev and public HTTPS remote
  assert.equal(validateSafeControlPlaneUrl('http://localhost:8080').ok, true);
  assert.equal(validateSafeControlPlaneUrl('http://127.0.0.1:8080').ok, true);
  assert.equal(validateSafeControlPlaneUrl('https://control-plane.craft.dev').ok, true);

  // Blocked: .internal, cloud metadata, RFC1918 private IPs, non-HTTPS remote, non-http schemes
  assert.equal(validateSafeControlPlaneUrl('https://control-plane.craft.internal').ok, false);
  assert.equal(validateSafeControlPlaneUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateSafeControlPlaneUrl('https://169.254.169.254').ok, false);
  assert.equal(validateSafeControlPlaneUrl('https://10.0.0.5:8080').ok, false);
  assert.equal(validateSafeControlPlaneUrl('https://192.168.1.25:8080').ok, false);
  assert.equal(validateSafeControlPlaneUrl('http://example.com').ok, false);
  assert.equal(validateSafeControlPlaneUrl('file:///etc/passwd').ok, false);
});

test('Live Fastify route wiring smoke check: all 37 Data Plane, Bridge, Control Plane, and 404 probes respond without 500s', async () => {
  // The workspace has an administrator — so a caller that says nothing
  // is nobody, and the routes that hold the state of the workspace ask
  // who it is.
  const { app, db, auth } = await claimedWorkspace({
    installPlugins: [...CONTRACT_TEST_SERVER_OPTIONS.installPlugins],
    kernel: CONTRACT_TEST_SERVER_OPTIONS.kernel,
  });

  try {
    const okProbes = [
      '/api/data-plane/health',
      '/api/planes/topology',
      '/api/health',
      '/api/meta',
      '/api/auth/demo-users',
      '/api/addons',
      '/api/orm/models',
      '/api/workspaces',
      '/api/work-items',
      '/api/bellum',
      '/api/nexus/events',
      '/api/notifications',
      '/api/workflows/runs',
      '/api/ai/status',
      '/api/ai/sessions',
      '/api/ai/proposals',
      '/api/control-plane/.well-known/openid-configuration',
      '/api/control-plane/.well-known/jwks.json',
      '/api/control-plane/v1/dx/summary',
      '/api/control-plane/v1/brain/status',
      '/api/control-plane/edge/status',
      '/api/control-plane/agent/status',
      '/api/control-plane/agent/pipelines',
      '/api/control-plane/agent/batches',
      '/api/control-plane/agent/evals',
      '/api/control-plane/mcp/servers',
      '/api/control-plane/skills',
      '/api/control-plane/cartridges/catalog',
      '/api/control-plane/policy',
      '/api/control-plane/brain/dag',
      '/api/control-plane/doctor',
      '/api/desktop/harness',
      '/api/sync/pull',
    ];

    for (const url of okProbes) {
      const res = await app.inject({ method: 'GET', url });
      // A route that reads the state of the workspace asks the caller who
      // it is, so a 401 is the right answer for a caller that says
      // nothing — the way the Go control plane answers it.
      assert.ok(
        res.statusCode === 200 || res.statusCode === 401,
        `Expected 200 or 401 on ${url}, got ${res.statusCode}: ${res.body.slice(0, 200)}`
      );
    }

    // Auth-gated & RBAC-gated endpoints must return clean 401/403 (never 500)
    const authMe = await app.inject({ method: 'GET', url: '/api/auth/me' });
    assert.equal(authMe.statusCode, 401);

    const auditChain = await app.inject({ method: 'GET', url: '/api/audit/chain' });
    assert.equal(auditChain.statusCode, 403);

    // Unknown API routes must return structured JSON 404
    const notFound = await app.inject({ method: 'GET', url: '/api/non-existent-route-probe' });
    assert.equal(notFound.statusCode, 404);
    assert.equal((notFound.json() as { error: string }).error, 'Not Found');
  } finally {
    await app.close();
    db.close();
  }
});

test('Zero Express dependency: 100% pure Fastify 5 runtime with no express or @fastify/express anywhere', () => {
  const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const allDeps = {
    ...(rootPkg.dependencies ?? {}),
    ...(rootPkg.devDependencies ?? {}),
  };
  assert.equal('express' in allDeps, false, 'express must be removed from package.json');
  assert.equal('@fastify/express' in allDeps, false, '@fastify/express must be removed from package.json');
  assert.equal('@types/express' in allDeps, false, '@types/express must be removed from package.json');
  assert.ok('fastify' in allDeps, 'fastify must be installed in package.json');

  const apiFiles = [
    'apps/api/src/index.ts',
    'apps/api/src/ormRouter.ts',
    'apps/api/src/bridge/controlPlaneRouter.ts',
    'apps/api/src/routes/controlPlaneProxy.ts',
  ];
  for (const rel of apiFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(
      /from\s+['"](?:express|@fastify\/express)['"]/.test(src),
      false,
      `${rel} must not import express or @fastify/express`
    );
  }
});

