import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_DIR = path.join(ROOT, 'apps', 'control-plane');
const PORT = 8099;

/**
 * The Go plane answers what the data plane answers.
 *
 * The gates of the Go plane read the source of the plane and looked for
 * the shape of the fix. So they passed as long as the shape was there —
 * and the answer of the route could have been anything at all.
 *
 * So the plane is started here, and it is asked.
 *
 * The Go plane has no test route that hands out a token — it has OIDC
 * PKCE, and the token of an administrator is signed by the key the
 * plane was given. So the gate signs one itself, the way the plane
 * signs it: HS256 over the same header, with the same key.
 */

const SIGNING_KEY = 'test-signing-key-256bit-verified!!';
const ISSUER = `http://127.0.0.1:${PORT}`;

/** The claims the plane expects of an administrator. */
interface GoClaims {
  iss: string;
  sub: string;
  aud: string;
  jti: string;
  role: string;
  iat: number;
  exp: number;
  scope?: string;
  email?: string;
  name?: string;
}

/** Signs a token the way the Go plane signs it. */
function signToken(claims: GoClaims): string {
  const header = { alg: 'HS256', typ: 'JWT', kid: 'craft-go-control-plane-1' };
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const signingInput = `${encode(header)}.${encode(claims)}`;
  const signature = crypto
    .createHmac('sha256', SIGNING_KEY)
    .update(signingInput)
    .digest('base64url');
  return `${signingInput}.${signature}`;
}

/** The token of an administrator of the plane. */
function adminToken(): string {
  const now = Math.floor(Date.now() / 1000);
  return signToken({
    iss: ISSUER,
    sub: 'usr-mina',
    aud: 'craft-web-os',
    jti: 'jti-admin-probe',
    role: 'Admin',
    iat: now,
    exp: now + 3600,
  });
}

async function waitForServer(child: ChildProcess, port: number): Promise<boolean> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child.exitCode !== null) return false;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      if (response.ok) return true;
    } catch {
      // The server is not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

interface Booted {
  process: ChildProcess;
}

async function bootPlane(): Promise<Booted | null> {
  const child = spawn('go', ['run', './cmd/control-plane'], {
    cwd: GO_DIR,
    env: {
      ...process.env,
      CRAFT_CONTROL_PLANE_PORT: String(PORT),
      OIDC_ISSUER: ISSUER,
      OIDC_SIGNING_KEY: SIGNING_KEY,
      WEBHOOK_SIGNING_SECRET: 'test-webhook-hmac-secret-256bit',
      CRAFT_INGEST_TOKEN: 'test-ingest-bearer-token',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    // The plane is its own group — so killing it kills the binary that
    // "go run" built and started, and not only the go command itself.
    // Otherwise the gate finished its work and the suite waited for a
    // process that nobody was going to stop.
    detached: true,
  });

  const up = await waitForServer(child, PORT);
  if (!up) {
    stopPlane(child);
    return null;
  }
  return { process: child };
}

/** Stops the plane, and everything it started. */
function stopPlane(child: ChildProcess): void {
  try {
    if (child.pid !== undefined) {
      process.kill(-child.pid, 'SIGKILL');
    }
  } catch {
    // The group is already gone.
  }
  child.kill('SIGKILL');
}

async function ask(
  method: string,
  route: string,
  options: { token?: string; body?: unknown } = {}
): Promise<{ status: number; body: Record<string, unknown>; text: string }> {
  const response = await fetch(`http://127.0.0.1:${PORT}${route}`, {
    method,
    headers: {
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      ...(options.body ? { 'content-type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    body = { raw: text };
  }
  return { status: response.status, body, text };
}

test(
  'The Go plane answers what it promises',
  { timeout: 300_000 },
  async (t) => {
    // The plane is built first — so the gate is not slow every time.
    const build = spawnSync('go', ['build', './...'], { cwd: GO_DIR, encoding: 'utf8' });
    assert.equal(build.status, 0, `the plane is built: ${build.stderr.slice(0, 800)}`);

    const booted = await bootPlane();
    assert.ok(booted, 'the plane starts and answers');
    t.after(() => {
      if (booted) stopPlane(booted.process);
    });

    // The routes that are open — the ones a monitor asks.
    const open: Array<{ route: string; fields: string[] }> = [
      { route: '/health', fields: ['status', 'plane', 'runtime'] },
      {
        route: '/api/control-plane/.well-known/openid-configuration',
        fields: ['issuer', 'authorization_endpoint', 'token_endpoint'],
      },
      {
        route: '/api/control-plane/.well-known/jwks.json',
        fields: ['keys'],
      },
    ];

    const wrong: string[] = [];
    for (const probe of open) {
      const response = await ask('GET', probe.route);
      if (response.status !== 200) {
        wrong.push(`GET ${probe.route} -> ${response.status} ${response.text.slice(0, 200)}`);
        continue;
      }
      for (const field of probe.fields) {
        if (!Object.prototype.hasOwnProperty.call(response.body, field)) {
          wrong.push(
            `GET ${probe.route} -> the answer has no "${field}": ${response.text.slice(0, 250)}`
          );
        }
      }
    }

    assert.deepEqual(wrong, [], `every route answers in its shape: ${wrong.join(' | ')}`);
  }
);

test(
  'The Go plane refuses a workspace that is of no workspace',
  { timeout: 300_000 },
  async (t) => {
    const booted = await bootPlane();
    assert.ok(booted, 'the plane starts and answers');
    t.after(() => {
      if (booted) stopPlane(booted.process);
    });

    const token = adminToken();
    const ghost = 'ws-that-is-of-no-workspace';

    // A webhook of a workspace that is of no workspace is refused — with
    // the status the data plane refuses it with, and not with a 200 that
    // says "refused" in the body.
    const registered = await ask('POST', '/api/control-plane/webhooks/endpoints', {
      token,
      body: {
        workspaceId: ghost,
        url: 'https://hooks.example.com/x',
        events: ['brain.task.synced'],
      },
    });

    assert.equal(
      registered.status,
      403,
      `a webhook of a workspace of no workspace is refused: ${registered.text.slice(0, 250)}`
    );
    assert.equal(
      registered.body.code,
      'WORKSPACE_FORBIDDEN',
      'and the refusal says what kind of refusal it is'
    );

    // And a workspace that is there is accepted — so the guard that
    // refuses everything is not a guard.
    const known = await ask('POST', '/api/control-plane/webhooks/endpoints', {
      token,
      body: {
        workspaceId: 'ws-studio-zero',
        url: 'https://hooks.example.com/x',
        events: ['brain.task.synced'],
      },
    });
    assert.ok(
      known.status === 200 || known.status === 201,
      `a webhook of a workspace that is there is accepted: ${known.text.slice(0, 250)}`
    );
  }
);

test(
  'The Go plane and the data plane refuse the same workspaces',
  { timeout: 300_000 },
  async (t) => {
    const booted = await bootPlane();
    assert.ok(booted, 'the plane starts and answers');
    t.after(() => {
      if (booted) stopPlane(booted.process);
    });

    const token = adminToken();
    const ghost = 'ws-that-is-of-no-workspace';

    // The Go plane refuses.
    const goRefusal = await ask('POST', '/api/control-plane/webhooks/endpoints', {
      token,
      body: {
        workspaceId: ghost,
        url: 'https://hooks.example.com/x',
        events: ['brain.task.synced'],
      },
    });
    assert.equal(goRefusal.status, 403, 'the Go plane refuses it');

    // The data plane refuses too — and with the same code.
    const { createCraftFastifyApp } = await import('../../apps/api/src/index.ts');
    const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });
    try {
      await app.ready();

      const planeRefusal = await app.inject({
        method: 'POST',
        url: '/api/control-plane/webhooks/endpoints',
        payload: {
          workspaceId: ghost,
          url: 'https://hooks.example.com/x',
          events: ['brain.task.synced'],
        },
      });

      assert.equal(
        planeRefusal.statusCode,
        403,
        `the data plane refuses it too: ${planeRefusal.body.slice(0, 250)}`
      );

      const planeBody = planeRefusal.json() as { code?: string };
      assert.equal(
        planeBody.code,
        goRefusal.body.code,
        'and both planes refuse it in the same way'
      );
    } finally {
      await app.close();
    }
  }
);
