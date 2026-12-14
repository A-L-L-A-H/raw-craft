import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_ROOT = path.join(ROOT, 'apps', 'control-plane');

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.go')) out.push(full);
  }
  return out;
}

/**
 * Every function the control plane offers is reached by something.
 *
 * The loader of the registry of the workspace was written and read by
 * nothing, and the check that finds such a thing had never been made, so
 * it stayed.
 */
test('Every exported function of the control plane is called by something', () => {
  const files = walk(GO_ROOT).filter((f) => !f.endsWith('_test.go'));
  const all = walk(GO_ROOT)
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');

  const dead: string[] = [];

  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');

    for (const match of source.matchAll(/^func (?:\([^)]*\) )?([A-Z][A-Za-z0-9_]*)\(/gm)) {
      const name = match[1];
      const calls = (all.match(new RegExp(`\\b${name}\\s*\\(`, 'g')) ?? []).length;
      // The definition itself is one hit; nothing else is a call.
      if (calls <= 1) {
        dead.push(`${path.relative(GO_ROOT, file)}: ${name}`);
      }
    }
  }

  assert.deepEqual(
    dead,
    [],
    `every exported function of the control plane has to be called by something: ${dead.join(', ')}`
  );
});

test('The control plane reads the contracts it declares', () => {
  const contracts = fs.readFileSync(
    path.join(GO_ROOT, 'internal', 'contracts', 'contracts.go'),
    'utf8'
  );

  // The bundle holds every contract of the manifest, and the integrity
  // check walks all of them.
  assert.match(
    contracts,
    /VerifyBundleIntegrity/,
    'the bundle is checked against the manifest'
  );
  assert.match(
    contracts,
    /LoadSchemaVersion/,
    'the version of the manifest is read'
  );
  assert.match(
    contracts,
    /LoadControlPlaneContract/,
    'the contract of the control plane is read'
  );
});
