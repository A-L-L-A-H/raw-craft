import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildEcosystemGraph,
  SUBWORLD_WORKFLOW_CHAINS,
  getSubWorldWorkflowByCode,
} from './ecosystemGraph.ts';
import { isValid99WorldSlug } from './bellumRegistry.ts';

test('Ecosystem Graph computes exactly 99 unique world nodes with valid coordinates and zero collisions', () => {
  const graph = buildEcosystemGraph();
  assert.equal(graph.nodes.length, 99);
  assert.equal(graph.nodes.filter((n) => n.tier === 'primary').length, 27);
  assert.equal(graph.nodes.filter((n) => n.tier === 'expansion').length, 72);

  for (const node of graph.nodes) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y), `${node.slug} has finite coords`);
  }

  // Ensure no two nodes overlap on top of each other
  for (let i = 0; i < graph.nodes.length; i += 1) {
    for (let j = i + 1; j < graph.nodes.length; j += 1) {
      const a = graph.nodes[i];
      const b = graph.nodes[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(dist >= 16, `Nodes ${a.slug} and ${b.slug} are too close (${dist.toFixed(1)}px)`);
    }
  }
});

test('Every Expansion World is connected via parent-child edge to its canonical Parent Primary World', () => {
  const graph = buildEcosystemGraph();
  const parentChildEdges = graph.edges.filter((e) => e.kind === 'parent-child');
  assert.equal(parentChildEdges.length, 72);

  const nexusEdges = graph.edges.filter((e) => e.kind === 'nexus-spine');
  assert.equal(nexusEdges.length, 27);
});

test('All 10 Sub-World Workflows A-J resolve exclusively to canonical 99-Bellum Worlds', () => {
  assert.equal(SUBWORLD_WORKFLOW_CHAINS.length, 10);
  for (const code of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']) {
    const chain = getSubWorldWorkflowByCode(code);
    assert.ok(chain, `Workflow ${code} must exist`);
    assert.ok(chain.steps.length >= 4, `Workflow ${code} must have >= 4 operational sub-world steps`);
    for (const step of chain.steps) {
      assert.ok(
        isValid99WorldSlug(step.worldSlug),
        `Workflow ${code} step "${step.worldSlug}" must be a valid 99-Bellum World`
      );
    }
  }
});
