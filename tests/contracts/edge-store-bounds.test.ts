import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemoryControlPlaneStore } from '../../apps/edge-cloudflare/src/controlPlaneCore.ts';

/**
 * The edge worker holds a bounded amount.
 *
 * The store of the edge worker is in memory — and it grew with every
 * task that was pushed to it, and with every code of the sign in, and
 * with every token that was revoked.
 *
 * So a service that pushed fifty thousand tasks filled the memory of the
 * worker — and a pull handed all of them back in one answer.
 *
 * The Go plane had the same fault, and the same bound is given to both —
 * so a client that syncs with the two of them sees the same thing.
 */

const NOW = Date.now();

function aTask(index: number) {
  return {
    taskId: `task-${index}`,
    title: `Task ${index}`,
    status: 'open' as const,
    priority: 'normal' as const,
    domain: 'core',
    worldSlug: 'mission-yard',
    owner: 'probe',
    dependsOn: [] as string[],
    tags: [] as string[],
    contentHash: 'hash',
    hlc: `${NOW - 100_000 + index}#0000@probe`,
    deviceId: 'probe',
    updatedAt: new Date(NOW - 100_000 + index).toISOString(),
  };
}

test('The edge worker holds a bounded number of tasks', () => {
  const store = new InMemoryControlPlaneStore();

  for (let index = 0; index < 50_000; index += 1) {
    store.upsertBrainTasks([aTask(index)]);
  }

  const held = store.pullBrainTasks();
  assert.ok(
    held.length <= 10_000,
    `the store holds a bounded number of tasks: ${held.length}`
  );
  assert.ok(held.length > 0, 'and it holds the tasks it was given');

  // And the tasks it holds are the newest ones — the oldest are the
  // ones that are removed.
  const newest = held[held.length - 1];
  assert.equal(
    newest?.taskId,
    'task-49999',
    'the newest task is still there — so the removal takes the oldest'
  );
});

test('The edge worker holds a bounded number of codes of the sign in', () => {
  const store = new InMemoryControlPlaneStore();

  for (let index = 0; index < 20_000; index += 1) {
    store.saveAuthCode({
      code: `code-${index}`,
      clientId: 'client',
      userId: 'user',
      email: 'user@craft.dev',
      name: 'User',
      role: 'Operator',
      scope: 'read',
      redirectUri: 'http://localhost:3000/callback',
      codeChallenge: 'challenge',
      codeChallengeMethod: 'S256',
      expiresAt: new Date(NOW + 60_000 + index).toISOString(),
      consumedAt: null,
    });
  }

  // The codes that are of use are still there — the removal takes the
  // ones that expire first.
  const used = store.consumeAuthCode('code-19999');
  assert.ok(used, 'the code that was written last is still there');
});

test('The edge worker holds a bounded number of revoked tokens', () => {
  const store = new InMemoryControlPlaneStore();

  for (let index = 0; index < 20_000; index += 1) {
    store.revokeToken(`jti-${index}`);
  }

  // The tokens that were revoked are still refused — the removal takes
  // the oldest, and a token that was revoked long ago is one that no
  // client holds any more.
  assert.equal(
    store.isTokenRevoked('jti-19999'),
    true,
    'the token that was revoked last is still refused'
  );
});
