import assert from 'node:assert/strict';
import test from 'node:test';
import { AddonKernelRegistry } from '@craft/kernel';
import { ALL_CATALOG_ADDONS } from '@craft/addons';
import type { AddonDefinition, ModelDefinition } from '@craft/kernel';
import { buildModelsContract } from '../../tooling/build-model-contract.ts';

/**
 * The models are resolved in the same order whatever the order the
 * add-ons were registered in.
 *
 * The extensions were applied in the order of the identifier of the
 * add-on, but the base models were put in the map in the order they were
 * registered in. So the resolved models — and the contract of the models,
 * which is written from them — depended on the order the add-ons were
 * registered in.
 *
 * So the same workspace produced two different contract files depending
 * on how it was booted, and the Rust core server reads its schema from
 * that file. The contract is what the server trusts, so the two planes
 * could disagree about the shape of a table.
 *
 * This gate watches that the order of the resolved models does not depend
 * on the order of the registration — and it compares the exact list, not
 * the set, because a set does not carry an order at all.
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
      },
    ],
    extensions: [],
  } as unknown as AddonDefinition;
}

/** The names of the models a registry resolves, in the order it resolves them. */
function namesOf(registry: AddonKernelRegistry): string[] {
  return registry.listModels().map((model) => model.name);
}

test('The resolved models are the same list whichever order the add-ons were registered in', () => {
  const addons = [
    addon('addon.charlie', 'world-charlie', 'craft.charlie'),
    addon('addon.alpha', 'world-alpha', 'craft.alpha'),
    addon('addon.bravo', 'world-bravo', 'craft.bravo'),
  ];

  const forward = new AddonKernelRegistry();
  for (const definition of addons) forward.registerAddon(definition);

  const backward = new AddonKernelRegistry();
  for (const definition of [...addons].reverse()) backward.registerAddon(definition);

  assert.deepEqual(
    namesOf(forward),
    namesOf(backward),
    'the resolved models are the same list in the same order'
  );
});

test('The order of the resolved models does not depend on the registration', () => {
  const addons = [
    addon('addon.charlie', 'world-charlie', 'craft.charlie'),
    addon('addon.alpha', 'world-alpha', 'craft.alpha'),
    addon('addon.bravo', 'world-bravo', 'craft.bravo'),
  ];

  const orders: string[][] = [];
  for (const permutation of [
    addons,
    [...addons].reverse(),
    [addons[1], addons[2], addons[0]],
    [addons[2], addons[0], addons[1]],
  ]) {
    const registry = new AddonKernelRegistry();
    for (const definition of permutation) registry.registerAddon(definition);
    orders.push(namesOf(registry));
  }

  for (const order of orders) {
    assert.deepEqual(
      order,
      orders[0],
      'every order of the registration resolves the same list of models'
    );
  }
});

test('The resolved models are held in the order of their name', () => {
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.charlie', 'world-charlie', 'craft.charlie'));
  registry.registerAddon(addon('addon.alpha', 'world-alpha', 'craft.alpha'));
  registry.registerAddon(addon('addon.bravo', 'world-bravo', 'craft.bravo'));

  const names = namesOf(registry);
  assert.deepEqual(
    names,
    [...names].sort(),
    'the models are held in the order of their name'
  );
});

test('The map the registry hands over is in the same order as the list of the models', () => {
  // The map and the list are two ways of asking the same question. They
  // used to answer in two different orders, because the list was built
  // from the map while the map itself was in the order of the
  // registration.
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.charlie', 'world-charlie', 'craft.charlie'));
  registry.registerAddon(addon('addon.alpha', 'world-alpha', 'craft.alpha'));

  assert.deepEqual(
    Array.from(registry.resolveModels().keys()),
    namesOf(registry),
    'the map and the list are in the same order'
  );
});

test('The add-ons of the workspace resolve to the same list in the other order', () => {
  // The real add-ons — a hundred and one of them — registered in the
  // order the workspace uses and in the reverse of it. The list of the
  // models has to be the same list, in the same order.
  const forward = new AddonKernelRegistry();
  for (const definition of ALL_CATALOG_ADDONS) forward.registerAddon(definition);

  const backward = new AddonKernelRegistry();
  for (const definition of [...ALL_CATALOG_ADDONS].reverse()) {
    backward.registerAddon(definition);
  }

  assert.deepEqual(
    namesOf(forward),
    namesOf(backward),
    'the workspace resolves the same models in the same order'
  );
});

test('The contract of the models is written in the order of the models', () => {
  // The contract is what the Rust core server reads its schema from, so
  // the order of the models in it is an order the server sees.
  const kernel = new AddonKernelRegistry();
  for (const definition of ALL_CATALOG_ADDONS) kernel.registerAddon(definition);

  const resolved = namesOf(kernel);
  assert.ok(resolved.length > 0, 'the workspace resolves models');

  // The builder is asked for the contract, and the models of the
  // contract are in the order of the names.
  const contract = buildModelsContract();
  const contractNames = contract.models.map((model) => model.name);

  assert.deepEqual(
    contractNames,
    [...resolved].sort(),
    'the contract holds the models in the order of their name'
  );
});

test('The contract sorts the models itself, whatever the registry hands over', () => {
  // The registry resolves the models in the order of their name, so a
  // builder that simply wrote them down would pass — and the rule would
  // be held by the registry alone.
  //
  // So the builder is handed a registry that hands its models over in
  // the wrong order, and the contract must still be in the order of the
  // names.
  const registry = new AddonKernelRegistry();
  registry.registerAddon(addon('addon.charlie', 'world-charlie', 'craft.charlie'));
  registry.registerAddon(addon('addon.alpha', 'world-alpha', 'craft.alpha'));
  registry.registerAddon(addon('addon.bravo', 'world-bravo', 'craft.bravo'));

  const handedOver = registry.resolveModels();
  const wrongOrder = new Map<string, ModelDefinition>([
    ...Array.from(handedOver.entries()).reverse(),
  ]);
  const shuffled = {
    resolveModels: () => wrongOrder,
    getWorldSlugForModel: (name: string) => registry.getWorldSlugForModel(name),
  } as unknown as AddonKernelRegistry;

  const contract = buildModelsContract(shuffled);
  const contractNames = contract.models.map((model) => model.name);

  assert.deepEqual(
    contractNames,
    ['craft.alpha', 'craft.bravo', 'craft.charlie'],
    'the contract is in the order of the names, not in the order it was handed'
  );
});
