import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const APP_TELEMETRY = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'telemetry',
  'otel.go'
);
const SHARED_TELEMETRY = path.join(ROOT, 'packages', 'go-otel', 'otel.go');

function bodyOf(source: string, name: string): string {
  const start = source.indexOf(`func ${name}(`);
  assert.ok(start !== -1, `${name} is there`);
  const end = source.indexOf('\n}', start);
  return source.slice(start, end + 2);
}

/**
 * The two copies of the summary are the same copy.
 *
 * The shared package and the control plane each hold a copy of the
 * reading of a span — and the copies drifted. The names of the services
 * were ordered in one and not in the other, and the nanoseconds of a
 * span were read in one shape in one and in another shape in the other.
 * So the services that import the shared package answered with a
 * different order every time, and every span of them was reported with
 * no length at all.
 */
test('The two copies of the summary are the same copy', () => {
  const app = fs.readFileSync(APP_TELEMETRY, 'utf8');
  const shared = fs.readFileSync(SHARED_TELEMETRY, 'utf8');

  for (const name of ['unixNano', 'spanStatus', 'spanDurationMs']) {
    assert.equal(
      bodyOf(app, name),
      bodyOf(shared, name),
      `${name} is read the same way in the two copies`
    );
  }
});

/**
 * The names of the services are ordered in both copies.
 */
test('The names of the services are ordered in both copies', () => {
  for (const [name, file] of [
    ['the control plane', APP_TELEMETRY],
    ['the shared package', SHARED_TELEMETRY],
  ] as const) {
    const source = fs.readFileSync(file, 'utf8');
    assert.match(source, /sort\.Strings\(svcList\)/, `${name} orders the names`);
  }
});
