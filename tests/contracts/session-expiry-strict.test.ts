import assert from 'node:assert/strict';
import test from 'node:test';
import { CraftAuthService } from '../../apps/api/src/authService.ts';
import { CraftDatabase } from '../../apps/api/src/db.ts';

/**
 * A session that has passed is refused.
 *
 * The deadline was compared as text, and a number of twelve digits comes
 * after a number of thirteen — so a session that had expired in the year
 * two thousand was accepted for another eleven hours. Every shape of a
 * deadline that was not the one the server writes was accepted.
 */
test('A session that has passed is refused, whatever shape its deadline has', () => {
  const db = new CraftDatabase(':memory:');

  try {
    const now = Date.now();

    // The service makes the tables of the accounts, so it is built first.
    const auth = new CraftAuthService(db.raw as never, { seedDemoOperators: false });

    db.raw
      .prepare(
        `INSERT INTO craft_users
           (id, email, name, role, title, department, home_world_slug, avatar_url, bio, password_hash, is_demo, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'u-probe',
        'probe@craft.os',
        'Probe',
        'Admin',
        'T',
        'D',
        'headquarters',
        '',
        '',
        'x',
        0,
        new Date().toISOString()
      );

    const cases: Array<[string, string, boolean]> = [
      ['tok-2000', '2000-01-01T00:00:00.000Z', false],
      ['tok-12-digit', '946684800000', false],
      ['tok-10-digit', '946684800', false],
      ['tok-garbage', 'never', false],
      ['tok-space', '2020-01-01 00:00:00', false],
      ['tok-epoch-future', String(now + 3_600_000), true],
    ];

    for (const [token, deadline] of cases) {
      db.raw
        .prepare(
          `INSERT INTO craft_sessions (token, user_id, device_label, created_at, expires_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(token, 'u-probe', 'D', new Date().toISOString(), deadline);
    }

    // The server reads the sessions when it starts, so the deadlines are
    // converted then — the way a server that was restarted reads them.
    new CraftAuthService(db.raw as never, { seedDemoOperators: false });

    for (const [token, deadline, shouldAccept] of cases) {
      assert.equal(
        auth.getSessionUser(token) !== null,
        shouldAccept,
        `the session with the deadline '${deadline}' is ${
          shouldAccept ? 'accepted' : 'refused'
        }`
      );
    }
  } finally {
    db.close();
  }
});

/**
 * A session that is still good is accepted.
 */
test('A session that is still good is accepted', () => {
  const db = new CraftDatabase(':memory:');

  try {
    const now = Date.now();

    // The service makes the tables of the accounts, so it is built first.
    const auth = new CraftAuthService(db.raw as never, { seedDemoOperators: false });

    db.raw
      .prepare(
        `INSERT INTO craft_users
           (id, email, name, role, title, department, home_world_slug, avatar_url, bio, password_hash, is_demo, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'u-probe-2',
        'probe2@craft.os',
        'Probe',
        'Admin',
        'T',
        'D',
        'headquarters',
        '',
        '',
        'x',
        0,
        new Date().toISOString()
      );

    db.raw
      .prepare(
        `INSERT INTO craft_sessions (token, user_id, device_label, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        'tok-good',
        'u-probe-2',
        'D',
        new Date().toISOString(),
        String(now + 3_600_000)
      );

    assert.ok(auth.getSessionUser('tok-good'), 'the session is accepted');
  } finally {
    db.close();
  }
});
