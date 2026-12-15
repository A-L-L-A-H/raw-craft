import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OBSERVABILITY = path.join(ROOT, 'packages', 'ts-observability', 'src', 'index.ts');
const OBSERVATORY_VIEW = path.join(
  ROOT,
  'apps',
  'web',
  'src',
  'features',
  'observatory',
  'ObservatoryTelemetryView.tsx'
);

/**
 * The ninety-fifth percentile is the value at the rank of the
 * ninety-five per cent.
 *
 * The index used to be the number of the spans times ninety-five per
 * cent — which is a rank that starts at one, and it was used as an
 * index that starts at zero. So the value that was reported was one
 * step higher than the percentile, and the smallest of them was the
 * largest of all.
 */
test('The ninety-fifth percentile is the value at the rank of the ninety-five per cent', () => {
  const observability = fs.readFileSync(OBSERVABILITY, 'utf8');
  const view = fs.readFileSync(OBSERVATORY_VIEW, 'utf8');

  for (const [name, source] of [
    ['the shared collector', observability],
    ['the view of the observatory', view],
  ] as const) {
    assert.match(
      source,
      /Math\.ceil\(durations\.length \* 0\.95\) - 1/,
      `${name} reads the rank and turns it into an index`
    );
    assert.doesNotMatch(
      source,
      /Math\.floor\(durations\.length \* 0\.95\)/,
      `${name} does not use the rank as the index`
    );
  }
});
