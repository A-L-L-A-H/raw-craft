import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CRAFT_COLORS, CRAFT_TOKEN_DESCRIPTIONS } from '@craft/theme';
import { UNIVERSE_WORLDS, getWorldAccessPolicy } from '@craft/kernel';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WIDGETS_PATH = path.join(ROOT, 'apps', 'web', 'src', 'features', 'addons', 'WorldWidgets.tsx');
const RENDERER_PATH = path.join(
  ROOT,
  'apps',
  'web',
  'src',
  'features',
  'addons',
  'WorldAddonRenderer.tsx'
);

/**
 * A widget shows what the workspace holds, not what somebody wrote down.
 *
 * The governance widget named four charters with numbers that named nothing
 * and owners that owned nothing. The circuit widget named three bridges that
 * were made up, while the Nexus recorded the ones that really carried. The
 * palette widget described four colours beside the palette rather than
 * being part of it.
 */
test('The governance widget shows the policy the workspace enforces', () => {
  const source = fs.readFileSync(WIDGETS_PATH, 'utf8');

  // The written-down charters are gone.
  assert.equal(
    source.includes('POL-01'),
    false,
    'the governance widget must not show charters that were written down'
  );
  assert.equal(
    source.includes('Single-Owner World Boundary Charter'),
    false,
    'the governance widget must not show a charter that names nothing'
  );

  // It reads the policy of the worlds.
  assert.match(
    source,
    /getWorldAccessPolicy\(/,
    'the governance widget reads the access policy of the worlds'
  );
  assert.match(
    source,
    /UNIVERSE_WORLDS\.map\(/,
    'the governance widget covers every world'
  );

  // The policy of a world really says who may read and who may write.
  const policy = getWorldAccessPolicy('headquarters');
  assert.ok(policy.authorityOwner.length > 0, 'a policy names its owner');
  assert.ok(policy.rationale.length > 0, 'a policy says why it holds');
  assert.ok(policy.allowedReadRoles.length > 0, 'a policy names who may read');
  assert.equal(UNIVERSE_WORLDS.length, 27, 'the workspace has twenty-seven primary worlds');
});

test('The circuit widget shows the events the Nexus recorded', () => {
  const source = fs.readFileSync(WIDGETS_PATH, 'utf8');

  // The made-up bridges are gone.
  assert.equal(
    source.includes('order.fulfill'),
    false,
    'the circuit widget must not show a relay that was made up'
  );
  assert.equal(
    source.includes('release.published'),
    false,
    'the circuit widget must not show a relay that was made up'
  );
  assert.equal(
    source.includes('approval.granted'),
    false,
    'the circuit widget must not show a relay that was made up'
  );

  // It reads the events the Nexus carried.
  assert.match(
    source,
    /nexusEvents/,
    'the circuit widget reads the events the Nexus recorded'
  );
  assert.match(
    source,
    /event\.fromWorldSlug !== event\.toWorldSlug/,
    'the circuit widget shows the events that crossed between worlds'
  );

  // The events reach the widget.
  const renderer = fs.readFileSync(RENDERER_PATH, 'utf8');
  assert.match(
    renderer,
    /nexusEvents=\{nexusEvents\}/,
    'the events the workspace loaded reach the widget'
  );
});

test('The palette widget reads the palette and its purposes from the contract', () => {
  const source = fs.readFileSync(WIDGETS_PATH, 'utf8');

  // The written-down palette is gone.
  assert.equal(
    source.includes('Void Ink'),
    false,
    'the palette widget must not name the colours beside the palette'
  );
  assert.equal(
    source.includes('Newsprint Paper'),
    false,
    'the palette widget must not name the colours beside the palette'
  );

  // It reads the palette and its descriptions.
  assert.match(
    source,
    /Object\.entries\(CRAFT_COLORS\)/,
    'the palette widget reads the palette of the workspace'
  );
  assert.match(
    source,
    /CRAFT_TOKEN_DESCRIPTIONS\[key\]/,
    'the palette widget reads what each colour is for'
  );

  // Every colour of the palette has a purpose recorded beside it.
  for (const key of Object.keys(CRAFT_COLORS)) {
    assert.ok(
      CRAFT_TOKEN_DESCRIPTIONS[key],
      `the colour '${key}' has no purpose recorded in the contract`
    );
  }
});
