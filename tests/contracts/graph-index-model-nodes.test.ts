import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftKernel } from '@craft/addons';
import { buildMonorepoKnowledgeGraph } from '../../tooling/graph-index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The index of the workspace holds the models the workspace keeps.
 *
 * The indexer looked for the add-on packs in `packages/ts-addons` — a
 * folder that does not exist in this workspace, because the packs live in
 * `packages/addons`. So it read nothing, `byKind` had no `model` key at
 * all, and the graph that the Observatory reads held zero model nodes.
 *
 * The filter of the Observatory offers `model` as a kind, and it was
 * always empty — a filter that offers a kind that is never there is a
 * filter that lies about what the workspace keeps.
 *
 * So the index is built here, and it is compared against the registry of
 * the add-ons — the thing that really holds the models.
 */
test('The index holds a node for every model the workspace keeps', () => {
  const snapshot = buildMonorepoKnowledgeGraph(ROOT);

  // The count the Observatory shows is read from here.
  const modelCount = snapshot.stats.byKind.model ?? 0;
  assert.ok(
    modelCount > 0,
    'the index holds model nodes — the Observatory filters by them'
  );

  // The registry is the thing that holds the models, so the index is
  // compared against it.
  const registry = createCraftKernel().resolveModels();
  assert.ok(registry.size > 0, 'the workspace keeps models');

  assert.equal(
    modelCount,
    registry.size,
    `the index holds every model the registry resolves — it holds ${modelCount} of ${registry.size}`
  );

  // And it holds the model itself, not only a count of them.
  const modelNodes = snapshot.nodes.filter((n) => n.kind === 'model');
  for (const name of registry.keys()) {
    const node = modelNodes.find((n) => n.id === `model:${name}`);
    assert.ok(node, `the index holds a node for the model '${name}'`);
    assert.equal(node.label, name, `the node of '${name}' is named after it`);
    assert.equal(node.group, 'sqlite-orm', `the node of '${name}' is a model of the ORM`);
  }
});

/**
 * The models of the packs are the models the workspace keeps.
 *
 * The count alone could be right by accident — a node of the wrong kind
 * could stand in for a model. So the names are compared one by one.
 */
test('The index holds exactly the models of the registry', () => {
  const snapshot = buildMonorepoKnowledgeGraph(ROOT);

  const registry = createCraftKernel().resolveModels();
  const expected = [...registry.keys()].sort();
  const actual = snapshot.nodes
    .filter((n) => n.kind === 'model')
    .map((n) => n.id.replace(/^model:/, ''))
    .sort();

  assert.deepEqual(
    actual,
    expected,
    'the models of the index are the models of the registry'
  );
});

/**
 * The model of a pack says where it is written.
 *
 * The Observatory shows the file of a node when one is selected. A model
 * without a file cannot be traced back to the pack that declares it, so
 * the graph would hold a model that nobody could find.
 */
test('Every model of the index says which file declares it', () => {
  const snapshot = buildMonorepoKnowledgeGraph(ROOT);

  const modelNodes = snapshot.nodes.filter((n) => n.kind === 'model');
  const withoutFile = modelNodes.filter((n) => !n.filePath);
  assert.deepEqual(
    withoutFile.map((n) => n.id),
    [],
    'every model of the index says which file declares it'
  );

  // And the file it names is really there, and is inside the workspace.
  for (const node of modelNodes) {
    assert.ok(node.filePath, `the model '${node.id}' names its file`);
    const abs = path.resolve(ROOT, node.filePath);
    assert.ok(
      abs.startsWith(path.resolve(ROOT) + path.sep),
      `the file of '${node.id}' is inside the workspace`
    );
    assert.ok(
      fs.existsSync(abs),
      `the file of '${node.id}' is really there: ${node.filePath}`
    );
  }
});

/**
 * The data plane serves the models, so the graph says so.
 *
 * The edge is what the Observatory draws: without it the model stands
 * alone in the graph, with nothing under it and nothing above it.
 */
test('The data plane is connected to the models of the workspace', () => {
  const snapshot = buildMonorepoKnowledgeGraph(ROOT);

  const served = new Set(
    snapshot.edges
      .filter((e) => e.kind === 'uses_model' && e.from === 'service:@craft/api')
      .map((e) => e.to)
  );

  const registry = createCraftKernel().resolveModels();
  for (const name of registry.keys()) {
    assert.ok(
      served.has(`model:${name}`),
      `the data plane serves the model '${name}'`
    );
  }
});
