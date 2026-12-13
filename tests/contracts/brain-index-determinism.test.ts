import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildBrainIndex } from '@craft/brain-engine';

const ROOT = process.cwd();

/**
 * The compiled brain index has to be a function of its content.
 *
 * The timestamp it reported was a constant, so it looked hand-stamped, and a
 * wall clock stamp would make the byte-for-byte verification fail on every
 * run.
 */
test('The compiled brain index is identical on every build', () => {
  const brainDir = path.join(ROOT, 'brain');

  const first = buildBrainIndex(brainDir);
  const second = buildBrainIndex(brainDir);

  assert.equal(
    first.index.generatedAt,
    second.index.generatedAt,
    'the generated timestamp must not depend on the clock'
  );
  assert.equal(
    JSON.stringify(first.index),
    JSON.stringify(second.index),
    'the compiled index must be identical on every build'
  );
  assert.equal(
    JSON.stringify(first.graph),
    JSON.stringify(second.graph),
    'the compiled graph must be identical on every build'
  );
});

test('The reported timestamp comes from the content, not from a constant', () => {
  const brainDir = path.join(ROOT, 'brain');
  const { index } = buildBrainIndex(brainDir);

  const stamps = index.tasks.map((task) => task.updatedAt).filter(Boolean);
  assert.ok(stamps.length > 0, 'the tasks must carry an update timestamp');
  const newest = stamps.reduce((latest, stamp) => (stamp > latest ? stamp : latest));

  assert.equal(
    index.generatedAt,
    newest,
    'the reported timestamp must be the newest one the content carries'
  );
  assert.notEqual(
    index.generatedAt,
    '2026-12-12T00:00:00Z',
    'the timestamp must not be the hard coded constant it used to be'
  );
});

test('The compiled files on disk match a fresh build', () => {
  const brainDir = path.join(ROOT, 'brain');
  const { index, graph } = buildBrainIndex(brainDir);

  const onDiskIndex = fs.readFileSync(path.join(brainDir, 'index.json'), 'utf8');
  const onDiskGraph = fs.readFileSync(path.join(brainDir, 'graph.json'), 'utf8');

  assert.equal(
    JSON.stringify(index),
    JSON.stringify(JSON.parse(onDiskIndex)),
    'the index on disk must match a fresh build'
  );
  assert.equal(
    JSON.stringify(graph),
    JSON.stringify(JSON.parse(onDiskGraph)),
    'the graph on disk must match a fresh build'
  );
});
