import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { craftQueryKeys } from '../../packages/sdk/src/queryKeys.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const APP = path.join(ROOT, 'apps', 'web', 'src', 'App.tsx');
const BLOCKS = path.join(ROOT, 'packages', 'blocks', 'src');

/**
 * The interface must not say a change happened when it did not.
 *
 * The message was shown as soon as the change was asked for, so a change
 * the server refused was still announced as done, and the person had no
 * error at all.
 */
test('A message about a change is shown when the change happened', () => {
  const source = fs.readFileSync(APP, 'utf8');

  // Every mutation that says something about a change says it in the
  // callback of a success.
  const toastCalls = [...source.matchAll(/showToast\(/g)];
  assert.ok(toastCalls.length > 0, 'the interface says things');

  // The mutation of the settings and of the add-on both carry a failure
  // handler, so a refused change is reported.
  assert.match(
    source,
    /const updateSettingsMutation = useMutation\([\s\S]*?onError:/,
    'the settings say when they could not be saved'
  );
  assert.match(
    source,
    /const toggleAddonMutation = useMutation\([\s\S]*?onError:/,
    'the world says when it could not be switched'
  );

  // And the message about the world is inside the success of the change.
  const toggleStart = source.indexOf('const toggleWorldActive');
  assert.ok(toggleStart > 0, 'the world can be switched');
  const toggleBlock = source.slice(toggleStart, source.indexOf('const toggleFocusMode', toggleStart));
  assert.match(
    toggleBlock,
    /toggleAddonMutation\.mutate\([\s\S]*?onSuccess:/,
    'the message about the world is shown when the change happened'
  );
});

/**
 * The panels must refresh when what they show changes.
 *
 * The invalidation named the control plane, and the panels are read under
 * the forge loom, so nothing was ever refreshed.
 */
test('The forge loom panels refresh under the keys they are read by', () => {
  const forgeLoomDir = path.join(ROOT, 'apps', 'web', 'src', 'features', 'forge-loom');

  const offenders: string[] = [];
  for (const file of fs.readdirSync(forgeLoomDir)) {
    if (!file.endsWith('.tsx')) continue;
    const source = fs.readFileSync(path.join(forgeLoomDir, file), 'utf8');
    if (source.includes('craftQueryKeys.controlPlane.all')) {
      offenders.push(file);
    }
  }

  assert.deepEqual(
    offenders,
    [],
    'the forge loom panels must invalidate the keys they are read by'
  );

  // The key of the forge loom is a prefix of the keys of its panels, so
  // one invalidation reaches all of them.
  assert.deepEqual(
    [...craftQueryKeys.forgeLoom.all],
    ['craft', 'forge-loom'],
    'the group of the forge loom is the prefix of the keys of its panels'
  );
  for (const key of [
    craftQueryKeys.forgeLoom.status(),
    craftQueryKeys.forgeLoom.pipelines(),
    craftQueryKeys.forgeLoom.evals(),
    craftQueryKeys.forgeLoom.cartridges(),
    craftQueryKeys.forgeLoom.policy(),
    craftQueryKeys.forgeLoom.skills(),
    craftQueryKeys.forgeLoom.mcpServers(),
  ]) {
    assert.equal(
      key.slice(0, 2).join('/'),
      craftQueryKeys.forgeLoom.all.join('/'),
      `${key.join('/')} must be under the group of the forge loom`
    );
  }
});

/**
 * A number that was never read is not shown.
 *
 * The panel wrote down a number, so a workspace whose server could not be
 * reached showed numbers that were never read.
 */
test('A number that was never read is not shown', () => {
  const settings = fs.readFileSync(
    path.join(BLOCKS, 'EnterpriseSettingsBlock.tsx'),
    'utf8'
  );
  assert.equal(
    /modelsSynced \?\? meta\?\.modelsCount \?\? \d+/.test(settings),
    false,
    'the number of models must not be written down'
  );
  assert.equal(
    /addonsLoaded \?\? meta\?\.addonsCount \?\? \d+/.test(settings),
    false,
    'the number of add-ons must not be written down'
  );

  const graph = fs.readFileSync(
    path.join(ROOT, 'apps', 'web', 'src', 'app', 'world', 'scenes', 'EcosystemGraphScene.tsx'),
    'utf8'
  );
  // A count of zero is a count that was read and was nothing. A count
  // that was written down is a number that is not zero.
  assert.equal(
    /recordCounts\[[^\]]+\] \?\? [1-9]\d*/.test(graph),
    false,
    'the number of rows must not be written down'
  );

  const marketplace = fs.readFileSync(
    path.join(ROOT, 'apps', 'web', 'src', 'features', 'marketplace', 'BazaarMarketplaceView.tsx'),
    'utf8'
  );
  assert.equal(
    /installedCount \?\? \d+/.test(marketplace),
    false,
    'the number of modules must not be written down'
  );
});
