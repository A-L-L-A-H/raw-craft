import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const D1 = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'd1Store.ts');
const CORE = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'controlPlaneCore.ts');

/**
 * The summary of the spans has to count every span.
 *
 * It used to count the last two hundred of them, so the numbers were
 * smaller the more spans there were — and the store in memory counted
 * them all, so the same workspace reported two different numbers
 * depending on where its spans were held.
 */
test('The summary counts every span, not only the ones that are shown', () => {
  const d1 = fs.readFileSync(D1, 'utf8');

  assert.match(
    d1,
    /FROM otel_spans`\s*\)\s*\.first/,
    'the counts come from a query over every span'
  );
  assert.match(
    d1,
    /COUNT\(\*\) AS total_spans/,
    'and they count them all'
  );
  assert.match(
    d1,
    /SELECT DISTINCT service_name FROM otel_spans/,
    'the services are of every span too'
  );
});

test('The store in memory counts every span as well', () => {
  const core = fs.readFileSync(CORE, 'utf8');

  assert.match(
    core,
    /const totalSpans = this\.spans\.length;/,
    'the counts come from every span'
  );
  assert.match(
    core,
    /listOtelSpans\(limit = 600\)/,
    'and the spans are not cut to a handful'
  );
});
