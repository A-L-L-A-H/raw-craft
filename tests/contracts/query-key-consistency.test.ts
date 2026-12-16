import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { craftQueryKeys } from '../../packages/sdk/src/queryKeys.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SOURCES = [
  path.join(ROOT, 'apps', 'web', 'src'),
  path.join(ROOT, 'packages', 'blocks', 'src'),
];

/**
 * Every query key has to come from the one place they are written.
 *
 * The realtime hook invalidated the keys of the workspace with a prefix
 * the queries did not carry, so an event that came from the server
 * refreshed nothing and the interface showed what it had when it was
 * opened. The keys are written down in the client now, so a query and the
 * invalidation of that query cannot drift apart.
 */
test('Every query key comes from the one place they are written', () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
    }
  };
  for (const dir of SOURCES) walk(dir);

  const offenders: string[] = [];
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    // A key that is written down as an array is a key that can drift.
    const literal = source.match(/queryKey:\s*\[/g);
    if (literal) {
      offenders.push(`${path.relative(ROOT, file)} (${literal.length})`);
    }
  }

  assert.deepEqual(
    offenders,
    [],
    'these files write a query key down instead of taking it from the client'
  );
});

test('Every key the client writes begins the same way', () => {
  const keys = craftQueryKeys;

  // The keys that are written down all begin with the one prefix, so an
  // invalidation of the group reaches everything under it.
  const groups: Array<readonly unknown[]> = [
    keys.health(),
    keys.meta(),
    keys.bootstrap(),
    keys.auth.demoUsers(),
    keys.auth.me(),
    keys.workspaces.all,
    keys.workspaces.settings('ws'),
    keys.addons.list('ws'),
    keys.bellum.overview('ws'),
    keys.orm.models(),
    keys.orm.model('m'),
    keys.orm.search('m', 'ws'),
    keys.workItems.all,
    keys.nexus.all,
    keys.notifications.all,
    keys.ai.status(),
    keys.ai.sessions('ws'),
    keys.ai.proposals('ws'),
    keys.swarm.all,
    keys.controlPlane.all,
    keys.controlPlane.webhooks(),
    keys.controlPlane.webhookDeliveries(),
    keys.controlPlane.brainStatus(),
    keys.forgeLoom.status(),
    keys.forgeLoom.pipelines(),
    keys.compute.status('ws-studio-zero'),
    keys.compute.auditChain('ws-studio-zero'),
    keys.marketplace.catalog(),
    keys.observatory.graph(),
    keys.observatory.traces(),
  ];

  for (const key of groups) {
    assert.equal(
      key[0],
      'craft',
      `a key of the client begins with something other than "craft": ${JSON.stringify(key)}`
    );
  }
});

test('The realtime hook invalidates the keys the queries carry', () => {
  const realtime = fs.readFileSync(
    path.join(ROOT, 'apps', 'web', 'src', 'app', 'hooks', 'useCraftRealtime.ts'),
    'utf8'
  );

  // The events the server writes, and the keys each of them refreshes.
  const expectations: Array<[string, string]> = [
    ['work_item:', 'craftQueryKeys.workItems.all'],
    ['notification:updated', 'craftQueryKeys.notifications.all'],
    ['nexus:event', 'craftQueryKeys.nexus.all'],
    ['swarm:updated', 'craftQueryKeys.swarm.all'],
  ];

  for (const [event, key] of expectations) {
    assert.ok(realtime.includes(event), `the hook handles ${event}`);
    assert.ok(
      realtime.includes(key),
      `the hook refreshes ${key} when ${event} comes`
    );
  }
});

/**
 * Every stream the server writes has to be listened for.
 *
 * The stream of the sync carried the deltas of the local-first outbox, and
 * nothing listened for it: the deltas were written by the server and read
 * by nobody, so a change that came from another device never showed up.
 */
test('Every stream the server writes is listened for', () => {
  const realtime = fs.readFileSync(
    path.join(ROOT, 'apps', 'web', 'src', 'app', 'hooks', 'useCraftRealtime.ts'),
    'utf8'
  );

  // The two streams the server writes. The check names the call the
  // interface makes, not the method the client offers, so swapping the
  // call for another one is caught.
  assert.match(
    realtime,
    /craftSdk\.realtime\.subscribeWorkspaceEvents\(/,
    'the interface listens for the events of the workspace'
  );
  assert.match(
    realtime,
    /craftSdk\.streams\.subscribeSyncEvents\(/,
    'the interface listens for the deltas of the sync'
  );

  // Both are closed when the workspace changes, so nothing is left open.
  const closes = realtime.match(/\.close\(\)/g) ?? [];
  assert.ok(closes.length >= 2, 'both streams are closed when the workspace changes');
});

test('The stream of the sync is listened for by name', () => {
  const sdk = fs.readFileSync(path.join(ROOT, 'packages', 'sdk', 'src', 'client.ts'), 'utf8');

  const start = sdk.indexOf('subscribeSyncEvents:');
  assert.ok(start > 0, 'the client can listen for the deltas of the sync');

  const block = sdk.slice(start, start + 1200);
  assert.match(
    block,
    /SYNC_STREAM_EVENT_NAMES/,
    'the deltas are listened for by the name the server writes'
  );
});
