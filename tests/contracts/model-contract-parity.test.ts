import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftKernel } from '@craft/addons';
import { readModelContract } from '../../tooling/build-model-contract.ts';

/**
 * The contract of the models has to be the models the workspace keeps.
 *
 * The models were written down in the add-on packages, which are TypeScript,
 * so a server written in another language could not read them. The contract
 * holds them after every extension has been merged, and it is generated from
 * the live registry, so it cannot drift. These checks hold it to that.
 */
test('The contract holds every model the workspace keeps', () => {
  const kernel = createCraftKernel();
  const registry = kernel.resolveModels();
  const contract = readModelContract();

  assert.equal(
    contract.models.length,
    registry.size,
    'the contract holds as many models as the registry resolves'
  );
  assert.ok(contract.models.length >= 120, 'the workspace keeps a hundred and twenty models');
});

test('Every model of the contract matches the registry', () => {
  const kernel = createCraftKernel();
  const registry = kernel.resolveModels();
  const contract = readModelContract();

  for (const model of contract.models) {
    const live = registry.get(model.name);
    assert.ok(live, `the registry holds '${model.name}'`);

    assert.equal(model.tableName, live!.tableName, `the table of '${model.name}'`);
    assert.equal(model.recName, live!.recName, `the record field of '${model.name}'`);
    assert.equal(model.workspaceScoped, live!.workspaceScoped, `the scope of '${model.name}'`);

    // Every field of the registry is in the contract, with its own type.
    const fieldNames = Object.keys(live!.fields).sort();
    assert.deepEqual(
      Object.keys(model.fields).sort(),
      fieldNames,
      `the fields of '${model.name}' are the same in the contract`
    );

    for (const [field, def] of Object.entries(live!.fields)) {
      assert.equal(
        model.fields[field].type,
        def.type,
        `the type of '${model.name}.${field}'`
      );
      assert.equal(
        model.fields[field].label,
        def.label,
        `the label of '${model.name}.${field}'`
      );
    }
  }
});

test('The contract holds the extensions already merged in', () => {
  const kernel = createCraftKernel();
  const registry = kernel.resolveModels();
  const contract = readModelContract();

  // An extension adds a column to a model that another add-on owns. The
  // contract holds the model after the extension, so the column is there.
  let extendedModels = 0;
  for (const addon of kernel.listAddons()) {
    for (const ext of addon.extensions ?? []) {
      extendedModels += 1;
      const model = contract.models.find((m) => m.name === ext.inherit);
      assert.ok(model, `the contract holds the extended model '${ext.inherit}'`);
      for (const field of Object.keys(ext.fields ?? {})) {
        assert.ok(
          model!.fields[field],
          `the contract holds the added column '${ext.inherit}.${field}'`
        );
      }
    }
  }

  assert.ok(extendedModels > 0, 'the workspace has extensions to merge');
  assert.ok(
    registry.size >= extendedModels,
    'the registry holds every model the extensions touch'
  );
});
