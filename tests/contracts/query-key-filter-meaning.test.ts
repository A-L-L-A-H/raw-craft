import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { craftQueryKeys } from '../../packages/sdk/src/queryKeys.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const HOOKS = path.join(ROOT, 'packages', 'blocks', 'src', 'model-views', 'useOrmHooks.ts');

/**
 * A filter of a group has to change what is on screen.
 *
 * The filter was applied by the server, but it was not part of the key
 * the records were cached under — so two searches that asked for
 * different records shared one cache entry, and the filter of the group
 * changed nothing on screen.
 */
test('The filters are part of the key of a search', () => {
  const open = craftQueryKeys.orm.search('harbor.sku', 'ws-studio-zero', undefined, {
    status: 'open',
  });
  const done = craftQueryKeys.orm.search('harbor.sku', 'ws-studio-zero', undefined, {
    status: 'done',
  });

  assert.notDeepEqual(
    open,
    done,
    'two searches that ask for different records have different keys'
  );
  assert.deepEqual(
    open,
    craftQueryKeys.orm.search('harbor.sku', 'ws-studio-zero', undefined, { status: 'open' }),
    'the same search has the same key'
  );
});

test('The order of the filters does not make a new key', () => {
  const one = craftQueryKeys.orm.search('m', 'w', undefined, { b: '2', a: '1' });
  const two = craftQueryKeys.orm.search('m', 'w', undefined, { a: '1', b: '2' });

  assert.deepEqual(
    one,
    two,
    'the same filters in a different order are the same question'
  );
});

test('A search without filters is a search without a filter', () => {
  const without = craftQueryKeys.orm.search('m', 'w');
  const withEmpty = craftQueryKeys.orm.search('m', 'w', undefined, {});

  assert.deepEqual(without, withEmpty, 'an empty filter is no filter');
});

test('The hook of the records reads the filters into the key', () => {
  const source = fs.readFileSync(HOOKS, 'utf8');

  assert.match(
    source,
    /craftQueryKeys\.orm\.search\(model!, workspaceId, opts\?\.search, opts\?\.filters\)/,
    'the hook puts the filters into the key'
  );
});
