import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PANEL = path.join(ROOT, 'apps', 'web', 'src', 'features', 'control-plane', 'ControlPlanePanels.tsx');

/**
 * The address the handshake is sent back to is one the contract names.
 *
 * It used to be an address that the contract does not name — so the
 * handshake was refused every time, and the button that runs it never
 * worked.
 */
test('The address the handshake is sent back to is one the contract names', () => {
  const source = fs.readFileSync(PANEL, 'utf8');

  const redirectMatch = /const redirectUri = '([^']+)'/.exec(source);
  const clientMatch = /const clientId = '([^']+)'/.exec(source);
  assert.ok(redirectMatch, 'the address is named');
  assert.ok(clientMatch, 'and the client is named');

  const contract = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contracts', 'control-plane.json'), 'utf8')
  ) as {
    oidc: { clients: Array<{ clientId: string; redirectUris: string[] }> };
  };

  const client = contract.oidc.clients.find(
    (entry) => entry.clientId === clientMatch?.[1]
  );
  assert.ok(client, 'the client is one the contract declares');
  assert.ok(
    client.redirectUris.includes(redirectMatch?.[1] ?? ''),
    `the address is one the client is given: ${client.redirectUris.join(', ')}`
  );
});

/**
 * The handshake of the interface works.
 *
 * The address that the interface named was not one the contract gave
 * to the client — so the handshake was refused, and the button that runs
 * it never worked.
 */
test('The handshake of the interface works', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const source = fs.readFileSync(PANEL, 'utf8');
    const redirectMatch = /const redirectUri = '([^']+)'/.exec(source);
    const clientMatch = /const clientId = '([^']+)'/.exec(source);

    const response = await app.inject({
      method: 'POST',
      url: '/api/control-plane/oauth/authorize',
      headers: { 'Content-Type': 'application/json' },
      payload: {
        clientId: clientMatch?.[1],
        redirectUri: redirectMatch?.[1],
        codeChallenge: 'b'.repeat(43),
        codeChallengeMethod: 'S256',
        scope: 'openid profile craft:role',
        demoUserId: 'usr-mina',
      },
    });

    assert.equal(
      response.statusCode,
      201,
      `the handshake of the interface is accepted: ${response.body.slice(0, 160)}`
    );
  } finally {
    await app.close();
  }
});
