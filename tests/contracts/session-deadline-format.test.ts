import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TS_AUTH = path.join(ROOT, 'apps', 'api', 'src', 'authService.ts');
const RUST_AUTH = path.join(ROOT, 'apps', 'server', 'src', 'db', 'auth.rs');

/**
 * A session that has passed is refused.
 *
 * The deadline used to be a date and a time written as text, and the
 * comparison was made on the text — so a deadline that begins with a two
 * came after a number that begins with a one, and a session that had
 * passed an hour ago was accepted for another eleven hours.
 */
test('The deadline of a session is read the way it is written', () => {
  const ts = fs.readFileSync(TS_AUTH, 'utf8');
  const rust = fs.readFileSync(RUST_AUTH, 'utf8');

  // Both sides convert every row that does not hold the new form.
  assert.match(
    ts,
    /SELECT "token", "expires_at" FROM "craft_sessions"/,
    'the rows that hold the old form are found'
  );
  assert.match(
    rust,
    /SELECT \\"token\\", \\"expires_at\\" FROM \\"craft_sessions\\"/,
    'the rows that hold the old form are found'
  );
  assert.match(
    ts,
    /if \(\/\^\\d\{13\}\$\/\.test\(raw\)\) continue;/,
    'the rows that already hold the new form are left alone'
  );

  // And the core server does it before it reads a session.
  assert.match(
    rust,
    /normalize_session_deadlines\(db\)\.await\?;/,
    'the core server converts them before it reads a session'
  );
});

test('The deadline of a session is a number of milliseconds', () => {
  const ts = fs.readFileSync(TS_AUTH, 'utf8');
  const rust = fs.readFileSync(RUST_AUTH, 'utf8');

  // The TypeScript side writes it as a number.
  assert.match(
    ts,
    /String\(Date\.now\(\) \+ CraftAuthService\.SESSION_TTL_MS\)/,
    'the deadline is written as a number of milliseconds'
  );

  // And the Rust side writes it as a number too.
  assert.match(
    rust,
    /expires_at: sea_orm::ActiveValue::Set\(expires_at\.to_string\(\)\)/,
    'the deadline is written as a number of milliseconds'
  );
});
