import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  CraftControlPlaneEngine,
  InMemoryControlPlaneStore,
} from '../../apps/edge-cloudflare/src/controlPlaneCore.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const D1_STORE = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'd1Store.ts');

/**
 * A token of another issuer is not a token of this one.
 *
 * The issuer and the audience were never checked — so a token that was
 * signed with the shared key for another issuer, or for a client that is
 * not in the contract, was taken as one of ours, with whatever role it
 * carried. The key is symmetric and shared, so any disclosure of it was
 * a way to any privilege.
 */
test('A token of another issuer is not a token of this one', () => {
  const engine = new CraftControlPlaneEngine({
    signingKey: 'the-shared-key',
    issuer: 'https://control.craft.dev',
    store: new InMemoryControlPlaneStore(),
  });

  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: 'https://control.craft.dev',
    sub: 'usr-x',
    aud: 'craft-web-os',
    jti: 'at_1',
    email: 'x@y.z',
    name: 'X',
    role: 'Admin',
    scope: 'openid',
    iat: now,
    exp: now + 3600,
  };

  assert.ok(
    engine.verifyJwt(engine.signJwt(claims as never)),
    'a token of this issuer and this client is good'
  );
  assert.equal(
    engine.verifyJwt(engine.signJwt({ ...claims, iss: 'https://evil.example.com' } as never)),
    null,
    'a token of another issuer is refused'
  );
  assert.equal(
    engine.verifyJwt(
      engine.signJwt({ ...claims, aud: 'a-client-that-is-not-declared' } as never)
    ),
    null,
    'a token for a client that is not in the contract is refused'
  );
});

/**
 * A token of refresh is not a token of access.
 *
 * The refresh token is carried in the same place as the access token —
 * so it was accepted as one — and it lives for fourteen days while the
 * access token lives for one hour. So ending the session did not end
 * the access it had given.
 */
test('A token of refresh is not a token of access', () => {
  const engine = new CraftControlPlaneEngine({
    signingKey: 'the-shared-key',
    issuer: 'https://control.craft.dev',
    store: new InMemoryControlPlaneStore(),
  });

  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: 'https://control.craft.dev',
    sub: 'usr-x',
    aud: 'craft-web-os',
    jti: 'at_1',
    email: 'x@y.z',
    name: 'X',
    role: 'Admin',
    scope: 'openid',
    iat: now,
    exp: now + 3600,
  };

  assert.equal(
    engine.verifyJwt(
      engine.signJwt({ ...claims, jti: 'rt_x', tokenType: 'refresh' } as never)
    ),
    null,
    'a token of refresh is refused'
  );
  assert.equal(
    engine.verifyJwt(engine.signJwt({ ...claims, jti: 'id_x' } as never)),
    null,
    'and so is a token of identity'
  );
});

/**
 * The engine always has a store.
 *
 * It used to reach for one that was never given — so an engine made
 * without one refused every token it was asked about, and the answer was
 * the same as the answer of a token that was not good.
 */
test('The engine always has a store', () => {
  const engine = new CraftControlPlaneEngine({
    signingKey: 'the-shared-key',
    issuer: 'https://control.craft.dev',
  });

  const now = Math.floor(Date.now() / 1000);
  const token = engine.signJwt({
    iss: 'https://control.craft.dev',
    sub: 'usr-x',
    aud: 'craft-web-os',
    jti: 'at_1',
    email: 'x@y.z',
    name: 'X',
    role: 'Admin',
    scope: 'openid',
    iat: now,
    exp: now + 3600,
  } as never);

  assert.ok(engine.verifyJwt(token), 'the token of the engine is good');
});

/**
 * The revocation of a token is not taken away by writing the token
 * again.
 *
 * The write used to replace the row, and it wrote the revocation as
 * nothing — so the revocation of a token was destroyed the next time
 * that token was written, and the token was live again.
 */
test('The revocation of a token is not taken away by writing the token again', () => {
  const source = fs.readFileSync(D1_STORE, 'utf8');

  const saveToken = source.slice(
    source.indexOf('async saveToken('),
    source.indexOf('async isTokenRevoked(')
  );
  assert.match(
    saveToken,
    /ON CONFLICT\(jti\) DO UPDATE SET/,
    'the write of the token is an update'
  );
  assert.doesNotMatch(
    saveToken,
    /revoked_at = excluded\.revoked_at/,
    'and it does not touch the revocation'
  );
  assert.doesNotMatch(
    saveToken,
    /INSERT OR REPLACE INTO oidc_tokens/,
    'and it does not replace the row'
  );
});

/**
 * The write of a task of the brain is the one that decides.
 *
 * It used to be read and then written — so two devices that pushed at
 * the same time both found the task free, and the one that was older
 * won. The clock of the task decides which one is newer, and the check
 * has to be part of the write.
 */
test('The write of a task of the brain is the one that decides', () => {
  const source = fs.readFileSync(D1_STORE, 'utf8');

  const upsert = source.slice(
    source.indexOf('async upsertBrainTasks('),
    source.indexOf('async pullBrainTasks(')
  );
  assert.match(
    upsert,
    /ON CONFLICT\(task_id\) DO UPDATE SET/,
    'the write of the task is an update'
  );
  assert.match(
    upsert,
    /WHERE excluded\.hlc > brain_synced_tasks\.hlc/,
    'and it happens only when the clock of the task is newer'
  );
  assert.doesNotMatch(
    upsert,
    /SELECT hlc FROM brain_synced_tasks WHERE task_id = \?/,
    'and it is not read before it is written'
  );
});
