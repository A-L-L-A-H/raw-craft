import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SSE = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src', 'sse.rs');
const APP = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src', 'app.rs');
const MAIN = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src', 'main.rs');

/**
 * The interface watches the agent, and it names the caller.
 *
 * The stream was opened with no token at all — so the server refused it,
 * and the panel of the live stream never showed a thing. It was a panel
 * that was always empty.
 */
test('The interface watches the agent, and it names the caller', async () => {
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

    // The interface: the token in the address of the stream.
    await app.listen({ port: 5195, host: '127.0.0.1' });
    const controller = new AbortController();
    const response = await fetch(
      `http://127.0.0.1:5195/api/control-plane/agent/stream?access_token=${encodeURIComponent(token)}`,
      { signal: controller.signal }
    );
    assert.equal(
      response.status,
      200,
      `the stream of the agent opens for the interface that named the caller: ${response.status}`
    );
    controller.abort();

    // And a caller that names nobody is refused.
    const anonymous = await app.inject({
      method: 'GET',
      url: '/api/control-plane/agent/stream',
    });
    assert.equal(
      anonymous.statusCode,
      401,
      `the stream is not opened by a caller that says nothing: ${anonymous.body.slice(0, 160)}`
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The interface is told about the token it signs in with.
 *
 * The interface signs in while it is running — so the token is not there
 * when the listener begins, and it is there a moment later. So the
 * listener reads the token every time it opens the stream, and the sign-in
 * tells it about the token.
 */
test('The interface is told about the token it signs in with', () => {
  const sse = fs.readFileSync(SSE, 'utf8');
  const app = fs.readFileSync(APP, 'utf8');
  const main = fs.readFileSync(MAIN, 'utf8');

  assert.match(
    sse,
    /pub\(crate\) type SharedAccessToken = Arc<RwLock<Option<String>>>;/,
    'the token the listener names the caller with is shared'
  );
  assert.match(
    sse,
    /access_token=\{\}/,
    'and it travels in the address of the stream'
  );
  assert.match(
    sse,
    /let token = access_token\s*\.read\(\)/,
    'and it is read every time the stream is opened — so a sign-in that happens later is held to'
  );

  assert.match(
    app,
    /if let Ok\(mut held\) = self\.stream_token\.write\(\) \{/,
    'and the sign-in tells the listener about the token'
  );
  assert.match(
    main,
    /sse::spawn_sse_listener\(&state\.edge_url, state\.stream_token\.clone\(\)\)/,
    'and the listener is handed the token it is told about'
  );
});
