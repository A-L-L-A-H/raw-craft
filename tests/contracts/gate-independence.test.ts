import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * A gate does not lean on what another gate did.
 *
 * The collector of the spans is shared by the whole process — so a gate
 * that counts the spans of the collector counts the spans of every other
 * gate too.
 *
 * So one gate passed on the machine and failed in the build, because the
 * build runs the files in parallel and another gate had offered a span
 * before it. And the failure looked like a failure of the work — when
 * it was a failure of the gate.
 *
 * So a gate that touches a collector of the process has to count the
 * spans of its own, and not the count of everybody's.
 */

/**
 * The collectors of the process — the state that is shared.
 *
 * A gate that counts one of these absolutely is counting the work of
 * every other gate as well.
 */
const SHARED_COLLECTORS: Array<{
  /** The collector, and how it is named. */
  name: string;
  /** The pattern of a counting that is not its own. */
  absoluteCount: RegExp;
}> = [
  {
    name: 'the collector of the spans',
    absoluteCount: /assert\.equal\(\s*\w+\.totalSpans\s*,\s*\d+\s*\)/,
  },
  {
    name: 'the collector of the spans of the browser',
    absoluteCount: /assert\.equal\(\s*\w+\.totalSpans\s*,\s*\d+\s*\)/,
  },
];

test('A gate does not count the spans of everybody', () => {
  const gatesDir = path.join(ROOT, 'tests', 'contracts');
  const problems: string[] = [];

  for (const file of fs.readdirSync(gatesDir)) {
    if (!file.endsWith('.test.ts')) continue;
    const source = fs.readFileSync(path.join(gatesDir, file), 'utf8');

    // A gate that does not touch the collector at all is not the
    // concern of this gate.
    const touchesCollector = /tsApiTelemetry|browserTelemetryCollector/.test(source);
    if (!touchesCollector) continue;

    for (const collector of SHARED_COLLECTORS) {
      const matches = source.match(collector.absoluteCount);
      if (matches) {
        problems.push(
          `${file}: ${matches.length} — it counts ${collector.name} absolutely, and the count is of every gate that ran before it`
        );
      }
    }
  }

  assert.deepEqual(
    problems,
    [],
    `a gate counts the spans of its own, and not the count of everybody's: ${problems.join(' | ')}`
  );
});

/**
 * The collector is really shared.
 *
 * So the rule of the gate above is not a rule about a thing that does
 * not exist — the collector of the spans is one object for the whole
 * process, and every gate that offers a span adds to it.
 */
test('The collector is really shared', async () => {
  const { tsApiTelemetry } = await import('../../apps/api/src/observability/telemetry.ts');
  const { browserTelemetryCollector } = await import('@craft/ts-observability');

  const serverBefore = tsApiTelemetry.listRecentSpans(800).length;
  const browserBefore = browserTelemetryCollector.listRecentSpans(800).length;

  // A span offered to the collector of the browser.
  browserTelemetryCollector.recordSpan({
    spanId: 'span-shared-probe',
    traceId: 'trace-shared-probe',
    serviceName: '@craft/web',
    plane: 'browser-web',
    operationName: 'GET /api/bootstrap',
    kind: 'client',
    statusCode: 'OK',
    durationMs: 1,
    startTimeIso: new Date().toISOString(),
    attributes: {},
  } as never);

  assert.equal(
    browserTelemetryCollector.listRecentSpans(800).length,
    browserBefore + 1,
    'the collector of the browser holds the span that was offered'
  );
  assert.equal(
    tsApiTelemetry.listRecentSpans(800).length,
    serverBefore,
    'and it is the collector of the browser — the one of the server is another'
  );
});
