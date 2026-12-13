import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CRATES_DIR = path.join(ROOT, 'crates');
const RUST_SOURCES = [
  path.join(ROOT, 'apps', 'server', 'src'),
  path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src'),
  path.join(ROOT, 'apps', 'server', 'compute-rust', 'src'),
  path.join(ROOT, 'apps', 'desktop', 'src-tauri', 'src'),
  path.join(ROOT, 'apps', 'mobile', 'src-tauri', 'src'),
];

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.rs')) out.push(full);
  }
  return out;
}

/**
 * A function that nobody calls is a function that was never finished.
 *
 * The crate that reads the brain had a function for a plain text search
 * that nothing used, and a function for the graph, the search, the ready
 * queue and the cycles that the interface never called. All of them were
 * written, all of them were tested, and none of them was reached.
 */
test('Every public function of the crates is called by something', () => {
  const crates = fs
    .readdirSync(CRATES_DIR)
    .filter((d) => fs.existsSync(path.join(CRATES_DIR, d, 'src')));

  const sources: string[] = [];
  for (const crate of crates) {
    sources.push(...walk(path.join(CRATES_DIR, crate, 'src')));
  }
  for (const dir of RUST_SOURCES) sources.push(...walk(dir));

  const all = sources.map((f) => fs.readFileSync(f, 'utf8')).join('\n');

  const dead: string[] = [];

  for (const crate of crates) {
    const libPath = path.join(CRATES_DIR, crate, 'src', 'lib.rs');
    if (!fs.existsSync(libPath)) continue;
    const source = fs.readFileSync(libPath, 'utf8');

    for (const match of source.matchAll(/^pub fn ([a-z_]+)/gm)) {
      const name = match[1];
      // The definition itself is one hit; nothing else is a call. A generic
      // function carries its parameters after the name, so the call is
      // matched by the name and the parenthesis that follows it.
      const calls = (all.match(new RegExp(`\\b${name}\\s*(?:<[^>]*>)?\\s*\\(`, 'g')) ?? [])
        .length;
      if (calls <= 1) {
        dead.push(`${crate}: ${name}`);
      }
    }
  }

  assert.deepEqual(
    dead,
    [],
    `every public function of the crates has to be called by something: ${dead.join(', ')}`
  );
});

test('The crate that reads the brain is reached by the interface', () => {
  const crate = fs.readFileSync(
    path.join(ROOT, 'crates', 'craft-brain-core', 'src', 'lib.rs'),
    'utf8'
  );
  const tui = fs.readFileSync(
    path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src', 'app.rs'),
    'utf8'
  );

  // Every function of the crate is either called by the interface or by
  // the crate itself for a good reason.
  const functions = [
    'load_brain_index',
    'load_brain_graph',
    'search_brain_tasks',
    'ready_queue_tasks',
    'graph_cycles',
  ];

  for (const fn of functions) {
    assert.match(crate, new RegExp(`pub fn ${fn}\\b`), `the crate has ${fn}`);

    const usedInTui = new RegExp(`\\b${fn}\\s*\\(`).test(tui);

    const elsewhere: string[] = [];
    for (const dir of [path.join(ROOT, 'crates'), ...RUST_SOURCES]) {
      elsewhere.push(...walk(dir));
    }
    const usedElsewhere = elsewhere
      .filter((f) => !f.endsWith(path.join('craft-brain-core', 'src', 'lib.rs')))
      .map((f) => fs.readFileSync(f, 'utf8'))
      .join('\n')
      .match(new RegExp(`\\b${fn}\\s*\\(`, 'g'));

    assert.ok(
      usedInTui || (usedElsewhere ?? []).length > 0,
      `${fn} is called by nothing`
    );
  }
});
