import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { toCents } from '../../packages/compute-bridge/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const LEDGER = path.join(ROOT, 'crates', 'craft-ledger', 'src', 'lib.rs');

/**
 * The two engines have to reach the same verdict of a ledger.
 *
 * The verdict depended on whether the sidecar happened to be running: the
 * Rust engine refused every amount that was sent as a number, so the
 * bridge fell back to the TypeScript engine without saying so — and the
 * TypeScript engine read the amounts through a float, so a difference of
 * one cent was reported as balanced.
 */
test('An amount that is sent as a number is an amount', () => {
  const source = fs.readFileSync(LEDGER, 'utf8');

  // The amount is read as a number of the JSON and then as a whole
  // number of cents.
  assert.match(
    source,
    /Number\(serde_json::Number\)/,
    'the amount is read as a number of the JSON'
  );
  assert.match(
    source,
    /as_i64\(\)/,
    'a whole number of cents is taken as it is'
  );
});

test('The amount is not read through a float', () => {
  const source = fs.readFileSync(path.join(ROOT, 'packages', 'compute-bridge', 'src', 'index.ts'), 'utf8');

  assert.equal(
    /BigInt\(Math\.round\(Number\(/.test(source),
    false,
    'the amount is not read through a float'
  );
  assert.match(
    source,
    /toCents\(entry\.debitCents\)/,
    'the amount is read as a whole number of cents'
  );
});

test('An amount keeps every digit it has', () => {
  // A number beyond the safe range of a float keeps its last digits.
  assert.equal(
    toCents('9007199254740993').toString(),
    '9007199254740993',
    'the amount keeps every digit'
  );
  assert.equal(
    toCents(1200).toString(),
    '1200',
    'a number of the language is an amount'
  );
});

test('The amount is read the same way on both planes', () => {
  // The Rust engine reads the text of the amount and the checksum is made
  // of the number it read — so "01200" and "1200" are the same amount on
  // both sides.
  assert.equal(toCents('01200').toString(), '1200', 'the leading zero is dropped');
  assert.equal(toCents(' 1200 ').toString(), '1200', 'the spaces are dropped');
  assert.equal(toCents('+1200').toString(), '1200', 'the sign is kept');
});

test('An amount that is not a whole number is refused', () => {
  assert.throws(() => toCents(1.5), /whole number of cents/);
  assert.throws(() => toCents('abc'), /whole number of cents/);
});
