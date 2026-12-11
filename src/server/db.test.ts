import test from 'node:test';
import assert from 'node:assert/strict';
import { CraftDatabase } from './db';

test('CraftDatabase applies SQLite migration, seeds workspaces, and reports healthy status', () => {
  const db = new CraftDatabase(':memory:');
  try {
    const health = db.getHealth();
    assert.equal(health.status, 'ok');
    assert.equal(health.database.connected, true);
    assert.equal(health.database.migrationsApplied, 1);

    const meta = db.getMeta();
    assert.equal(meta.product, 'CRAFT');
    assert.equal(meta.tagline, 'MAKE WORK MOVE.');
    assert.equal(meta.destinationsCount, 9);
    assert.ok(meta.workspacesCount >= 2);
  } finally {
    db.close();
  }
});

test('CraftDatabase creates, validates, and updates work items and notifications', () => {
  const db = new CraftDatabase(':memory:');
  try {
    const created = db.createWorkItem({
      workspaceId: 'ws-studio-zero',
      destinationSlug: 'mission-yard',
      title: 'Ship Portal Gate webhooks',
      kind: 'task',
      priority: 'high',
      assignee: 'Mina K.',
    });

    assert.equal(created.status, 'open');
    assert.equal(created.title, 'Ship Portal Gate webhooks');

    const updated = db.updateWorkItemStatus(created.id, 'in_progress');
    assert.equal(updated?.status, 'in_progress');

    assert.throws(() => {
      db.createWorkItem({
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'mission-yard',
        title: '   ',
      });
    }, /Title is required/);

    const beforeUnread = db.listNotifications('ws-studio-zero').filter((n) => !n.isRead).length;
    assert.ok(beforeUnread > 0);
    db.markAllNotificationsRead('ws-studio-zero');
    const afterUnread = db.listNotifications('ws-studio-zero').filter((n) => !n.isRead).length;
    assert.equal(afterUnread, 0);
  } finally {
    db.close();
  }
});
