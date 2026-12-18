import assert from 'node:assert/strict';
import test from 'node:test';
import { AddonKernelRegistry } from '@craft/kernel';
import { ALL_CATALOG_ADDONS } from '@craft/addons';
import type { AddonDefinition } from '@craft/kernel';

/**
 * A name that is already taken is refused, and the add-on that is refused
 * is named.
 *
 * The registry refused a duplicate Add-On id, but it did not refuse a
 * duplicate model name and it did not refuse a duplicate world slug. So
 * the second add-on won silently: the model of the first add-on was
 * replaced by the model of the second one, and the world of a slug was
 * the world of the add-on that was registered last.
 *
 * So the same add-ons produced a different workspace depending on the
 * order they were registered in — and nothing said so. The world of a
 * model is read by the access policy, so the two workspaces did not even
 * agree about who may read what.
 *
 * This gate watches that the second add-on is refused, and that the
 * refusal names the add-ons and the model or the world.
 */
function addon(
  id: string,
  worldSlug: string,
  modelName: string,
  tableName: string
): AddonDefinition {
  return {
    id,
    name: id,
    version: '1.0.0',
    worldSlug,
    depends: [],
    layoutPreset: 'main-rail',
    models: [
      {
        name: modelName,
        tableName,
        label: 'Work Item',
        pluralLabel: 'Work Items',
        workspaceScoped: true,
        recName: 'name',
        fields: {
          name: { type: 'char', label: 'Name' },
        },
      },
    ],
    extensions: [],
  } as unknown as AddonDefinition;
}

test('Two add-ons that declare the same model are refused', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.first', 'bazaar', 'craft.work_item', 'craft_work_items'));

  assert.throws(
    () =>
      registry.registerAddon(
        addon('addon.other', 'mission-yard', 'craft.work_item', 'craft_work_items')
      ),
    /Duplicate model "craft\.work_item"/,
    'the second add-on that declares the same model is refused'
  );
});

test('The refusal of a duplicate model names both add-ons', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.first', 'bazaar', 'craft.work_item', 'craft_work_items'));

  let message = '';
  try {
    registry.registerAddon(
      addon('addon.other', 'mission-yard', 'craft.work_item', 'craft_work_items')
    );
  } catch (err) {
    message = err instanceof Error ? err.message : String(err);
  }

  assert.match(message, /addon\.other/, 'the refusal names the add-on that was refused');
  assert.match(message, /addon\.first/, 'and the add-on that owns the model');
  assert.match(message, /craft\.work_item/, 'and the model itself');
});

test('The order the add-ons are registered in does not decide the owner of a model', () => {
  // The same two add-ons, registered in the two orders. There is no
  // order in which one of them silently wins — the second one is always
  // refused, so the first one keeps the model.
  const first = new AddonKernelRegistry();
  first.registerAddon(addon('addon.first', 'bazaar', 'craft.work_item', 'craft_work_items'));
  assert.throws(
    () =>
      first.registerAddon(
        addon('addon.other', 'mission-yard', 'craft.work_item', 'craft_work_items')
      ),
    /Duplicate model/
  );

  const second = new AddonKernelRegistry();
  second.registerAddon(
    addon('addon.other', 'mission-yard', 'craft.work_item', 'craft_work_items')
  );
  assert.throws(
    () =>
      second.registerAddon(
        addon('addon.first', 'bazaar', 'craft.work_item', 'craft_work_items')
      ),
    /Duplicate model/
  );

  // And the world of the model is the world of the add-on that owns it —
  // in both orders the owner is the one that was registered first.
  assert.equal(first.getWorldSlugForModel('craft.work_item'), 'bazaar');
  assert.equal(second.getWorldSlugForModel('craft.work_item'), 'mission-yard');
});

test('Two add-ons that claim the same world are refused', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.first', 'mission-yard', 'craft.one', 'craft_one'));

  assert.throws(
    () => registry.registerAddon(addon('addon.other', 'mission-yard', 'craft.two', 'craft_two')),
    /Duplicate World slug "mission-yard"/,
    'the second add-on that claims the same world is refused'
  );
});

test('The refusal of a duplicate world names both add-ons', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.first', 'mission-yard', 'craft.one', 'craft_one'));

  let message = '';
  try {
    registry.registerAddon(addon('addon.other', 'mission-yard', 'craft.two', 'craft_two'));
  } catch (err) {
    message = err instanceof Error ? err.message : String(err);
  }

  assert.match(message, /addon\.other/, 'the refusal names the add-on that was refused');
  assert.match(message, /addon\.first/, 'and the add-on that owns the world');
  assert.match(message, /mission-yard/, 'and the world itself');
});

test('The world of a slug belongs to the add-on that was registered first', () => {
  // The world of a slug used to be the world of the add-on that was
  // registered last, so the same add-ons gave two different worlds
  // depending on the order they were registered in.
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.first', 'mission-yard', 'craft.one', 'craft_one'));

  assert.throws(() =>
    registry.registerAddon(addon('addon.other', 'mission-yard', 'craft.two', 'craft_two'))
  );

  assert.equal(
    registry.getAddonByWorldSlug('mission-yard')?.id,
    'addon.first',
    'the add-on that owns the world keeps it'
  );
});

test('One add-on that declares the same model twice is refused', () => {
  const registry = new AddonKernelRegistry();
  const single = addon('addon.twice', 'bazaar', 'craft.work_item', 'craft_work_items');
  const twice = {
    ...single,
    models: [...(single.models ?? []), ...(single.models ?? [])],
  } as unknown as AddonDefinition;

  assert.throws(
    () => registry.registerAddon(twice),
    /Duplicate model "craft\.work_item"/,
    'the add-on that declares the same model twice is refused'
  );
});

test('An add-on that replaces itself keeps its own names', () => {
  // Replacing an add-on is how the workspace installs a newer version of
  // it. The add-on owns its model, so replacing it must not be refused
  // against itself.
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.first', 'bazaar', 'craft.work_item', 'craft_work_items'));

  registry.registerAddon(
    addon('addon.first', 'bazaar', 'craft.work_item', 'craft_work_items'),
    { replace: true }
  );

  assert.equal(
    registry.getWorldSlugForModel('craft.work_item'),
    'bazaar',
    'the add-on that replaced itself still owns its model'
  );
});

test('The add-ons of the workspace do not collide with each other', () => {
  // The refusal is only worth having if the workspace itself passes it.
  // So the real add-ons are registered here — a hundred and one of them
  // — and a collision among them fails this gate.
  const registry = new AddonKernelRegistry();

  for (const addonDefinition of ALL_CATALOG_ADDONS) {
    registry.registerAddon(addonDefinition);
  }

  assert.equal(
    registry.listAddons().length,
    ALL_CATALOG_ADDONS.length,
    'every add-on of the workspace is registered'
  );
});
