import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SERVER_DIR = path.join(ROOT, 'apps', 'server');
const PORT = 5398;

/**
 * The core server does what the gates that read its source say it does.
 *
 * There were several gates of the core server that read the source of
 * the server and looked for the shape of the fix. So they passed as long
 * as the shape was there — and the behaviour could be anything at all.
 *
 * That is not a small thing. The gate of the workspace of the core server
 * read for the word `refuse_unknown_workspace` — and a server that had
 * the word in it, and refused nothing, passed the gate.
 *
 * So the server is started here, and it is asked. The gates that read
 * the source are still there — they say what the fix looks like — but
 * these say whether it works.
 */

interface Booted {
  process: ChildProcess;
  databasePath: string;
}

function bootServer(): Booted {
  const databasePath = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), 'craft-core-behaviour-')),
    'craft.sqlite'
  );

  const child = spawn(
    'cargo',
    [
      'run',
      '--quiet',
      '-p',
      'craft-server',
      '--bin',
      'craft-cli',
      '--',
      'start',
      '--port',
      String(PORT),
    ],
    {
      cwd: SERVER_DIR,
      env: {
        ...process.env,
        LOCO_ENV: 'development',
        DATABASE_URL: `sqlite://${databasePath}?mode=rwc`,
        RUST_LOG: 'error',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  return { process: child, databasePath };
}

async function waitForServer(child: ChildProcess): Promise<boolean> {
  for (let attempt = 0; attempt < 90; attempt += 1) {
    if (child.exitCode !== null) return false;
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/api/core/health`);
      if (response.ok) return true;
    } catch {
      // The server is not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return false;
}

/** Asks the server something, and gives back the status and the body. */
async function ask(
  method: string,
  route: string,
  body?: unknown
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetch(`http://127.0.0.1:${PORT}${route}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = { raw: text };
  }
  return { status: response.status, body: parsed };
}

/** The workspaces the core server holds. */
const KNOWN_WORKSPACE = 'ws-studio-zero';

test(
  'The core server refuses a workspace that is of no workspace',
  { timeout: 600_000 },
  async (t) => {
    const build = spawnSync('cargo', ['build', '--quiet', '-p', 'craft-server'], {
      cwd: SERVER_DIR,
      encoding: 'utf8',
    });
    assert.equal(build.status, 0, `the server is built: ${build.stderr.slice(0, 800)}`);

    const booted = bootServer();
    t.after(() => {
      booted.process.kill('SIGKILL');
    });

    const up = await waitForServer(booted.process);
    assert.ok(up, 'the server starts and answers');

    // A workspace that is of no workspace is refused — on every route
    // that names a workspace.
    const ghost = 'ws-that-is-of-no-workspace';
    const routes = [
      ['GET', `/api/core/workspaces/${ghost}/settings`],
      ['GET', `/api/core/nexus/events?workspaceId=${ghost}`],
      ['GET', `/api/core/work-items?workspaceId=${ghost}`],
      ['GET', `/api/core/notifications?workspaceId=${ghost}`],
      ['GET', `/api/core/orm/craft.work_item?workspaceId=${ghost}`],
    ];

    const accepted: string[] = [];
    for (const [method, route] of routes) {
      const response = await ask(method, route);
      if (response.status === 200) {
        accepted.push(`${method} ${route} -> 200`);
      }
    }

    assert.deepEqual(
      accepted,
      [],
      `every route that names a workspace refuses one that is of no workspace: ${accepted.join(', ')}`
    );

    // And the refusal says what kind of refusal it is — so a client can
    // tell it apart from a route that is not there.
    const refusal = await ask('GET', `/api/core/workspaces/${ghost}/settings`);
    assert.equal(refusal.status, 403, 'the refusal is a refusal');
    assert.equal(
      refusal.body.code,
      'WORKSPACE_FORBIDDEN',
      'and it says what kind of refusal it is'
    );

    // And a workspace that is there is not refused by mistake — the
    // guard that refuses everything is not a guard.
    const known = await ask('GET', `/api/core/workspaces/${KNOWN_WORKSPACE}/settings`);
    assert.equal(known.status, 200, 'a workspace that is there is answered');
  }
);

/**
 * The body of a request names the workspace it is about.
 *
 * The core server read the workspace of the query alone — so the
 * workspace of a body was thrown away, and the record was written in
 * the workspace of the machine. So a caller that named a workspace in
 * the body had its record written in another workspace.
 *
 * The gate that read the source looked for the word `Some(&body)` — and
 * a server that had the word in it, and threw the body away, passed it.
 */
test(
  'The body of a request names the workspace it is about',
  { timeout: 600_000 },
  async (t) => {
    const booted = bootServer();
    t.after(() => {
      booted.process.kill('SIGKILL');
    });

    const up = await waitForServer(booted.process);
    assert.ok(up, 'the server starts and answers');

    // A workspace that is there, and different from the one of the
    // machine. So a record written with the workspace of the body lands
    // in that workspace, and not in the one of the query.
    const other = 'ws-foundry-nine';

    const written = await ask('POST', '/api/core/orm/craft.work_item', {
      workspaceId: other,
      title: 'A work item of another workspace',
      stage: 'idea',
    });
    assert.equal(written.status, 200, `the work item is written: ${JSON.stringify(written.body)}`);

    // And it is in the workspace of the body.
    const inOther = await ask(
      'GET',
      `/api/core/orm/craft.work_item?workspaceId=${other}`
    );
    const records = (inOther.body.records ?? inOther.body.items ?? []) as Array<
      Record<string, unknown>
    >;
    assert.ok(
      records.some((r) => r.title === 'A work item of another workspace'),
      `the record is in the workspace of the body: ${JSON.stringify(inOther.body).slice(0, 400)}`
    );

    // And it is not in the workspace of the query — because the body is
    // what names the workspace.
    const inDefault = await ask(
      'GET',
      `/api/core/orm/craft.work_item?workspaceId=${KNOWN_WORKSPACE}`
    );
    const defaultRecords = (inDefault.body.records ?? inDefault.body.items ?? []) as Array<
      Record<string, unknown>
    >;
    assert.ok(
      !defaultRecords.some((r) => r.title === 'A work item of another workspace'),
      'and it is not in the workspace of the query'
    );
  }
);

/**
 * The core server says the same as the data plane.
 *
 * A record is read by the data plane in one shape and by the core server
 * in another — so a client that read one and expected the other read
 * nothing, and said nothing.
 *
 * Both planes are given the same kernel here — because the workspace
 * that runs on its own uses the small one, and the contract holds the
 * resolved one, and a difference of models is not a difference of shape.
 *
 * The shape is the shape the model declares — the name of the column of
 * the database. Both planes hold to that, and the gate holds both of
 * them to it.
 */
test(
  'The core server says the same as the data plane',
  { timeout: 600_000 },
  async (t) => {
    const booted = bootServer();
    t.after(() => {
      booted.process.kill('SIGKILL');
    });

    const up = await waitForServer(booted.process);
    assert.ok(up, 'the server starts and answers');

    const response = await ask(
      'GET',
      `/api/core/orm/craft.work_item?workspaceId=${KNOWN_WORKSPACE}`
    );
    assert.equal(response.status, 200, 'the records are read');

    const records = (response.body.records ?? response.body.items ?? []) as Array<
      Record<string, unknown>
    >;
    assert.ok(Array.isArray(records), 'the records are a list');
    assert.ok(records.length > 0, 'and there are records to read');

    // The names of the fields are the names the contract uses — the
    // names of the columns of the database.
    const first = records[0];
    for (const field of ['id', 'title', 'workspace_id']) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(first, field),
        `the record has the field ${field}: ${JSON.stringify(first).slice(0, 300)}`
      );
    }

    // And the data plane holds to the same shape — so a client that read
    // one and expected the other read the same thing.
    const { createCraftFastifyApp } = await import('../../apps/api/src/index.ts');
    const { createCraftKernel } = await import('../../packages/addons/src/index.ts');
    const { app } = await createCraftFastifyApp({
      dbPath: ':memory:',
      serveWeb: false,
      kernel: createCraftKernel(),
    });
    try {
      await app.ready();

      // The same record, read from the data plane.
      const id = String(first.id);
      const dataPlane = await app.inject({
        method: 'GET',
        url: `/api/orm/craft.work_item?workspaceId=${KNOWN_WORKSPACE}`,
      });
      assert.equal(dataPlane.statusCode, 200, 'the data plane answers too');

      const dataPlaneBody = dataPlane.json() as {
        records?: Array<Record<string, unknown>>;
      };
      const dataPlaneRecords = dataPlaneBody.records ?? [];
      assert.ok(
        Array.isArray(dataPlaneRecords) && dataPlaneRecords.length > 0,
        `and it holds records too: ${JSON.stringify(dataPlaneBody).slice(0, 300)}`
      );

      // The same record — the one the core server answered with.
      const dataPlaneRecord = dataPlaneRecords.find((r) => String(r.id) === id);
      assert.ok(
        dataPlaneRecord,
        `and it holds the record the core server answered with: ${id}`
      );

      // The same fields — the same set of names.
      assert.deepEqual(
        Object.keys(first).sort(),
        Object.keys(dataPlaneRecord).sort(),
        'both planes give the same fields'
      );

      // And the same values.
      for (const field of ['id', 'title', 'workspace_id', 'kind', 'status', 'priority']) {
        assert.equal(
          String(first[field] ?? ''),
          String(dataPlaneRecord[field] ?? ''),
          `and the same ${field} for the record they share`
        );
      }
    } finally {
      await app.close();
    }
  }
);
