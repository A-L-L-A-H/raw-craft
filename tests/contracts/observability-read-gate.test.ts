import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OBSERVABILITY = path.join(ROOT, 'apps', 'api', 'src', 'observability', 'observabilityRoutes.ts');
const PLUGIN_HOST = path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'pluginHost.ts');

/**
 * The spans the server recorded are read by a caller that says who it is.
 *
 * A span carries the attributes of the work it measured — so they may
 * carry the name and the address of the person the work was for. The
 * route asked nobody — so anybody who could reach the server read them:
 * every span of every request the server had handled, and every
 * attribute of it.
 */
test('The spans the server recorded are read by a caller that says who it is', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    // The workspace has an administrator, so a caller that says nothing is
    // nobody.
    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(claim.statusCode, 201, 'the administrator is claimed');

    // A span that carries the address of a person.
    const ingested = await app.inject({
      method: 'POST',
      url: '/api/observability/ingest',
      headers: { 'Content-Type': 'application/json' },
      payload: {
        spans: [
          {
            spanId: 'span-secret',
            traceId: 'trace-secret',
            serviceName: 'craft-api',
            plane: 'plane-data',
            operationName: 'user.secret.read',
            kind: 'server',
            statusCode: 'OK',
            durationMs: 12,
            startTimeIso: '2026-12-17T00:00:00.000Z',
            recordedAt: '2026-12-17T00:00:00.000Z',
            attributes: { 'user.email': 'victim@corp.dev', 'user.ssn': '123-45-6789' },
          },
        ],
      },
    });
    assert.equal(ingested.statusCode, 200, `the span is recorded: ${ingested.body}`);

    // And nobody reads it.
    const anonymous = await app.inject({ method: 'GET', url: '/api/observability/traces' });
    assert.equal(
      anonymous.statusCode,
      401,
      `the spans are not read without a caller: ${anonymous.body.slice(0, 160)}`
    );
    assert.doesNotMatch(
      anonymous.body,
      /victim@corp\.dev|123-45-6789/,
      'and the attributes of the span are not in the answer of an anonymous caller'
    );

    // But a caller that says who it is does.
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'owner@craft.dev', password: 'supersecret1' },
    });
    assert.equal(login.statusCode, 200, `the operator signs in: ${login.body.slice(0, 160)}`);
    const { token } = login.json() as { token: string };

    const authed = await app.inject({
      method: 'GET',
      url: '/api/observability/traces',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(authed.statusCode, 200, 'the caller that says who it is reads the spans');
    assert.ok(
      (authed.json() as { totalSpans: number }).totalSpans > 0,
      'and there are spans to read'
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The gate of a read is the gate of a read.
 *
 * It is the gate of a mutation — but a mutation may be made by the
 * operator of one machine, while a read of the state of the workspace is
 * read by a caller that has to say who it is — the way the Go control
 * plane refuses it.
 */
test('The gate of a read is the gate of a read', () => {
  const host = fs.readFileSync(PLUGIN_HOST, 'utf8');
  const routes = fs.readFileSync(OBSERVABILITY, 'utf8');

  assert.match(
    host,
    /const enforceReadAuth: MutationAuthEnforcer = \(request, reply\): boolean => \{/,
    'the gate of a read is its own thing'
  );
  assert.match(
    host,
    /return \{ resolveRequestRole, enforceWorldRbac, enforceMutationAuth, enforceReadAuth \};/,
    'and it is handed over with the others'
  );
  assert.match(
    routes,
    /if \(!enforceReadAuth\(request, reply\)\) return;/,
    'and the route of the spans holds to it'
  );
});

/**
 * The index of the workspace is read by a caller that says who it is.
 *
 * The index names every package, every route and every world of the
 * workspace — and the refresh rebuilds it and writes it to the disk. So
 * a caller that says nothing could read the index, and could ask for it
 * to be rebuilt as often as they liked.
 */
test('The index of the workspace is read by a caller that says who it is', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(claim.statusCode, 201, 'the administrator is claimed');

    const anonymous = await app.inject({ method: 'GET', url: '/api/inventory/graph' });
    assert.equal(
      anonymous.statusCode,
      401,
      `the index is not read without a caller: ${anonymous.body.slice(0, 160)}`
    );

    // And a caller that says who it is reads it.
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'owner@craft.dev', password: 'supersecret1' },
    });
    const { token } = login.json() as { token: string };

    const authed = await app.inject({
      method: 'GET',
      url: '/api/inventory/graph',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(authed.statusCode, 200, 'the caller that says who it is reads the index');
    assert.ok(
      (authed.json() as { nodes: unknown[] }).nodes.length > 0,
      'and there are nodes in it'
    );
  } finally {
    await app.close();
    db.close();
  }
});
