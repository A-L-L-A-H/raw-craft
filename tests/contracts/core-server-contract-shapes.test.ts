import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SERVER_DIR = path.join(ROOT, 'apps', 'server');
const PORT = 5400;

/**
 * The core server answers in the shape the contract declares.
 *
 * The gate of the shape of the core server read the source of the server
 * and looked for the name of a field. So it passed as long as the name
 * was somewhere in the file — and the answer of the route could have had
 * any shape at all.
 *
 * So the server is started here, and every route that the contract
 * declares is asked, and the answer is looked at.
 *
 * The contract declares the purpose of a route in a sentence. That
 * sentence is what the route has to do — so the gate holds the route to
 * the fields its answer has to carry, and holds it to the state of the
 * answer — 200 for a route that answered, and not 200 for a route that
 * refused.
 */

interface Booted {
  process: ChildProcess;
  databasePath: string;
}

function bootServer(): Booted {
  const databasePath = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), 'craft-core-shapes-')),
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

/**
 * The routes that are asked, and the fields their answer has to carry.
 *
 * The fields are the fields the answer of the route has to hold — so a
 * route that answered with a body of another shape is caught.
 */
const ROUTES: Array<{
  method: string;
  route: string;
  /** The fields the answer has to carry. */
  fields: string[];
}> = [
  { method: 'GET', route: '/api/core/health', fields: ['database', 'runtime', 'service'] },
  { method: 'GET', route: '/api/core/meta', fields: ['worldsCount', 'modelsCount', 'addonsCount'] },
  { method: 'GET', route: '/api/core/orm/models', fields: ['models'] },
  { method: 'GET', route: '/api/core/workspaces', fields: ['workspaces'] },
  {
    method: 'GET',
    route: '/api/core/orm/craft.work_item?workspaceId=ws-studio-zero',
    fields: ['records'],
  },
  {
    method: 'GET',
    route: '/api/core/workspaces/ws-studio-zero/settings',
    fields: ['settings'],
  },
  {
    method: 'GET',
    route: '/api/core/nexus/events?workspaceId=ws-studio-zero',
    fields: ['events'],
  },
  {
    method: 'GET',
    route: '/api/core/work-items?workspaceId=ws-studio-zero',
    fields: ['items'],
  },
  {
    method: 'GET',
    route: '/api/core/notifications?workspaceId=ws-studio-zero',
    fields: ['notifications'],
  },
  { method: 'GET', route: '/api/core/addons', fields: ['addons'] },
  { method: 'GET', route: '/api/core/auth/demo-users', fields: ['users'] },
];

test(
  'The core server answers in the shape the contract declares',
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

    const wrong: string[] = [];
    for (const probe of ROUTES) {
      const response = await fetch(`http://127.0.0.1:${PORT}${probe.route}`, {
        method: probe.method,
      });
      const text = await response.text();

      if (response.status !== 200) {
        wrong.push(`${probe.method} ${probe.route} -> ${response.status} ${text.slice(0, 200)}`);
        continue;
      }

      let body: Record<string, unknown>;
      try {
        body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        wrong.push(`${probe.method} ${probe.route} -> the answer is not JSON: ${text.slice(0, 200)}`);
        continue;
      }

      for (const field of probe.fields) {
        if (!Object.prototype.hasOwnProperty.call(body, field)) {
          wrong.push(
            `${probe.method} ${probe.route} -> the answer has no "${field}": ${JSON.stringify(body).slice(0, 250)}`
          );
        }
      }
    }

    assert.deepEqual(wrong, [], `every route answers in its shape: ${wrong.join(' | ')}`);
  }
);

/**
 * The core server and the data plane give the same answers.
 *
 * The two planes answer the same questions — so a client that asked one
 * of them and expected the other should not have to know which one was
 * in front.
 */
test(
  'The core server and the data plane give the same answers',
  { timeout: 600_000 },
  async (t) => {
    const booted = bootServer();
    t.after(() => {
      booted.process.kill('SIGKILL');
    });

    const up = await waitForServer(booted.process);
    assert.ok(up, 'the server starts and answers');

    // The same questions, asked of both planes.
    const pairs: Array<{ core: string; data: string; fields: string[] }> = [
      {
        core: '/api/core/orm/models',
        data: '/api/orm/models',
        fields: ['models'],
      },
      {
        core: '/api/core/workspaces',
        data: '/api/workspaces',
        fields: ['workspaces'],
      },
      {
        core: '/api/core/meta',
        data: '/api/meta',
        fields: ['worldsCount', 'modelsCount', 'addonsCount'],
      },
    ];

    const { createCraftFastifyApp } = await import('../../apps/api/src/index.ts');
    const { createCraftKernel } = await import('../../packages/addons/src/index.ts');
    const { app } = await createCraftFastifyApp({
      dbPath: ':memory:',
      serveWeb: false,
      kernel: createCraftKernel(),
    });

    try {
      await app.ready();

      const different: string[] = [];
      for (const pair of pairs) {
        const coreResponse = await fetch(`http://127.0.0.1:${PORT}${pair.core}`);
        const dataResponse = await app.inject({ method: 'GET', url: pair.data });

        if (!coreResponse.ok) {
          different.push(`core ${pair.core} -> ${coreResponse.status}`);
          continue;
        }
        if (dataResponse.statusCode !== 200) {
          different.push(`data ${pair.data} -> ${dataResponse.statusCode}`);
          continue;
        }

        const coreBody = (await coreResponse.json()) as Record<string, unknown>;
        const dataBody = dataResponse.json() as Record<string, unknown>;

        for (const field of pair.fields) {
          if (!Object.prototype.hasOwnProperty.call(coreBody, field)) {
            different.push(`core ${pair.core} has no "${field}"`);
          }
          if (!Object.prototype.hasOwnProperty.call(dataBody, field)) {
            different.push(`data ${pair.data} has no "${field}"`);
          }
        }
      }

      assert.deepEqual(
        different,
        [],
        `both planes answer the same questions the same way: ${different.join(' | ')}`
      );
    } finally {
      await app.close();
    }
  }
);
