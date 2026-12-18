import assert from 'node:assert/strict';
import test from 'node:test';
import { AddonKernelRegistry } from '@craft/kernel';
import type { AddonDefinition, FieldDefinition } from '@craft/kernel';

/**
 * A caller cannot change the registry through a model it was given.
 *
 * The registry kept the resolved models in a cache and handed that cache
 * out as it was. The fields and the actions of a model were copied
 * shallowly, so a caller that added a column to the model it was given
 * added it to the registry as well — and every later read of the model
 * saw the column that was never declared.
 *
 * So one caller could change the schema of the workspace for everybody
 * else, and the contract of the models — which is what the Rust core
 * server reads its schema from — was written from a poisoned registry.
 *
 * This gate watches that the model a caller is given is a copy, and that
 * the copy does not change what a later call returns.
 */
function addon(id: string, worldSlug: string, modelName: string): AddonDefinition {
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
        tableName: 'craft_probe',
        label: 'Probe',
        pluralLabel: 'Probes',
        workspaceScoped: true,
        recName: 'name',
        fields: {
          name: { type: 'char', label: 'Name' },
        },
        actions: [{ name: 'advance', label: 'Advance' }],
      },
    ],
    extensions: [],
  } as unknown as AddonDefinition;
}

test('A column added to the model of the map is not in the registry', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.first', 'bazaar', 'craft.probe'));

  const models = registry.resolveModels();
  const model = models.get('craft.probe')!;
  (model.fields as Record<string, FieldDefinition>).injected = {
    type: 'char',
    label: 'Injected',
  };

  assert.deepEqual(
    Object.keys(registry.resolveModels().get('craft.probe')!.fields),
    ['name'],
    'the registry does not hold the column the caller added'
  );
});

test('A column added to the model of getModel() is not in the registry', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.first', 'bazaar', 'craft.probe'));

  const model = registry.getModel('craft.probe')!;
  (model.fields as Record<string, FieldDefinition>).injected = {
    type: 'char',
    label: 'Injected',
  };

  assert.deepEqual(
    Object.keys(registry.getModel('craft.probe')!.fields),
    ['name'],
    'a later read of the model does not see the column'
  );
  assert.deepEqual(
    Object.keys(registry.listModels()[0].fields),
    ['name'],
    'and the list of the models does not see it either'
  );
});

test('A column removed from the model of getModel() is still in the registry', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.first', 'bazaar', 'craft.probe'));

  const model = registry.getModel('craft.probe')!;
  delete (model.fields as Record<string, FieldDefinition>).name;

  assert.deepEqual(
    Object.keys(registry.getModel('craft.probe')!.fields),
    ['name'],
    'the registry still holds the column the caller removed'
  );
});

test('A column of the model of listModels() is not in the registry', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.first', 'bazaar', 'craft.probe'));

  const listed = registry.listModels();
  (listed[0].fields as Record<string, FieldDefinition>).injected = {
    type: 'char',
    label: 'Injected',
  };

  assert.deepEqual(
    Object.keys(registry.listModels()[0].fields),
    ['name'],
    'the registry does not hold the column the caller added'
  );
});

test('An action added to the model is not in the registry', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.first', 'bazaar', 'craft.probe'));

  const model = registry.resolveModels().get('craft.probe')!;
  (model.actions as Array<{ name: string; label: string }>).push({
    name: 'injected',
    label: 'Injected',
  });

  assert.deepEqual(
    (registry.getModel('craft.probe')!.actions ?? []).map((action) => action.name),
    ['advance'],
    'the registry does not hold the action the caller added'
  );
});

test('The options of a field of the model are not the options of the registry', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon({
    ...addon('addon.first', 'bazaar', 'craft.probe'),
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
          stage: {
            type: 'selection',
            label: 'Stage',
            options: [{ value: 'open', label: 'Open' }],
          },
        },
      },
    ],
  } as unknown as AddonDefinition);

  const model = registry.getModel('craft.probe')!;
  const options = model.fields.stage.options as Array<{ value: string; label: string }>;
  options.push({ value: 'injected', label: 'Injected' });

  assert.deepEqual(
    registry.getModel('craft.probe')!.fields.stage.options,
    [{ value: 'open', label: 'Open' }],
    'the choices of the field in the registry are not the ones the caller changed'
  );
});

test('A field the extension adds with another type is refused', () => {
  // The type of a field that is already there keeps its type. The
  // extension used to be able to change it silently, while the column in
  // the database kept the old type — so the record was read as the new
  // type and written as the old one, and the two never agreed.
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.base', 'bazaar', 'craft.probe'));

  registry.registerAddon({
    id: 'addon.patch',
    name: 'addon.patch',
    version: '1.0.0',
    depends: [],
    layoutPreset: 'main-rail',
    models: [],
    extensions: [
      {
        inherit: 'craft.probe',
        fields: { name: { type: 'integer', label: 'Name' } },
      },
    ],
  } as unknown as AddonDefinition);

  assert.throws(
    () => registry.resolveModels(),
    /changes the type of "craft\.probe\.name"/,
    'the change of the type is refused'
  );
});

test('An action the extension adds with another label is refused', () => {
  // The action that is already there keeps its label. The extension used
  // to be dropped silently, so the label the workspace showed was the
  // label of the add-on that was registered first — and which one that
  // was depended on the order the add-ons were registered in.
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.base', 'bazaar', 'craft.probe'));

  registry.registerAddon({
    id: 'addon.patch',
    name: 'addon.patch',
    version: '1.0.0',
    depends: [],
    layoutPreset: 'main-rail',
    models: [],
    extensions: [
      {
        inherit: 'craft.probe',
        actions: [{ name: 'advance', label: 'Advance The Stage' }],
      },
    ],
  } as unknown as AddonDefinition);

  assert.throws(
    () => registry.resolveModels(),
    /changes the label of the action "craft\.probe\.advance"/,
    'the change of the label is refused'
  );
});

test('The action the extension adds with the same label is kept', () => {
  // The same label is the same action, so it is not a conflict — the
  // extension is simply saying the same thing.
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.base', 'bazaar', 'craft.probe'));

  registry.registerAddon({
    id: 'addon.patch',
    name: 'addon.patch',
    version: '1.0.0',
    depends: [],
    layoutPreset: 'main-rail',
    models: [],
    extensions: [
      {
        inherit: 'craft.probe',
        actions: [{ name: 'advance', label: 'Advance' }],
      },
    ],
  } as unknown as AddonDefinition);

  const actions = registry.getModel('craft.probe')!.actions ?? [];
  assert.deepEqual(
    actions.map((action) => action.name),
    ['advance'],
    'the action is held once'
  );
  assert.equal(actions[0].label, 'Advance', 'and it keeps its label');
});

test('The field the extension adds with another label is refused', () => {
  // A field that is already there keeps its label too. The label of the
  // column in the workspace used to be the label of the last add-on that
  // touched it — so the same workspace showed two different labels
  // depending on the order the add-ons were registered in.
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.base', 'bazaar', 'craft.probe'));

  registry.registerAddon({
    id: 'addon.patch',
    name: 'addon.patch',
    version: '1.0.0',
    depends: [],
    layoutPreset: 'main-rail',
    models: [],
    extensions: [
      {
        inherit: 'craft.probe',
        fields: { name: { type: 'char', label: 'The Name' } },
      },
    ],
  } as unknown as AddonDefinition);

  assert.throws(
    () => registry.resolveModels(),
    /changes the label of "craft\.probe\.name"/,
    'the change of the label is refused'
  );
});

test('Two extensions that add the same field are refused', () => {
  // The last one used to win silently, so the label of the column was
  // the label of whichever add-on was applied last.
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.base', 'bazaar', 'craft.probe'));

  const extension = (id: string, label: string) =>
    ({
      id,
      name: id,
      version: '1.0.0',
      depends: [],
      layoutPreset: 'main-rail',
      models: [],
      extensions: [
        {
          inherit: 'craft.probe',
          fields: { extra: { type: 'char', label } },
        },
      ],
    }) as unknown as AddonDefinition;

  registry.registerAddon(extension('addon.one', 'Extra One'));
  registry.registerAddon(extension('addon.two', 'Extra Two'));

  assert.throws(
    () => registry.resolveModels(),
    /changes the label of "craft\.probe\.extra"/,
    'the second extension that adds the same field is refused'
  );
});

test('The field the extension adds with the same label is kept', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.base', 'bazaar', 'craft.probe'));

  const extension = (id: string) =>
    ({
      id,
      name: id,
      version: '1.0.0',
      depends: [],
      layoutPreset: 'main-rail',
      models: [],
      extensions: [
        {
          inherit: 'craft.probe',
          fields: { extra: { type: 'char', label: 'Extra' } },
        },
      ],
    }) as unknown as AddonDefinition;

  registry.registerAddon(extension('addon.one'));
  registry.registerAddon(extension('addon.two'));

  const fields = registry.getModel('craft.probe')!.fields;
  assert.equal(fields.extra?.label, 'Extra', 'the field is held with its label');
  assert.equal(fields.extra?.type, 'char', 'and with its type');
});
