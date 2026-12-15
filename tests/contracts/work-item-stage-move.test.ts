import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SDK = path.join(ROOT, 'packages', 'sdk', 'src', 'client.ts');

/**
 * Moving a work item to another stage has to work.
 *
 * The move left the workspace out of the request, and the server refuses a
 * change that does not say which workspace it changes — so every move was
 * refused, on the Kanban board and in the queue of the expansion worlds.
 */
test('A move of a work item names the workspace it changes', () => {
  const source = fs.readFileSync(SDK, 'utf8');

  assert.match(
    source,
    /updateStatus: \(id: string, status: WorkItemRecord\['status'\], workspaceId: string\)/,
    'the move names the workspace'
  );
  assert.match(
    source,
    /body: JSON\.stringify\(\{ status, workspaceId \}\)/,
    'the workspace is in the body of the request'
  );
});

test('Every caller of the move names the workspace', () => {
  const callers = [
    path.join(ROOT, 'apps', 'web', 'src', 'features', 'addons', 'DomainArchetypeViews.tsx'),
    path.join(
      ROOT,
      'apps',
      'web',
      'src',
      'features',
      'bellum',
      'ExpansionWorldWorkspace.tsx'
    ),
  ];

  for (const file of callers) {
    const source = fs.readFileSync(file, 'utf8');
    const calls = source.match(/updateWorkItemStatus\([^)]*\)/g) ?? [];
    assert.ok(calls.length > 0, `${path.basename(file)} calls the move`);
    for (const call of calls) {
      assert.match(
        call,
        /updateWorkItemStatus\([^,]+,\s*[^,]+,\s*workspaceId\)/,
        `${path.basename(file)} names the workspace: ${call}`
      );
    }
  }
});

test('The server accepts a move that names the workspace', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
  });

  try {
    await app.ready();

    const created = db.createWorkItem({
      workspaceId: 'ws-studio-zero',
      destinationSlug: 'mission-yard',
      title: 'A probe item',
      kind: 'task',
      priority: 'normal',
      assignee: 'Solo Operator',
    });

    const refused = await app.inject({
      method: 'PATCH',
      url: `/api/work-items/${created.id}`,
      payload: { status: 'in_progress' },
    });
    assert.equal(
      refused.statusCode,
      400,
      'a move that names no workspace is refused'
    );

    const accepted = await app.inject({
      method: 'PATCH',
      url: `/api/work-items/${created.id}`,
      payload: { status: 'in_progress', workspaceId: 'ws-studio-zero' },
    });
    assert.equal(
      accepted.statusCode,
      200,
      `a move that names the workspace is accepted: ${accepted.body}`
    );
  } finally {
    await app.close();
  }
});

test('A refused move of the queue of the expansion worlds is told', () => {
  const source = fs.readFileSync(
    path.join(
      ROOT,
      'apps',
      'web',
      'src',
      'features',
      'bellum',
      'ExpansionWorldWorkspace.tsx'
    ),
    'utf8'
  );

  // The mutation of the move has a handler for a failure.
  const start = source.indexOf('const statusMutation = useMutation(');
  assert.ok(start !== -1, 'the mutation of the move is there');
  const block = source.slice(start, source.indexOf('\n  });', start));
  assert.match(
    block,
    /onError:/,
    'a refused move of the queue is told to the operator'
  );
});
