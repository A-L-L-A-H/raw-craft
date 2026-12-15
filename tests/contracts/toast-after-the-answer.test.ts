import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const APP = path.join(ROOT, 'apps', 'web', 'src', 'App.tsx');
const RENDERER = path.join(
  ROOT,
  'apps',
  'web',
  'src',
  'features',
  'addons',
  'WorldAddonRenderer.tsx'
);

/**
 * A toast has to wait for the answer of the server.
 *
 * The toast of the industry pack and of the language was shown the moment
 * the change was asked for, so the interface announced the new pack and
 * its worlds even when the server refused the change — and then said the
 * very opposite.
 */
test('The toast of the industry pack is in the answer of the change', () => {
  const source = fs.readFileSync(APP, 'utf8');

  const start = source.indexOf('const selectIndustryPack = useCallback(');
  assert.ok(start !== -1, 'the choice of the pack is there');
  const block = source.slice(start, source.indexOf('\n  );', start));

  // The change is asked for.
  assert.match(block, /updateSettingsMutation\.mutate\(/, 'the change is asked for');

  // The toast is in the answer of it, not before it.
  assert.match(
    block,
    /mutate\([\s\S]*?onSuccess:\s*\(\)\s*=>\s*showToast\(/,
    'the toast is in the answer of the change'
  );

  // And it is not shown on its own any more.
  const outside = block.replace(
    /mutate\([\s\S]*?onSuccess:\s*\(\)\s*=>\s*showToast\([\s\S]*?\),\s*\n\s*\}\s*\)/,
    ''
  );
  assert.equal(
    /showToast\(/.test(outside),
    false,
    'the toast is not shown before the server has answered'
  );
});

test('The toast of the language is in the answer of the change', () => {
  const source = fs.readFileSync(APP, 'utf8');

  const start = source.indexOf('onLocaleChange={(nextLocale) => {');
  assert.ok(start !== -1, 'the change of the language is there');
  const block = source.slice(start, source.indexOf('\n      }}', start));

  assert.match(
    block,
    /onSuccess:\s*\(\)\s*=>\s*showToast\(/,
    'the toast is in the answer of the change'
  );
});

/**
 * A refused install has to be told.
 *
 * The install of the module had no handler for a failure, so a refusal
 * ended as an unhandled rejection: the button returned to its idle state
 * and the interface said nothing at all.
 */
test('A refused install of a module is told', () => {
  const source = fs.readFileSync(RENDERER, 'utf8');

  const start = source.indexOf('const handleInstallNow = async () => {');
  assert.ok(start !== -1, 'the install is there');
  const block = source.slice(start, source.indexOf('\n  };', start));

  assert.match(block, /catch \(err\)/, 'the refusal is caught');
  assert.match(
    block,
    /catch \(err\)[\s\S]*?onNotify\(/,
    'the refusal is told to the operator'
  );
});
