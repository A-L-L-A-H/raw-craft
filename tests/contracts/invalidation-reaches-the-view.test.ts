import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { craftQueryKeys } from '../../packages/sdk/src/queryKeys.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const BRAIN = path.join(
  ROOT,
  'apps',
  'web',
  'src',
  'features',
  'forge-loom',
  'VisualBrainDagEditor.tsx'
);
const WEBHOOKS = path.join(
  ROOT,
  'apps',
  'web',
  'src',
  'features',
  'control-plane',
  'ControlPlanePanels.tsx'
);

/**
 * A change has to be seen by the view that shows it.
 *
 * The invalidation named a key that the view was not read under, so the
 * view kept showing what it showed before the change — and the operator
 * was told the change had happened.
 */
test('Saving a brain task refreshes the graph of the brain', () => {
  const source = fs.readFileSync(BRAIN, 'utf8');

  // The save of a task.
  const save = source.indexOf('const upsertMutation');
  assert.ok(save !== -1, 'the mutation of the save is there');
  const saveBlock = source.slice(save, source.indexOf('\n  });', save));
  assert.match(
    saveBlock,
    /craftQueryKeys\.controlPlane\.brainDag\(\)/,
    'the graph of the brain is refreshed'
  );

  // The delete of a task.
  const remove = source.indexOf('const deleteMutation');
  assert.ok(remove !== -1, 'the mutation of the delete is there');
  const removeBlock = source.slice(remove, source.indexOf('\n  });', remove));
  assert.match(
    removeBlock,
    /craftQueryKeys\.controlPlane\.brainDag\(\)/,
    'the graph of the brain is refreshed'
  );
});

test('The graph of the brain is read under the key that is invalidated', () => {
  const source = fs.readFileSync(BRAIN, 'utf8');

  // The reader.
  assert.match(
    source,
    /queryKey: craftQueryKeys\.controlPlane\.brainDag\(\)/,
    'the graph is read under the key of the control plane'
  );

  // And the key itself.
  assert.deepEqual(
    craftQueryKeys.controlPlane.brainDag(),
    ['craft', 'control-plane', 'brain', 'dag'],
    'the key of the graph is the one the save invalidates'
  );
});

test('Registering a webhook refreshes the list of the subscribers', () => {
  const source = fs.readFileSync(WEBHOOKS, 'utf8');

  const register = source.indexOf('const registerMutation');
  assert.ok(register !== -1, 'the mutation of the registration is there');
  const block = source.slice(register, source.indexOf('\n  });', register));

  assert.match(
    block,
    /craftQueryKeys\.controlPlane\.webhooks\(workspaceId\)/,
    'the list of the subscribers is refreshed under the key it is read under'
  );
  assert.equal(
    /craftQueryKeys\.controlPlane\.webhooks\(\)/.test(block),
    false,
    'the list is not refreshed under the key of no workspace'
  );
});

test('The list of the subscribers is read under the key that is invalidated', () => {
  const source = fs.readFileSync(WEBHOOKS, 'utf8');

  assert.match(
    source,
    /queryKey: craftQueryKeys\.controlPlane\.webhooks\(workspaceId\)/,
    'the list is read under the key of the workspace'
  );
});
