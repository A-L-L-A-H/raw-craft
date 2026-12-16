import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const MIGRATIONS = path.join(ROOT, 'apps', 'edge-cloudflare', 'migrations');

/**
 * The trace of a span is part of its identity.
 *
 * The span was the key of the row on its own — and a span is only unique
 * inside its trace. So two spans of two traces that happened to carry the
 * same identifier took each other's place, and one of them was gone
 * without a word.
 */
test('The trace of a span is part of its identity', () => {
  const migration = fs.readFileSync(
    path.join(MIGRATIONS, '0004_control_plane_span_trace_key.sql'),
    'utf8'
  );

  assert.match(
    migration,
    /PRIMARY KEY \(span_id, trace_id\)/,
    'the key of a span is the span and the trace of it'
  );
  assert.match(
    migration,
    /INSERT OR IGNORE INTO otel_spans_with_trace/,
    'and the rows that are already there are kept'
  );
});

/**
 * The table of the spans has the key of the span and the trace.
 */
test('The table of the spans has the key of the span and the trace', () => {
  const first = fs.readFileSync(path.join(MIGRATIONS, '0001_control_plane.sql'), 'utf8');

  // The first migration is the one that is already applied, so it is not
  // changed — the key comes with a migration of its own.
  assert.match(first, /span_id TEXT PRIMARY KEY/, 'the first migration holds the old key');

  const names = fs.readdirSync(MIGRATIONS).sort();
  assert.ok(
    names.includes('0004_control_plane_span_trace_key.sql'),
    'and the key comes with a migration of its own'
  );
});
