import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SWARM_ROUTES = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'swarmRoutes.ts'
);
const SWARM_ORCHESTRATOR = path.join(
  ROOT,
  'apps',
  'coding-agent',
  'ts-cli',
  'src',
  'swarmOrchestrator.ts'
);

/**
 * The state of the swarm is read by a caller that says who it is.
 *
 * The runs of the swarm and the blackboard of a run are the work of the
 * lanes of it — and they were served to anybody who asked.
 */
test('The state of the swarm is read by a caller that says who it is', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    for (const url of [
      '/api/control-plane/agent/swarm',
      '/api/control-plane/agent/swarm/run-1',
    ]) {
      const response = await app.inject({ method: 'GET', url });
      assert.equal(
        response.statusCode,
        401,
        `${url} asks the caller who it is: ${response.body.slice(0, 160)}`
      );
    }
  } finally {
    await app.close();
  }
});

/**
 * A row that cannot be read does not take the whole read with it.
 *
 * It used to be parsed without a guard — so a row that was written half
 * way made the read throw, and the read is what the status of the swarm
 * is made of.
 */
test('A row that cannot be read does not take the whole read with it', () => {
  const source = fs.readFileSync(SWARM_ORCHESTRATOR, 'utf8');

  assert.match(source, /function safeParseJson<T>\(raw: string\)/, 'the column is read with a guard');
  assert.doesNotMatch(
    source,
    /JSON\.parse\(String\(r\.payload_json/,
    'and the payload of the blackboard is not parsed without one'
  );
  assert.doesNotMatch(
    source,
    /JSON\.parse\(String\(row\.dag_json/,
    'and neither is the graph of the run'
  );
});
