import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ORM_ROUTER = path.join(ROOT, 'apps', 'api', 'src', 'ormRouter.ts');
const WEBHOOK_ROUTES = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'oidcWebhooksEdgeRoutes.ts'
);
const EDGE_WORKER = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'worker.ts');
const RAW_BODY = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'rawBody.ts');

/**
 * The records of a workspace are the records of that workspace.
 *
 * The route of the sync refuses a workspace that this workspace does not
 * hold — so a record cannot be put into a workspace of its own making.
 * The routes of the ORM did not, so a caller could read the records of
 * another workspace, write into it, and remove from it.
 */
test('The records of a workspace are the records of that workspace', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    // A write into a workspace that does not exist.
    const created = await app.inject({
      method: 'POST',
      url: '/api/orm/craft.notification',
      headers: { 'Content-Type': 'application/json' },
      payload: {
        workspaceId: 'ws-not-this-one',
        values: { title: 'Injected', body: 'b' },
      },
    });
    // A workspace that is not in the registry does not exist — so the
    // answer is a 404, and the code says so.
    assert.equal(
      created.statusCode,
      404,
      `a write into a workspace of no workspace is refused: ${created.body}`
    );
    assert.match(created.body, /WORKSPACE_NOT_FOUND/);

    // A read of a workspace that does not exist.
    const read = await app.inject({
      method: 'GET',
      url: '/api/orm/craft.notification?workspaceId=ws-not-this-one',
    });
    assert.equal(
      read.statusCode,
      404,
      `a read of a workspace of no workspace is refused: ${read.body}`
    );
    assert.match(read.body, /WORKSPACE_NOT_FOUND/);
  } finally {
    await app.close();
  }
});

/**
 * The endpoints of a webhook are of one workspace.
 *
 * The list without a workspace was of every workspace — so a caller of
 * one workspace read the addresses of the webhooks of every other
 * workspace.
 */
test('The endpoints of a webhook are of one workspace', () => {
  const source = fs.readFileSync(WEBHOOK_ROUTES, 'utf8');

  assert.match(
    source,
    /webhooks\/endpoints[\s\S]*?A workspace is required to list the webhook endpoints/,
    'the list of the endpoints names the workspace'
  );
  assert.match(
    source,
    /webhooks\/deliveries[\s\S]*?A workspace is required to list the webhook deliveries/,
    'and so does the list of the deliveries'
  );
  assert.match(
    source,
    /listWebhookDeliveries\(50, workspaceId\)/,
    'the deliveries are of that workspace'
  );
});

/**
 * The deliveries of a webhook are of one workspace.
 *
 * They were of every workspace — so a caller of one workspace read the
 * whole body of the deliveries of every other workspace.
 */
test('The deliveries of a webhook are of one workspace', () => {
  const edge = fs.readFileSync(EDGE_WORKER, 'utf8');

  assert.match(
    edge,
    /webhooks\/deliveries[\s\S]*?A workspace is required to list the webhook deliveries/,
    'the edge worker names the workspace too'
  );
  assert.match(
    edge,
    /listWebhookDeliveries\(50, ws\)/,
    'and the deliveries are of that workspace'
  );
});

/**
 * The signature of a webhook is checked over the bytes that arrived.
 *
 * It used to be checked over a body that had been parsed and written out
 * again — so the bytes the sender signed were not the bytes that were
 * checked, and any whitespace in the body made the two differ. So a
 * webhook that was signed properly was refused.
 */
test('The signature of a webhook is checked over the bytes that arrived', () => {
  const routes = fs.readFileSync(WEBHOOK_ROUTES, 'utf8');
  const raw = fs.readFileSync(RAW_BODY, 'utf8');

  assert.match(routes, /const rawBody = getRawBody\(req\);/, 'the bytes are used');
  assert.doesNotMatch(
    routes,
    /JSON\.stringify\(req\.body/,
    'and the body is not written out again'
  );
  assert.match(raw, /addHook\('preParsing'/, 'the bytes are kept before the parser');
});

/**
 * The client asks for the deliveries of one workspace.
 *
 * The route of the deliveries names the workspace, so the client has to
 * name it too — and the key of the query has to carry it, so the list of
 * one workspace is not served from the cache of another.
 */
test('The client asks for the deliveries of one workspace', () => {
  const sdk = fs.readFileSync(path.join(ROOT, 'packages', 'sdk', 'src', 'client.ts'), 'utf8');
  const keys = fs.readFileSync(path.join(ROOT, 'packages', 'sdk', 'src', 'queryKeys.ts'), 'utf8');

  assert.match(
    sdk,
    /listWebhookDeliveries: \(workspaceId: string\) =>/,
    'the client names the workspace'
  );
  assert.match(
    sdk,
    /\/webhooks\/deliveries\?workspaceId=\$\{encodeURIComponent\(workspaceId\)\}/,
    'and the request carries it'
  );
  assert.match(
    keys,
    /webhookDeliveries: \(workspaceId: string\) =>/,
    'and the key of the query carries it'
  );
});

/**
 * The introspection of a token is not for everybody.
 *
 * It says whether a token is good, so it is an oracle: anybody who has
 * seen a token could learn whether it is still good, and who it belongs
 * to. The edge worker refuses it without a caller and without a
 * privileged role — so this side was the only one that answered.
 */
test('The introspection of a token is not for everybody', () => {
  const source = fs.readFileSync(WEBHOOK_ROUTES, 'utf8');

  assert.match(
    source,
    /oauth\/introspect[\s\S]*?Authentication required to introspect a token/,
    'the introspection asks who the caller is'
  );
  assert.match(
    source,
    /oauth\/introspect[\s\S]*?\['Admin', 'Director', 'SecOps'\]\.includes\(caller\.role\)/,
    'and asks for a privileged role'
  );
});
