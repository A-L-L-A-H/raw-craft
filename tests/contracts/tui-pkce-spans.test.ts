import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TUI_DIR = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src');

/**
 * The interface has to be able to sign in for itself, and the telemetry it
 * shows has to be a measurement.
 *
 * The TUI read a token from the environment and counted four spans whatever
 * happened, so the telemetry it showed was a claim. It now runs the
 * authorization code flow with PKCE S256 against the same server the rest of
 * the workspace uses, and it records the spans that really happened.
 */
test('The TUI signs in with the authorization code flow and PKCE S256', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    // The same flow the Rust client performs.
    const verifier = 'craft-pkce-verifier-99bellum-tui-test';
    const challenge = crypto
      .createHash('sha256')
      .update(verifier)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

    const authorizeRes = await app.inject({
      method: 'POST',
      url: '/api/control-plane/oauth/authorize',
      payload: {
        clientId: 'craft-web-os',
        redirectUri: 'http://localhost:3000/auth/callback',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        scope: 'openid profile craft:role',
        demoUserId: 'usr-mina',
      },
    });
    assert.equal(authorizeRes.statusCode, 201, authorizeRes.body);
    const { code } = authorizeRes.json() as { code: string };
    assert.ok(code, 'the server issued an authorization code');

    const tokenRes = await app.inject({
      method: 'POST',
      url: '/api/control-plane/oauth/token',
      payload: {
        code,
        clientId: 'craft-web-os',
        redirectUri: 'http://localhost:3000/auth/callback',
        codeVerifier: verifier,
      },
    });
    assert.equal(tokenRes.statusCode, 200, tokenRes.body);
    const tokens = tokenRes.json() as {
      access_token: string;
      token_type: string;
      expires_in: number;
      scope: string;
    };
    assert.ok(tokens.access_token, 'the exchange produced an access token');
    assert.equal(tokens.token_type, 'Bearer');
    assert.ok(tokens.expires_in > 0);

    // The token works.
    const userinfoRes = await app.inject({
      method: 'GET',
      url: '/api/control-plane/oauth/userinfo',
      headers: { authorization: `Bearer ${tokens.access_token}` },
    });
    assert.equal(userinfoRes.statusCode, 200, userinfoRes.body);
  } finally {
    await app.close();
    db.close();
  }
});

test('The TUI holds a PKCE client and exports the spans it recorded', () => {
  const authRs = fs.readFileSync(path.join(TUI_DIR, 'auth.rs'), 'utf8');
  const appRs = fs.readFileSync(path.join(TUI_DIR, 'app.rs'), 'utf8');
  const mainRs = fs.readFileSync(path.join(TUI_DIR, 'main.rs'), 'utf8');
  const uiRs = fs.readFileSync(path.join(TUI_DIR, 'ui.rs'), 'utf8');

  // The verifier and the challenge.
  assert.match(
    authRs,
    /pub\(crate\) struct PkcePair/,
    'the client holds a verifier and its challenge'
  );
  assert.match(
    authRs,
    /Sha256::digest\(verifier\.as_bytes\(\)\)/,
    'the challenge is the SHA-256 of the verifier'
  );
  assert.match(
    authRs,
    /URL_SAFE_NO_PAD/,
    'the challenge is in the base64url form the server asks for'
  );

  // The flow the client performs.
  assert.match(
    appRs,
    /sign_in_with_pkce/,
    'the interface signs in for itself'
  );
  assert.match(
    appRs,
    /\/oauth\/authorize/,
    'the interface asks for an authorization code'
  );
  assert.match(
    appRs,
    /\/oauth\/token/,
    'the interface exchanges the code for a token'
  );
  assert.match(
    appRs,
    /codeChallengeMethod/,
    'the interface declares the challenge method'
  );
  assert.match(
    appRs,
    /codeVerifier/,
    'the interface presents the verifier'
  );

  // The spans.
  assert.match(
    appRs,
    /pub\(crate\) fn record_span/,
    'the interface records the spans that happened'
  );
  assert.match(
    appRs,
    /pub\(crate\) async fn export_spans/,
    'the interface sends the spans it recorded'
  );
  assert.match(
    appRs,
    /build_otlp_payload/,
    'the spans are sent in the shape the collector takes'
  );

  // The count that is shown is the count of the recorded spans.
  assert.equal(
    /spans_emitted\s*\+=/.test(appRs),
    false,
    'the count of the spans must not be a constant that is added to'
  );
  assert.match(
    uiRs,
    /state\.spans\.len\(\)/,
    'the interface shows how many spans are waiting to be sent'
  );

  // The keys are bound.
  assert.match(
    mainRs,
    /KeyCode::Char\('S'\)/,
    'the interface has a key that signs it in'
  );
  assert.match(
    mainRs,
    /KeyCode::Char\('E'\)/,
    'the interface has a key that exports the spans'
  );

  // The crate holds tests of its own for the flow and the payload.
  const testCount = (authRs.match(/#\[test\]/g) ?? []).length;
  assert.ok(testCount >= 4, `the client holds at least four tests, found ${testCount}`);
});
