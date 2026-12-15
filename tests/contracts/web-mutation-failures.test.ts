import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WEB = path.join(ROOT, 'apps', 'web', 'src');
const BLOCKS = path.join(ROOT, 'packages', 'blocks', 'src');
const UI = path.join(ROOT, 'packages', 'ui', 'src');

/**
 * A change the server refused has to be reported.
 *
 * The mutations that changed the workspace had no handler for a failure,
 * so the server refused the change and the interface said nothing at all.
 * The person saw the button stop turning and no change, with no way of
 * knowing why.
 */
test('Every mutation of the workspace reports a failure', () => {
  const files = [
    path.join(WEB, 'App.tsx'),
    path.join(WEB, 'features', 'addons', 'AddonRegistryManager.tsx'),
    path.join(BLOCKS, 'model-views', 'WorldOperationsQueue.tsx'),
  ];

  const problems: string[] = [];

  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');

    // Every mutation that changes something has a handler for a failure.
    const mutations = source.split('useMutation(').slice(1);
    for (const mutation of mutations) {
      // The mutation ends at the next `});` of its own block.
      const end = mutation.indexOf('\n  });');
      if (end === -1) continue;
      const block = mutation.slice(0, end);
      if (!/onSuccess:/.test(block)) continue;
      if (!/onError:/.test(block)) {
        const name = mutation.slice(0, mutation.indexOf('=')).trim();
        problems.push(`${path.relative(ROOT, file)}: ${name}`);
      }
    }
  }

  assert.deepEqual(
    problems,
    [],
    `every mutation that changes the workspace has to report a failure: ${problems.join(', ')}`
  );
});

/**
 * A number that was never read is not shown.
 *
 * The panels wrote a number down, so a workspace whose server could not be
 * reached showed numbers that were never read.
 */
test('A number that was never read is not shown', () => {
  const files = [
    path.join(WEB, 'features', 'forge-loom', 'ComputeDesktopParityPanel.tsx'),
  ];

  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    assert.equal(
      /endpoints\.length \?\? \d+/.test(source),
      false,
      `${path.relative(ROOT, file)} must not write the number of endpoints down`
    );
    assert.equal(
      /isolatedPackages\.length \?\? \d+/.test(source),
      false,
      `${path.relative(ROOT, file)} must not write the number of packages down`
    );
  }
});

/**
 * The label of a field names the control it stands for.
 */
test('The label of a field names the control it stands for', () => {
  const source = fs.readFileSync(path.join(UI, 'FormPrimitives.tsx'), 'utf8');

  // The label carries an identifier.
  assert.match(source, /htmlFor=\{controlId\}/, 'the label names a control');
  assert.match(source, /React\.useId\(\)/, 'the identifier is made for the field');
  // And the control carries the same one.
  assert.match(
    source,
    /React\.cloneElement\(/,
    'the control of the field carries the identifier of the label'
  );
});

/**
 * A required number is a number the person has to choose.
 *
 * It was checked the way a text is, so it was never reported as missing
 * and the server refused it instead.
 *
 * A zero the person has chosen is a value, though — it used to be
 * reported as missing, so a legitimate zero could not be saved at all.
 */
test('A required number is reported as missing, and a chosen zero is not', () => {
  const source = fs.readFileSync(
    path.join(BLOCKS, 'model-views', 'ModelFormDialog.tsx'),
    'utf8'
  );

  assert.match(
    source,
    /def\.type === 'integer' &&\s*values\[key\] === 0 &&/,
    'a required number of zero is reported as missing'
  );
  assert.match(
    source,
    /!touched\[key\]/,
    'a zero the person has chosen is not reported as missing'
  );
});

/**
 * The count of a group is the count the group really holds.
 *
 * The list of the expansion worlds is cut short, so the header said eight
 * while the footer said seventy two.
 */
test('The count of a group is the count the group really holds', () => {
  const source = fs.readFileSync(
    path.join(WEB, 'app', 'world', 'overlays', 'CommandPalette.tsx'),
    'utf8'
  );

  assert.match(
    source,
    /of \$\{total\} shown/,
    'the header says how many of the group are listed'
  );
});
