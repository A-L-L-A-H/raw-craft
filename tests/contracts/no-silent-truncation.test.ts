import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

function walk(dir: string, exts = /\.(ts|tsx)$/): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, exts));
    } else if (exts.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * A collection of records that is cut short without a word looks complete.
 *
 * The marketplace catalogue, the knowledge graph node list, the trace list and
 * the anomaly list were all sliced to a fixed length and rendered as if they
 * were the whole thing, so an operator could not tell there was more to see.
 *
 * A slice that shortens a single label, such as a digest preview, is not a
 * truncated collection and is not covered here.
 */
test('No collection of records in the web app is truncated without saying so', () => {
  const offenders: string[] = [];

  for (const file of walk(path.join(ROOT, 'apps', 'web', 'src'))) {
    if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue;
    const source = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);

    // The collections the audit found truncated by a fixed length.
    const collections = [
      'filteredCatalog',
      'filteredNodes',
      'snapshot.anomalies',
      'tracesData.traces',
      'edges',
      'filteredTraces',
    ];

    for (const name of collections) {
      const sliceRe = new RegExp(`${name.replace('.', '\\.')}\\.slice\\(\\s*0\\s*,\\s*(\\d+)\\s*\\)`, 'g');
      let match: RegExpExecArray | null;
      while ((match = sliceRe.exec(source)) !== null) {
        const limit = Number(match[1]);
        // A small limit on a decorative list is a design choice; the ones that
        // hid a collection are the ones this gate covers.
        if (limit < 10) continue;
        const statesTheCount = /(not listed|not drawn|are not listed|more \w+)/i.test(source);
        if (!statesTheCount) {
          offenders.push(`${rel}: ${name}.slice(0, ${limit}) hides a collection`);
        }
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `a truncated collection must state that it is truncated:\n${offenders.join('\n')}`
  );
});

test('The marketplace and the node list page instead of cutting the list short', () => {
  const bazaar = fs.readFileSync(
    path.join(ROOT, 'apps', 'web', 'src', 'features', 'marketplace', 'BazaarMarketplaceView.tsx'),
    'utf8'
  );
  assert.match(bazaar, /CraftPagination/, 'the catalogue must be paged');
  assert.match(
    bazaar,
    /filteredCatalog\.length > catalogPageSize/,
    'the catalogue must state when there is more than one page'
  );
  assert.match(
    bazaar,
    /pagedCatalog/,
    'the catalogue must render the page, not a fixed slice'
  );

  const observatory = fs.readFileSync(
    path.join(
      ROOT,
      'apps',
      'web',
      'src',
      'features',
      'observatory',
      'ObservatoryTelemetryView.tsx'
    ),
    'utf8'
  );
  assert.match(observatory, /CraftPagination/, 'the node list must be paged');
  assert.match(
    observatory,
    /more edges are not drawn/,
    'the graph must state that it does not draw every edge'
  );
  assert.match(
    observatory,
    /more traces are not listed/,
    'the trace list must state that it does not list every trace'
  );
});
