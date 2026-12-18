import assert from 'node:assert/strict';
import test from 'node:test';
import { AddonKernelRegistry } from './registry.ts';
import type { AddonDefinition } from './types.ts';

/**
 * The add-on that owns the model the extensions extend.
 *
 * Only one add-on may own a model name — the second one used to win
 * silently — so the model lives in one add-on and the other add-ons only
 * extend it.
 */
function baseAddon(): AddonDefinition {
  return {
    id: 'addon.base',
    name: 'addon.base',
    version: '1.0.0',
    depends: [],
    layoutPreset: 'main-rail',
    models: [
      {
        name: 'craft.probe',
        tableName: 'craft_probe',
        label: 'Probe',
        pluralLabel: 'Probes',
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

/**
 * An add-on that extends the model of the base, and declares no model of
 * its own.
 */
function addonWithExtension(id: string, column: string): AddonDefinition {
  return {
    id,
    name: id,
    version: '1.0.0',
    depends: [],
    layoutPreset: 'main-rail',
    models: [],
    extensions: [
      {
        inherit: 'craft.probe',
        fields: {
          [column]: { type: 'char', label: 'Extra' },
        },
      },
    ],
  } as unknown as AddonDefinition;
}

test('The extensions are applied in the same order whatever the registration order is', () => {
  const first = new AddonKernelRegistry();
  first.registerAddon(baseAddon());
  first.registerAddon(addonWithExtension('addon.alpha', 'ext_alpha'));
  first.registerAddon(addonWithExtension('addon.beta', 'ext_beta'));

  const second = new AddonKernelRegistry();
  second.registerAddon(baseAddon());
  second.registerAddon(addonWithExtension('addon.beta', 'ext_beta'));
  second.registerAddon(addonWithExtension('addon.alpha', 'ext_alpha'));

  const fieldsOf = (registry: AddonKernelRegistry) =>
    Object.keys(registry.getModel('craft.probe')?.fields ?? {});

  assert.deepEqual(
    fieldsOf(first),
    fieldsOf(second),
    'the model is the same whichever order the add-ons were registered in'
  );
});

test('Registering an add-on again does not change the model', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(baseAddon());
  registry.registerAddon(addonWithExtension('addon.alpha', 'ext_alpha'));
  registry.registerAddon(addonWithExtension('addon.beta', 'ext_beta'));

  const before = Object.keys(registry.getModel('craft.probe')?.fields ?? {});

  registry.registerAddon(addonWithExtension('addon.alpha', 'ext_alpha'), {
    replace: true,
  });

  assert.deepEqual(
    Object.keys(registry.getModel('craft.probe')?.fields ?? {}),
    before,
    'the model is the same after the add-on is registered again'
  );
});

/**
 * An extension may not change the type of a field.
 *
 * It used to change it silently, while the column in the database kept
 * the old type — so the record was read as the new type and written as
 * the old one, and the two never agreed.
 */
test('An extension that changes the type of a field is refused', () => {
  const registry = new AddonKernelRegistry();

  const base = addonWithExtension('addon.base', 'amount');
  // The base is registered last, so the patch is applied first and the
  // type of the field is still the one the base declares when the patch
  // is applied — which is the order that is fixed now.
  registry.registerAddon({
    ...base,
    models: [
      {
        name: 'craft.probe',
        tableName: 'craft_probe',
        label: 'Probe',
        pluralLabel: 'Probes',
        workspaceScoped: true,
        recName: 'name',
        fields: {
          name: { type: 'char', label: 'Name' },
          amount: { type: 'integer', label: 'Amount', default: 0 },
        },
      },
    ],
    extensions: [],
  } as unknown as AddonDefinition);

  // The patch extends the model without declaring it again, so the type
  // it finds is the one the base declared.
  const withPatch = {
    id: 'addon.patch',
    name: 'addon.patch',
    version: '1.0.0',
    depends: [],
    layoutPreset: 'main-rail',
    models: [],
    extensions: [
      {
        inherit: 'craft.probe',
        fields: { amount: { type: 'char', label: 'Amount' } },
      },
    ],
  } as unknown as AddonDefinition;

  // The refusal happens when the model is resolved, which is when the
  // extension is applied. The model was never resolved before, so the
  // resolution that carries the refusal is the first one.
  registry.registerAddon(withPatch);
  assert.throws(
    () => registry.resolveModels(),
    /changes the type of "craft\.probe\.amount"/,
    'the change of the type is refused'
  );
});
