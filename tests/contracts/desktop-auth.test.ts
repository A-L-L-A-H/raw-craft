import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DESKTOP = path.join(ROOT, 'apps', 'desktop', 'src-tauri', 'src');
const BRIDGE = path.join(DESKTOP, 'agent_bridge.rs');
const AUTH = path.join(DESKTOP, 'auth.rs');
const LIB = path.join(DESKTOP, 'lib.rs');

/**
 * The desktop names the caller.
 *
 * The desktop asked the control plane for the state of the workspace, and
 * the control plane asks who the caller is before it answers anything —
 * and the desktop named nobody. It sent the checksum of the contract and
 * nothing else. So every route of the workspace it asked for was
 * refused, and the panel of the desktop showed the refusal of every
 * request it made.
 */
test('The desktop names the caller', () => {
  const bridge = fs.readFileSync(BRIDGE, 'utf8');

  assert.match(
    bridge,
    /fn authorized\(&self, request: reqwest::RequestBuilder\) -> reqwest::RequestBuilder \{/,
    'the desktop has a request that names the caller'
  );
  assert.match(
    bridge,
    /request\.bearer_auth\(token\)/,
    'and the token of the caller travels in it'
  );

  // Every request of the bridge names the caller.
  const requests = bridge.match(/self\.client\s*\n/g)?.length ?? 0;
  const authorized = bridge.match(/self\.authorized\(\s*\n?\s*self\.client/g)?.length ?? 0;
  assert.equal(
    authorized,
    requests,
    `every request of the desktop names the caller: ${authorized} of ${requests}`
  );
});

/**
 * The desktop can sign in for itself.
 *
 * It used to depend on a token somebody had placed in the environment —
 * and it had none. So it asks the server for a code it can redeem
 * itself, the way the interface of the terminal does.
 */
test('The desktop can sign in for itself', () => {
  const bridge = fs.readFileSync(BRIDGE, 'utf8');
  const auth = fs.readFileSync(AUTH, 'utf8');
  const lib = fs.readFileSync(LIB, 'utf8');

  assert.match(
    bridge,
    /pub async fn sign_in_with_pkce\(&self, demo_user_id: &str\) -> Result<String, String> \{/,
    'the desktop signs in with the authorization code flow'
  );
  assert.match(
    bridge,
    /"codeChallengeMethod": "S256"/,
    'and it proves the verifier with the challenge of it'
  );
  assert.match(
    bridge,
    /self\.set_token\(Some\(tokens\.access_token\.clone\(\)\), expires_at_ms\)/,
    'and it holds the token the code was exchanged for'
  );

  // The flow of the authorization is the one the terminal uses.
  assert.match(
    auth,
    /pub struct PkcePair \{/,
    'the verifier and the challenge of it'
  );
  assert.match(
    auth,
    /URL_SAFE_NO_PAD\.encode\(digest\)/,
    'and the challenge is the SHA-256 of it in the base64url form'
  );

  // And the command is bound.
  assert.match(
    lib,
    /"forge_sign_in",/,
    'the harness declares the command of the sign-in'
  );
  assert.match(
    lib,
    /commands::forge_sign_in,/,
    'and the application binds it'
  );
});

/**
 * A token that has expired is not sent.
 *
 * The desktop held a token and never asked when it stopped being valid —
 * so a request was made with a token the server would refuse, and the
 * panel of the desktop showed the refusal of every request it made.
 */
test('A token that has expired is not sent', () => {
  const bridge = fs.readFileSync(BRIDGE, 'utf8');

  assert.match(
    bridge,
    /expires_at_ms: Option<u64>/,
    'the moment the token stops being valid is held with it'
  );
  assert.match(
    bridge,
    /now >= expires_at/,
    'and a token that has expired is not returned'
  );
  assert.match(
    bridge,
    /u128::from\(tokens\.expires_in\)\.saturating_mul\(1000\)/,
    'and the lifetime the server named is the one that is held'
  );
});
