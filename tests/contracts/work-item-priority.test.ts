import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The priority of a work item has to be one the contract declares.
 *
 * The interface offered "Medium", which the contract does not declare, and
 * the server took whatever was given, so a work item carried a priority
 * that nothing else understood.
 */
test('The server only stores a priority the contract declares', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    const token = (login.json() as { token?: string }).token;
    assert.ok(token, 'the demo account signs in');

    // A priority the contract does not declare is refused.
    const rejected = await app.inject({
      method: 'POST',
      url: '/api/work-items',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'headquarters',
        title: 'An item with a priority nobody declared',
        priority: 'medium',
      },
    });
    assert.equal(
      rejected.statusCode,
      400,
      'a priority the contract does not declare is refused'
    );

    const error = rejected.json() as { code?: string };
    assert.equal(
      error.code,
      'ZOD_CONTRACT_VALIDATION_ERROR',
      'the refusal says the contract does not allow it'
    );

    // A priority the contract declares is stored as it was.
    const accepted = await app.inject({
      method: 'POST',
      url: '/api/work-items',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'headquarters',
        title: 'An item with a priority the contract declares',
        priority: 'urgent',
      },
    });
    assert.equal(accepted.statusCode, 201);
    const acceptedBody = accepted.json() as { item: { priority: string } };
    assert.equal(acceptedBody.item.priority, 'urgent');
  } finally {
    db.close();
  }
});

test('The interface offers only the priorities the contract declares', () => {
  const source = fs.readFileSync(
    path.join(ROOT, 'apps', 'web', 'src', 'features', 'addons', 'DomainArchetypeViews.tsx'),
    'utf8'
  );

  // The priorities that are offered are the ones of the contract.
  const options = [...source.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1]);
  const priorityOptions = options.filter((o) =>
    ['low', 'normal', 'high', 'urgent', 'medium'].includes(o)
  );

  assert.ok(priorityOptions.length > 0, 'the interface offers priorities');
  for (const option of priorityOptions) {
    assert.notEqual(option, 'medium', 'the interface does not offer a priority the contract does not declare');
  }
  for (const declared of ['low', 'normal', 'high', 'urgent']) {
    assert.ok(
      priorityOptions.includes(declared),
      `the interface offers ${declared}`
    );
  }
});
