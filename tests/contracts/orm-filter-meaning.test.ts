import assert from 'node:assert/strict';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';

/**
 * A filter has to mean what it says.
 *
 * The value was compared with the column as it was written, so a filter of
 * "true" never found a boolean that is stored as one, and a filter of a
 * column the model does not declare was dropped — so the answer held every
 * record of the model as if the filter had been applied.
 */
test('A filter of a boolean finds the records that are in that state', () => {
  const db = new CraftDatabase(':memory:');

  try {
    const unread = db.orm.create(
      'craft.notification',
      {
        workspace_id: 'ws-studio-zero',
        destination_slug: 'headquarters',
        title: 'An unread notification',
        body: 'The body',
        is_read: false,
      },
      { workspaceId: 'ws-studio-zero' }
    );
    const read = db.orm.create(
      'craft.notification',
      {
        workspace_id: 'ws-studio-zero',
        destination_slug: 'headquarters',
        title: 'A read notification',
        body: 'The body',
        is_read: true,
      },
      { workspaceId: 'ws-studio-zero' }
    );

    // A filter of "false" finds the records that are not read, and only
    // those. The workspace holds notifications of its own, so the filter is
    // checked by what it leaves out.
    const found = db.orm.search('craft.notification', {
      workspaceId: 'ws-studio-zero',
      filters: { is_read: 'false' },
    });
    assert.ok(found.length > 0, 'the filter of a boolean finds records');
    assert.ok(
      found.some((r) => r.id === unread.id),
      'it finds the record that is not read'
    );
    assert.equal(
      found.some((r) => r.id === read.id),
      false,
      'it does not find the record that is read'
    );
    assert.ok(
      found.every((r) => r.is_read === false),
      'every record it finds is one that is not read'
    );

    // And a filter of "true" finds the other.
    const alsoFound = db.orm.search('craft.notification', {
      workspaceId: 'ws-studio-zero',
      filters: { is_read: 'true' },
    });
    assert.ok(
      alsoFound.some((r) => r.id === read.id),
      'it finds the record that is read'
    );
    assert.equal(
      alsoFound.some((r) => r.id === unread.id),
      false,
      'it does not find the record that is not read'
    );
    assert.ok(
      alsoFound.every((r) => r.is_read === true),
      'every record it finds is one that is read'
    );
  } finally {
    db.close();
  }
});

test('A filter of a column the model does not declare is refused', () => {
  const db = new CraftDatabase(':memory:');

  try {
    assert.throws(
      () =>
        db.orm.search('craft.notification', {
          workspaceId: 'ws-studio-zero',
          filters: { a_column_that_does_not_exist: 'anything' },
        }),
      /has no field "a_column_that_does_not_exist"/,
      'a filter of a column that does not exist is refused'
    );
  } finally {
    db.close();
  }
});
