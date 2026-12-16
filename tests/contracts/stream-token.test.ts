import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TRANSPORT = path.join(ROOT, 'packages', 'sdk', 'src', 'transport.ts');
const SDK_CLIENT = path.join(ROOT, 'packages', 'sdk', 'src', 'client.ts');
const PLUGIN_HOST = path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'pluginHost.ts');
const BRIDGE_CONTEXT = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'bridgeContext.ts'
);

/**
 * A stream is opened by the browser, and the browser names nobody.
 *
 * An `EventSource` sends no header of its own — so the token of the
 * caller travels in the address of the stream, the way it travels in the
 * address of the authorization of the OAuth flow.
 *
 * It used to travel nowhere — so a stream could not be opened at all by a
 * browser, and the caller had to be a program that could name itself.
 */
test('A stream is opened by the browser, and the browser names nobody', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(claim.statusCode, 201, 'the administrator is claimed');

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'owner@craft.dev', password: 'supersecret1' },
    });
    const { token } = login.json() as { token: string };

    // The browser: the token in the address of the stream.
    //
    // The stream never ends, so it is opened over the network and closed
    // again — an injection would wait for it for ever.
    await app.listen({ port: 5197, host: '127.0.0.1' });
    const controller = new AbortController();
    const response = await fetch(
      `http://127.0.0.1:5197/api/events/stream?workspaceId=ws-studio-zero&access_token=${encodeURIComponent(token)}`,
      { signal: controller.signal }
    );
    assert.equal(
      response.status,
      200,
      `the stream opens for the browser that named the caller in the address: ${response.status}`
    );
    controller.abort();

    // But a token in the address of a route that is not a stream buys
    // nothing — so a token cannot be smuggled into a route that was not
    // opened for it.
    const smuggled = await app.inject({
      method: 'GET',
      url: `/api/work-items?workspaceId=ws-studio-zero&access_token=${encodeURIComponent(token)}`,
    });
    assert.equal(
      smuggled.statusCode,
      401,
      `a token in the address of a route that is not a stream buys nothing: ${smuggled.body.slice(0, 160)}`
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The token travels in the address of a stream alone.
 *
 * The client and the server hold to the same one — so a route that is
 * not a stream keeps reading the header alone.
 */
test('The token travels in the address of a stream alone', () => {
  const transport = fs.readFileSync(TRANSPORT, 'utf8');
  const sdk = fs.readFileSync(SDK_CLIENT, 'utf8');
  const host = fs.readFileSync(PLUGIN_HOST, 'utf8');
  const context = fs.readFileSync(BRIDGE_CONTEXT, 'utf8');

  assert.match(
    transport,
    /resolveStreamUrl\(path: string\): string \{/,
    'the client builds the address of a stream'
  );
  assert.match(
    transport,
    /access_token=\$\{encodeURIComponent\(token\)\}/,
    'and the token of the caller travels in it'
  );
  assert.match(
    transport,
    /resolveControlPlaneStreamUrl\(cpPath: string\): string \{/,
    'and the address of a stream of the control plane is built the same way'
  );
  assert.match(
    host,
    /const enforceStreamReadAuth: MutationAuthEnforcer =/,
    'and the server has a gate that reads it from there'
  );
  assert.match(
    context,
    /export function getBearerOrQueryToken\(req: FastifyRequest\): string \| null \{/,
    'and the token is read from the header first, and from the address after it'
  );

  // And the client opens every stream of the browser with the token in
  // the address.
  //
  // The stream of the live agent was opened without it — so the panel
  // of the live agent was refused every time it was opened, and it
  // showed nothing.
  assert.match(
    sdk,
    /transport\.resolveControlPlaneStreamUrl\('\/agent\/stream'\)/,
    'the stream of the live agent is opened with the token in the address'
  );
  assert.match(
    sdk,
    /transport\.resolveStreamUrl\(\s*`\/api\/sync\/stream/,
    'and the stream of the changes'
  );

  // The stream of the workspace is opened in the domain of the wave.
  const domains = fs.readFileSync(
    path.join(ROOT, 'packages', 'sdk', 'src', 'domains', 'megaWaveDomains.ts'),
    'utf8'
  );
  assert.match(
    domains,
    /transport\.resolveStreamUrl\(\s*`\/api\/events\/stream/,
    'and the stream of the workspace'
  );
});
