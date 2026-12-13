import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TUI_DIR = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src');
const BRAIN_DIR = path.join(ROOT, 'brain');

/**
 * The interface has to show what the graph of the brain says.
 *
 * The crate that reads the brain was written with a function for the graph,
 * a function for the search, a function for the queue of what is ready to
 * be worked on and a function for the cycles, and none of them was called
 * outside the tests of the crate itself. The interface read the index
 * alone, so the cycles and the queue were never shown.
 */
test('The interface reads the graph, the search and the queue of the brain', () => {
  const app = fs.readFileSync(path.join(TUI_DIR, 'app.rs'), 'utf8');

  assert.match(
    app,
    /use craft_brain_core::\{[^}]*load_brain_graph/,
    'the interface reads the graph of the brain'
  );
  assert.match(
    app,
    /use craft_brain_core::\{[^}]*search_brain_tasks/,
    'the interface searches the tasks with the crate'
  );
  assert.match(
    app,
    /use craft_brain_core::\{[^}]*ready_queue_tasks/,
    'the interface reads the queue of what is ready'
  );
  assert.match(
    app,
    /use craft_brain_core::\{[^}]*graph_cycles/,
    'the interface reads the cycles of the graph'
  );
});

test('The interface shows the graph of the brain, not only the index', () => {
  const ui = fs.readFileSync(path.join(TUI_DIR, 'ui.rs'), 'utf8');

  assert.match(
    ui,
    /Brain Graph \(Ready Queue · Cycles\)/,
    'the interface shows the ready queue and the cycles'
  );
  assert.match(ui, /state\.ready_tasks\(\)/, 'the ready queue is shown');
  assert.match(ui, /state\.cycles\(\)/, 'the cycles are shown');
});

test('The interface searches the tasks with the crate of the brain', () => {
  const app = fs.readFileSync(path.join(TUI_DIR, 'app.rs'), 'utf8');

  assert.match(
    app,
    /pub\(crate\) fn visible_tasks/,
    'the interface reads the tasks that are shown'
  );

  // The search is read by the crate, so a query that finds a task on the
  // TypeScript side finds it here as well.
  const visible = app.slice(
    app.indexOf('pub(crate) fn visible_tasks'),
    app.indexOf('pub(crate) fn ready_tasks')
  );
  assert.match(visible, /search_brain_tasks\(/, 'the crate does the search');
  assert.match(visible, /BrainTaskQuery/, 'the query is the one of the crate');
});

/**
 * The functions of the crate have to be reached.
 *
 * A function that is written and never called is a function that was
 * never finished.
 */
test('Every function of the crate of the brain is reached by something', () => {
  const crate = fs.readFileSync(
    path.join(ROOT, 'crates', 'craft-brain-core', 'src', 'lib.rs'),
    'utf8'
  );

  const functions = [
    'load_brain_index',
    'load_brain_graph',
    'search_brain_tasks',
    'ready_queue_tasks',
    'graph_cycles',
  ];

  // Where the functions are called from, outside the crate itself.
  const callers = [
    path.join(TUI_DIR, 'app.rs'),
    path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'index.ts'),
    path.join(ROOT, 'packages', 'brain-engine', 'src', 'index.ts'),
  ];

  for (const fn of functions) {
    // The function is written in the crate.
    assert.match(
      crate,
      new RegExp(`pub fn ${fn}\\b`),
      `the crate has ${fn}`
    );

    // It is called from outside the crate.
    const reached = callers.some((caller) => {
      if (!fs.existsSync(caller)) return false;
      return fs.readFileSync(caller, 'utf8').includes(fn);
    });
    assert.ok(reached, `nothing outside the crate calls ${fn}`);
  }
});

/**
 * The graph the interface reads has to be the one the workspace compiles.
 */
test('The graph the interface reads is the one the workspace compiles', () => {
  const graph = JSON.parse(fs.readFileSync(path.join(BRAIN_DIR, 'graph.json'), 'utf8')) as {
    nodes: unknown[];
    edges: unknown[];
    cycles: unknown[];
    readyQueue: string[];
  };

  assert.ok(Array.isArray(graph.nodes), 'the graph has its nodes');
  assert.ok(Array.isArray(graph.edges), 'the graph has its edges');
  assert.ok(Array.isArray(graph.cycles), 'the graph has its cycles');
  assert.ok(Array.isArray(graph.readyQueue), 'the graph has its ready queue');

  // The crate reads the same fields.
  const crate = fs.readFileSync(
    path.join(ROOT, 'crates', 'craft-brain-core', 'src', 'lib.rs'),
    'utf8'
  );
  for (const field of ['nodes', 'edges', 'cycles', 'ready_queue']) {
    assert.match(
      crate,
      new RegExp(field),
      `the crate reads the ${field} of the graph`
    );
  }
});
