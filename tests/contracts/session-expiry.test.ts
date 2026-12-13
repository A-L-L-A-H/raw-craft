import assert from 'node:assert/strict';
import test from 'node:test';
import { CraftAuthService } from '../../apps/api/src/authService.ts';
import { CraftDatabase } from '../../apps/api/src/db.ts';

/**
 * A session token has to stop working once its lifetime is over.
 *
 * The session table had no deadline and the lookup had no time predicate, so
 * a token issued today was still accepted years later.
 */
test('A session stops being accepted once it has expired', () => {
  const db = new CraftDatabase(':memory:');
  try {
    const auth = new CraftAuthService(db.raw, { seedDemoOperators: true });

    const demoUsers = auth.listDemoUsers();
    assert.ok(demoUsers.length > 0, 'the demo operators must be seeded');

    const login = auth.demoLogin(demoUsers[0].id);
    assert.ok(auth.getSessionUser(login.token), 'a fresh session must be accepted');

    // Age the session past its deadline.
    const past = new Date(Date.now() - CraftAuthService.SESSION_TTL_MS - 1000).toISOString();
    db.raw.prepare('UPDATE "craft_sessions" SET "expires_at" = ? WHERE "token" = ?').run(
      past,
      login.token
    );

    assert.equal(
      auth.getSessionUser(login.token),
      null,
      'an expired session must not be accepted'
    );
  } finally {
    db.close();
  }
});

test('A session that has not expired is still accepted', () => {
  const db = new CraftDatabase(':memory:');
  try {
    const auth = new CraftAuthService(db.raw, { seedDemoOperators: true });
    const demoUsers = auth.listDemoUsers();
    const login = auth.demoLogin(demoUsers[0].id);

    const future = new Date(Date.now() + CraftAuthService.SESSION_TTL_MS).toISOString();
    db.raw.prepare('UPDATE "craft_sessions" SET "expires_at" = ? WHERE "token" = ?').run(
      future,
      login.token
    );

    const active = auth.getSessionUser(login.token);
    assert.ok(active, 'a session inside its lifetime must be accepted');
    assert.equal(active.user.id, demoUsers[0].id);
  } finally {
    db.close();
  }
});

test('Revoking a session takes effect immediately', () => {
  const db = new CraftDatabase(':memory:');
  try {
    const auth = new CraftAuthService(db.raw, { seedDemoOperators: true });
    const demoUsers = auth.listDemoUsers();
    const login = auth.demoLogin(demoUsers[0].id);

    assert.ok(auth.getSessionUser(login.token));
    auth.logout(login.token);
    assert.equal(auth.getSessionUser(login.token), null, 'a revoked session must be refused');
  } finally {
    db.close();
  }
});

test('The session list does not report an expired session', () => {
  const db = new CraftDatabase(':memory:');
  try {
    const auth = new CraftAuthService(db.raw, { seedDemoOperators: true });
    const demoUsers = auth.listDemoUsers();
    const login = auth.demoLogin(demoUsers[0].id);

    const past = new Date(Date.now() - CraftAuthService.SESSION_TTL_MS - 1000).toISOString();
    db.raw.prepare('UPDATE "craft_sessions" SET "expires_at" = ? WHERE "token" = ?').run(
      past,
      login.token
    );

    // A still-valid session for the same user, so the user has an active one.
    const other = auth.demoLogin(demoUsers[0].id);
    const active = auth.getSessionUser(other.token);
    assert.ok(active);
    assert.equal(
      active.sessions.length,
      1,
      'the expired session must not be listed'
    );
  } finally {
    db.close();
  }
});
