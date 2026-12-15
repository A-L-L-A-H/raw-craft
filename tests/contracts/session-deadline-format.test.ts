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

  // And the core server does it when it boots, not when it reads.
  //
  // It used to do it on every lookup — so a check of a session wrote to
  // the table, and two readers of the same session raced each other.
  assert.doesNotMatch(
    rust,
    /normalize_session_deadlines\(db\)\.await\?;/,
    'the core server does not convert them while it reads a session'
  );
  assert.match(
    fs.readFileSync(path.join(ROOT, 'apps', 'server', 'src', 'app.rs'), 'utf8'),
    /normalize_session_deadlines\(&ctx\.db\)/,
    'it converts them when the server boots'
  );
});

/**
 * The list of the sessions agrees with the lookup of a session.
 *
 * The list compared the deadline as text, and the column is a text — so a
 * deadline that was written as a date and a time came after a number. A
 * session that had passed an hour ago was listed as live, and the client
 * saw a session the server would refuse.
 */
test('The list of the sessions agrees with the lookup of a session', () => {
  const rust = fs.readFileSync(RUST_AUTH, 'utf8');

  // The list reads the deadline in full and converts it, the way the
  // lookup of a session reads it.
  assert.match(
    rust,
    /pub async fn list_sessions\([\s\S]*?parse_deadline\(/,
    'the list converts the deadline of every session it reads'
  );
  assert.doesNotMatch(
    rust,
    /pub async fn list_sessions\([\s\S]*?ExpiresAt\.gt\(/,
    'and it does not compare the deadline as text'
  );
});

/**
 * The values of a statement are bound to it.
 *
 * The token of a session was written into the statement as text, so a
 * token that held a quote changed the statement it was written into.
 */
test('The values of a statement are bound to it', () => {
  const rust = fs.readFileSync(RUST_AUTH, 'utf8');

  assert.ok(
    rust.includes('SET \\"expires_at\\" = ? WHERE \\"token\\" = ?'),
    'the deadline and the token are bound to the statement'
  );
  assert.equal(
    rust.includes('SET \\"expires_at\\" = \'{millis}\''),
    false,
    'and they are not written into it as text'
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
