import assert from 'node:assert/strict';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';

/**
 * A record that belongs to a workspace is only ever read for that
 * workspace.
 *
 * The ORM added the tenant to the query only when the caller named one,
 * so a caller that named none read and changed every tenant's rows.
 */
test('A record of a workspace is not read for another workspace', () => {
  const db = new CraftDatabase(':memory:');

  try {
    // A record in one workspace.
    db.createWorkItem({
      workspaceId: 'ws-studio-zero',
      destinationSlug: 'headquarters',
      title: 'The record of one workspace',
      kind: 'task',
      priority: 'normal',
      assignee: 'Solo Operator',
    });
    const created = db.listWorkItems('ws-studio-zero');
    assert.ok(created.length > 0, 'the record was created');
    const id = created[0].id;

    // It is read for the workspace it belongs to.
    const own = db.orm.read('craft.work_item', id, 'ws-studio-zero');
    assert.ok(own, 'the workspace reads its own record');

    // It is not read for another one.
    const other = db.orm.read('craft.work_item', id, 'ws-foundry-nine');
    assert.equal(other, null, 'another workspace must not read the record');

    // And a caller that names no workspace is refused, rather than being
    // given every record.
    assert.throws(
      () => db.orm.read('craft.work_item', id),
      /requires workspaceId/,
      'a caller that names no workspace is refused'
    );
  } finally {
    db.close();
  }
});

test('A search of a workspace is not a search of every workspace', () => {
  const db = new CraftDatabase(':memory:');

  try {
    db.createWorkItem({
      workspaceId: 'ws-studio-zero',
      destinationSlug: 'headquarters',
      title: 'A record of the studio',
      kind: 'task',
      priority: 'normal',
      assignee: 'Solo Operator',
    });
    db.createWorkItem({
      workspaceId: 'ws-foundry-nine',
      destinationSlug: 'headquarters',
      title: 'A record of the foundry',
      kind: 'task',
      priority: 'normal',
      assignee: 'Solo Operator',
    });

    // The workspace sees the record it made, and not the one of the other.
    const studio = db.orm.search('craft.work_item', { workspaceId: 'ws-studio-zero' });
    assert.ok(
      studio.some((r) => r.title === 'A record of the studio'),
      'the studio sees its own record'
    );
    assert.equal(
      studio.some((r) => r.title === 'A record of the foundry'),
      false,
      'the studio must not see the record of the foundry'
    );

    const foundry = db.orm.search('craft.work_item', { workspaceId: 'ws-foundry-nine' });
    assert.ok(
      foundry.some((r) => r.title === 'A record of the foundry'),
      'the foundry sees its own record'
    );
    assert.equal(
      foundry.some((r) => r.title === 'A record of the studio'),
      false,
      'the foundry must not see the record of the studio'
    );

    // A search that names no workspace is refused.
    assert.throws(
      () => db.orm.search('craft.work_item', {}),
      /requires workspaceId/,
      'a search that names no workspace is refused'
    );
  } finally {
    db.close();
  }
});

test('A record of a workspace is not changed by another workspace', () => {
  const db = new CraftDatabase(':memory:');

  try {
    db.createWorkItem({
      workspaceId: 'ws-studio-zero',
      destinationSlug: 'headquarters',
      title: 'The record of one workspace',
      kind: 'task',
      priority: 'normal',
      assignee: 'Solo Operator',
    });
    const id = db.listWorkItems('ws-studio-zero')[0].id;

    // Another workspace does not find it, so it cannot change it.
    const changed = db.orm.write(
      'craft.work_item',
      id,
      { title: 'Changed by another workspace' },
      'ws-foundry-nine'
    );
    assert.equal(changed, null, 'another workspace must not change the record');

    // And the record still says what it said.
    const still = db.orm.read('craft.work_item', id, 'ws-studio-zero');
    assert.equal(still?.title, 'The record of one workspace');
  } finally {
    db.close();
  }
});

test('A record of a workspace is not removed by another workspace', () => {
  const db = new CraftDatabase(':memory:');

  try {
    db.createWorkItem({
      workspaceId: 'ws-studio-zero',
      destinationSlug: 'headquarters',
      title: 'The record of one workspace',
      kind: 'task',
      priority: 'normal',
      assignee: 'Solo Operator',
    });
    const id = db.listWorkItems('ws-studio-zero')[0].id;

    const removed = db.orm.unlink('craft.work_item', id, 'ws-foundry-nine');
    assert.equal(removed, false, 'another workspace must not remove the record');

    assert.ok(
      db.orm.read('craft.work_item', id, 'ws-studio-zero'),
      'the record is still there'
    );
  } finally {
    db.close();
  }
});

test('A count of a workspace is not a count of every workspace', () => {
  const db = new CraftDatabase(':memory:');

  try {
    db.createWorkItem({
      workspaceId: 'ws-studio-zero',
      destinationSlug: 'headquarters',
      title: 'A record of the studio',
      kind: 'task',
      priority: 'normal',
      assignee: 'Solo Operator',
    });
    db.createWorkItem({
      workspaceId: 'ws-foundry-nine',
      destinationSlug: 'headquarters',
      title: 'A record of the foundry',
      kind: 'task',
      priority: 'normal',
      assignee: 'Solo Operator',
    });

    const studioCount = db.orm.count('craft.work_item', 'ws-studio-zero');
    const foundryCount = db.orm.count('craft.work_item', 'ws-foundry-nine');
    assert.ok(studioCount > 0, 'the studio counts its own records');
    assert.ok(foundryCount > 0, 'the foundry counts its own records');

    assert.throws(
      () => db.orm.count('craft.work_item'),
      /requires workspaceId/,
      'a count that names no workspace is refused'
    );
  } finally {
    db.close();
  }
});
