import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { createCraftKernel } from '../../packages/addons/src/index.ts';

/**
 * Every record of a model is in one shape.
 *
 * Four routes read the records of a workspace, and each of them gave
 * them back in a shape of its own — three in camelCase and one in the
 * raw shape of the database. So a client that read one of them and
 * expected another read nothing, and said nothing.
 *
 * The shape of every record is declared in the kernel — so the routes
 * that read the records of a model have to give them back in that
 * shape, and the ORM gives them back in the shape of the model.
 *
 * So the gate asks the routes, and compares what they answer with the
 * shape the kernel declares.
 */

/** The models that have a route of their own. */
const MODELS: Array<{
  model: string;
  /** The route that reads the records of the model. */
  route: string;
  /** The field of the answer that holds the records. */
  field: string;
  /** The fields a record has to carry. */
  shape: string[];
}> = [
  {
    model: 'craft.workspace',
    route: '/api/workspaces',
    field: 'workspaces',
    shape: ['id', 'slug', 'name', 'motto', 'createdAt'],
  },
  {
    model: 'craft.work_item',
    route: '/api/work-items?workspaceId=ws-studio-zero',
    field: 'items',
    shape: [
      'id',
      'workspaceId',
      'destinationSlug',
      'title',
      'kind',
      'status',
      'priority',
      'assignee',
      'createdAt',
    ],
  },
  {
    model: 'craft.notification',
    route: '/api/notifications?workspaceId=ws-studio-zero',
    field: 'notifications',
    shape: ['id', 'workspaceId', 'destinationSlug', 'title', 'body', 'isRead', 'createdAt'],
  },
];

test('Every record of a model is in one shape', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    kernel: createCraftKernel(),
  });

  try {
    await app.ready();

    const problems: string[] = [];

    for (const probe of MODELS) {
      const response = await app.inject({ method: 'GET', url: probe.route });
      if (response.statusCode !== 200) {
        problems.push(`${probe.route} -> ${response.statusCode}`);
        continue;
      }

      const body = response.json() as Record<string, unknown>;
      const records = body[probe.field];
      if (!Array.isArray(records)) {
        problems.push(`${probe.route} -> no "${probe.field}" in the answer`);
        continue;
      }
      if (records.length === 0) {
        problems.push(`${probe.route} -> there are no records to look at`);
        continue;
      }

      const first = records[0] as Record<string, unknown>;
      for (const field of probe.shape) {
        if (!Object.prototype.hasOwnProperty.call(first, field)) {
          problems.push(`${probe.route} -> the record has no "${field}"`);
        }
      }

      // The record does not carry the raw shape of the database — the
      // shape of the model is the one the kernel declares, and the raw
      // name of the column is not part of it.
      for (const raw of ['workspace_id', 'destination_slug', 'created_at', 'is_read']) {
        if (Object.prototype.hasOwnProperty.call(first, raw)) {
          problems.push(`${probe.route} -> the record carries the raw "${raw}"`);
        }
      }
    }

    assert.deepEqual(problems, [], `every record is in the shape the kernel declares: ${problems.join(' | ')}`);
  } finally {
    await app.close();
  }
});

/**
 * The route of a model and the ORM give the same record.
 *
 * The route of a model reads it one way and the ORM reads it another —
 * so a record that went in through the ORM came back through the route
 * of the model with a different shape.
 */
test('The route of a model and the ORM give the same record', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    kernel: createCraftKernel(),
  });

  try {
    await app.ready();

    // The ORM answers with the shape of the model — the name of the
    // column of the database.
    const orm = await app.inject({
      method: 'GET',
      url: '/api/orm/craft.work_item?workspaceId=ws-studio-zero',
    });
    assert.equal(orm.statusCode, 200, 'the ORM answers');
    const ormBody = orm.json() as { records?: Array<Record<string, unknown>> };
    const ormRecords = ormBody.records ?? [];
    assert.ok(ormRecords.length > 0, 'and it holds records');

    // The route of the model answers with the shape the kernel declares.
    const route = await app.inject({
      method: 'GET',
      url: '/api/work-items?workspaceId=ws-studio-zero',
    });
    assert.equal(route.statusCode, 200, 'the route of the model answers');
    const routeBody = route.json() as { items?: Array<Record<string, unknown>> };
    const routeRecords = routeBody.items ?? [];
    assert.ok(routeRecords.length > 0, 'and it holds records');

    // The same record — the same one, seen two ways.
    const ormFirst = ormRecords[0];
    const id = String(ormFirst.id);
    const routeFirst = routeRecords.find((r) => String(r.id) === id);
    assert.ok(routeFirst, 'and both of them hold the same record');

    // The same values, under the names the kernel declares.
    const pairs: Array<[string, string]> = [
      ['title', 'title'],
      ['destination_slug', 'destinationSlug'],
      ['workspace_id', 'workspaceId'],
      ['kind', 'kind'],
      ['status', 'status'],
      ['priority', 'priority'],
      ['assignee', 'assignee'],
      ['created_at', 'createdAt'],
    ];
    for (const [ormField, routeField] of pairs) {
      assert.equal(
        String(routeFirst[routeField] ?? ''),
        String(ormFirst[ormField] ?? ''),
        `the ${routeField} of the record is the ${ormField} of the ORM`
      );
    }
  } finally {
    await app.close();
  }
});
