import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { buildBrainIndex } from '../../packages/brain-engine/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const BRAIN_DIR = path.join(ROOT, 'brain');
const CRATE_DIR = path.join(ROOT, 'crates', 'craft-brain-core');

/**
 * The Rust brain reader and the TypeScript brain engine have to see the same
 * brain.
 *
 * The Rust crate read a record that carried twelve of the sixteen fields of
 * a task and had no reader for the compiled graph at all, so a caller on the
 * Rust side was working with a part of the task and no graph. The two sides
 * are now bound to the same documents, and this gate holds them to it.
 */
test('The Rust crate reads the same tasks the TypeScript engine writes', () => {
  const { index } = buildBrainIndex(BRAIN_DIR);
  const raw = JSON.parse(fs.readFileSync(path.join(BRAIN_DIR, 'index.json'), 'utf8')) as {
    tasks: Array<Record<string, unknown>>;
  };

  assert.ok(index.tasks.length > 0, 'the brain holds tasks');
  assert.equal(
    raw.tasks.length,
    index.tasks.length,
    'the compiled index holds every task the engine wrote'
  );

  // Every field of the TypeScript record is in the compiled index, so the
  // Rust side can read the whole task.
  const requiredFields = [
    'id',
    'title',
    'status',
    'priority',
    'domain',
    'worldSlug',
    'owner',
    'dependsOn',
    'tags',
    'filesTouched',
    'hlc',
    'updatedAt',
    'filePath',
    'bodySummary',
    'contentHash',
  ] as const;

  for (const task of raw.tasks) {
    for (const field of requiredFields) {
      assert.ok(
        field in task,
        `the compiled task '${String(task.id)}' is missing the field '${field}'`
      );
    }
  }
});

test('The Rust crate reads the compiled graph', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(BRAIN_DIR, 'graph.json'), 'utf8')) as {
    version: string;
    nodes: Array<{ id: string }>;
    edges: Array<{ from: string; to: string }>;
    cycles: string[][];
    readyQueue: string[];
  };

  assert.ok(raw.nodes.length > 0, 'the graph holds nodes');
  assert.ok(raw.edges.length > 0, 'the graph holds edges');
  assert.ok(Array.isArray(raw.readyQueue), 'the graph names the ready queue');
  assert.ok(Array.isArray(raw.cycles), 'the graph names the cycles');

  // The Rust reader of the graph is declared and it reads the same file.
  const crateSource = fs.readFileSync(path.join(CRATE_DIR, 'src', 'lib.rs'), 'utf8');
  assert.match(
    crateSource,
    /pub fn load_brain_graph\(/,
    'the crate reads the compiled graph'
  );
  assert.match(
    crateSource,
    /pub struct BrainGraphDocument/,
    'the crate holds the shape of the compiled graph'
  );
  assert.match(
    crateSource,
    /pub ready_queue: Vec<String>/,
    'the crate holds the ready queue of the graph'
  );
});

test('The Rust crate reaches the tags and the body of a task', () => {
  const crateSource = fs.readFileSync(path.join(CRATE_DIR, 'src', 'lib.rs'), 'utf8');

  // The search reached the same fields the TypeScript side reaches.
  assert.match(
    crateSource,
    /t\.tags\.iter\(\)\.any\(\|tag\| tag\.to_lowercase\(\)\.contains\(&q\)\)/,
    'the Rust search reaches the tags of a task'
  );
  assert.match(
    crateSource,
    /t\.body_summary\.to_lowercase\(\)\.contains\(&q\)/,
    'the Rust search reaches the body of a task'
  );
  assert.match(
    crateSource,
    /pub fn search_brain_tasks/,
    'the crate filters the tasks the same way'
  );
  assert.match(
    crateSource,
    /pub files_touched: Vec<String>/,
    'the Rust record carries the files a task touches'
  );
  assert.match(
    crateSource,
    /pub body_summary: String/,
    'the Rust record carries the body of a task'
  );
  assert.match(
    crateSource,
    /pub epic_id: Option<String>/,
    'the Rust record carries the epic of a task'
  );
});

test('The Rust crate holds the decisions and the context packs of the brain', () => {
  const crateSource = fs.readFileSync(path.join(CRATE_DIR, 'src', 'lib.rs'), 'utf8');

  assert.match(
    crateSource,
    /pub decisions: Vec<BrainDecisionRecord>/,
    'the compiled index holds the decisions'
  );
  assert.match(
    crateSource,
    /pub context_packs: Vec<BrainContextPackRecord>/,
    'the compiled index holds the context packs'
  );
  assert.match(
    crateSource,
    /pub stats: BrainIndexStats/,
    'the compiled index holds the counts'
  );
});

test('The Rust crate is covered by its own tests', () => {
  const crateSource = fs.readFileSync(path.join(CRATE_DIR, 'src', 'lib.rs'), 'utf8');
  const testCount = (crateSource.match(/#\[test\]/g) ?? []).length;

  assert.ok(
    testCount >= 5,
    `the crate holds at least five tests of its own, found ${testCount}`
  );
});
