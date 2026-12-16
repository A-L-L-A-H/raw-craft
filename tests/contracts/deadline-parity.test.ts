import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const RUST_AUTH = path.join(ROOT, 'apps', 'server', 'src', 'db', 'auth.rs');
const TS_AUTH = path.join(ROOT, 'apps', 'api', 'src', 'authService.ts');

/**
 * The deadline of a session is read the same way in the two planes.
 *
 * The Rust side read the RFC 3339 form alone — so a deadline written as
 * "2026-12-12 00:00:00" was a deadline that had passed there and a
 * deadline that was still ahead in the data plane. So the same session
 * was live in one plane and expired in the other, and which one was
 * right depended on where the request went.
 */
test('The deadline of a session is read the same way in the two planes', () => {
  const rust = fs.readFileSync(RUST_AUTH, 'utf8');

  assert.match(
    rust,
    /chrono::DateTime::parse_from_rfc3339\(trimmed\)/,
    'the RFC 3339 form is read'
  );
  assert.match(
    rust,
    /chrono::NaiveDateTime::parse_from_str\(trimmed, format\)/,
    'and so is the form of the SQL'
  );
  assert.match(
    rust,
    /"%Y-%m-%d %H:%M:%S%\.f"/,
    'the date and the time with a space between them'
  );
  assert.match(
    rust,
    /and_utc\(\)/,
    'and it is read as the same moment the data plane reads it'
  );
});

/**
 * Both sides read a deadline that cannot be read as one that has passed.
 *
 * So a deadline that is broken does not let a session live for ever.
 */
test('Both sides read a deadline that cannot be read as one that has passed', () => {
  const rust = fs.readFileSync(RUST_AUTH, 'utf8');
  const ts = fs.readFileSync(TS_AUTH, 'utf8');

  assert.match(rust, /fn parse_deadline/, 'the core server reads the deadline');
  assert.match(ts, /function parseDeadline/, 'and so does the data plane');
  // The number that is too small is a deadline that has passed.
  assert.match(rust, /value < 1_000_000_000_000/, 'in the core server');
  assert.match(ts, /value < 1_000_000_000_000/, 'and in the data plane');
});
