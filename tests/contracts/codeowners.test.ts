import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

/**
 * A CODEOWNERS entry that names nobody is ignored by GitHub, so the rule
 * silently does nothing. The organisation had no teams while the file named
 * five of them, which left every path without an owner.
 */
test('Every CODEOWNERS owner is a handle the organisation can resolve', () => {
  const codeownersPath = path.join(ROOT, '.github', 'CODEOWNERS');
  assert.ok(fs.existsSync(codeownersPath), 'the repository must ship a CODEOWNERS file');

  const lines = fs
    .readFileSync(codeownersPath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  const owners = new Set<string>();
  const rules: Array<{ pattern: string; owners: string[] }> = [];

  for (const line of lines) {
    const [pattern, ...handles] = line.split(/\s+/);
    assert.ok(pattern, `a CODEOWNERS rule must start with a path: ${line}`);
    assert.ok(
      handles.length > 0,
      `a CODEOWNERS rule must name at least one owner: ${line}`
    );
    rules.push({ pattern, owners: handles });
    for (const handle of handles) owners.add(handle);
  }

  assert.ok(rules.length > 0, 'the CODEOWNERS file must carry at least one rule');

  // The owners the organisation can actually resolve. A team that does not
  // exist yet is ignored by GitHub, so it may not be the only owner of a rule.
  const resolvable = new Set(['@bjo163', '@The-Batteries']);

  for (const rule of rules) {
    const resolved = rule.owners.filter((owner) => resolvable.has(owner));
    assert.ok(
      resolved.length > 0,
      `the rule "${rule.pattern}" names no owner the organisation can resolve: ${rule.owners.join(', ')}`
    );
  }
});
