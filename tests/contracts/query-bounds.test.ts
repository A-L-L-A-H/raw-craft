import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ORM_ENGINE = path.join(ROOT, 'apps', 'api', 'src', 'orm', 'ormEngine.ts');

/**
 * The bound of a query is a number.
 *
 * A number that is not a number used to pass the clamp — because the
 * clamp of a number that is not a number is a number that is not a
 * number — and it reached the database as the bound of the query. The
 * database refused it, and the request answered with a server error
 * instead of the default page.
 */
test('The bound of a query is a number', () => {
  const source = fs.readFileSync(ORM_ENGINE, 'utf8');

  assert.match(
    source,
    /const asked = Number\(opts\.limit\);[\s\S]{0,160}Number\.isFinite\(asked\)/,
    'the bound is checked before it is used'
  );
  assert.doesNotMatch(
    source,
    /Math\.min\(Math\.max\(opts\.limit \?\? 200, 1\), 500\)/,
    'and it is not left to the clamp of a number that is not a number'
  );
});
