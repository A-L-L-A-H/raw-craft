import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SERVER_DIR = path.join(ROOT, 'apps', 'server');

/**
 * The core server has to answer when it is started.
 *
 * The server booted and reported itself healthy, and several of its
 * routes answered with a server error: the route that reports the state
 * of the workspace could not read the universe, and every route of the
 * accounts had no table of accounts to read. Nothing said so — the tests
 * read the source of the server, and the source looked right.
 *
 * So the server is started here, and every route of the contract is
 * asked.
 */

const PORT = 5397;

interface Booted {
  process: ChildProcess;
  databasePath: string;
}

/** Starts the core server and waits until it answers. */
function bootServer(): Booted {
  const databasePath = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), 'craft-core-')),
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

/** Waits until the server answers, or gives up. */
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

test(
  'Every route of the core server answers when the server is started',
  { timeout: 600_000 },
  async (t) => {
    // The server is built once, so the test is not slow every time it runs.
    const build = spawnSync('cargo', ['build', '--quiet', '-p', 'craft-server'], {
      cwd: SERVER_DIR,
      encoding: 'utf8',
    });
    assert.equal(
      build.status,
      0,
      `the server is built: ${build.stderr.slice(0, 800)}`
    );

    const booted = bootServer();
    t.after(() => {
      booted.process.kill('SIGKILL');
    });

    const up = await waitForServer(booted.process);
    assert.ok(up, 'the server starts and answers');

    const routes: Array<[string, string]> = [
      ['GET', '/api/core/health'],
      ['GET', '/api/core/meta'],
      ['GET', '/api/core/orm/models'],
      ['GET', '/api/core/orm/craft.work_item?workspaceId=ws-studio-zero'],
      ['GET', '/api/core/workspaces'],
      ['GET', '/api/core/workspaces/ws-studio-zero/settings'],
      ['GET', '/api/core/nexus/events?workspaceId=ws-studio-zero'],
      ['GET', '/api/core/work-items?workspaceId=ws-studio-zero'],
      ['GET', '/api/core/notifications?workspaceId=ws-studio-zero'],
      ['GET', '/api/core/addons'],
      ['GET', '/api/core/auth/demo-users'],
    ];

    const broken: string[] = [];
    for (const [method, route] of routes) {
      const response = await fetch(`http://127.0.0.1:${PORT}${route}`, { method });
      if (!response.ok) {
        broken.push(`${route} -> ${response.status} ${await response.text()}`);
      }
    }

    assert.deepEqual(
      broken,
      [],
      `every route of the core server answers: ${broken.join(', ')}`
    );
  }
);

test(
  'The state the core server reports is the state the data plane holds',
  { timeout: 600_000 },
  async (t) => {
    const booted = bootServer();
    t.after(() => {
      booted.process.kill('SIGKILL');
    });

    const up = await waitForServer(booted.process);
    assert.ok(up, 'the server starts and answers');

    const response = await fetch(`http://127.0.0.1:${PORT}/api/core/meta`);
    assert.equal(response.status, 200, 'the state of the workspace is reported');

    const meta = (await response.json()) as Record<string, number>;

    // The counts are of the workspace the server was given, and they are
    // the counts of the records it really holds.
    assert.equal(meta.workspacesCount, 2, 'the two workspaces are there');
    assert.ok(meta.workItemsCount > 0, 'the work items are there');
    assert.ok(meta.nexusEventsCount > 0, 'the Nexus events are there');
    assert.equal(
      meta.worldsCount,
      99,
      'the workspace holds the ninety-nine worlds of the universe'
    );
    assert.equal(meta.modelsCount, 127, 'the models of the contract are all there');
    assert.equal(meta.addonsCount, 101, 'the add-ons of the contract are all there');
  }
);
