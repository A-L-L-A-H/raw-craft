import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GATE = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'gate.rs');
const ORM = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'orm.rs');

/**
 * The two planes decide the mode of the workspace the same way.
 *
 * The data plane decides it by whether the plugin of the sign-in is
 * there — and it is there from the moment the administrator of the
 * workspace is claimed. The core server read only the environment, and
 * the environment was not set — so after the claim the data plane asked
 * the caller who it was, and the core server kept letting anybody
 * through.
 *
 * So the same request was answered by one plane and refused by the
 * other, depending on which one answered.
 */
test('The two planes decide the mode of the workspace the same way', () => {
  const gate = fs.readFileSync(GATE, 'utf8');
  const orm = fs.readFileSync(ORM, 'utf8');

  assert.match(
    gate,
    /pub async fn workspace_is_claimed\(db: &DatabaseConnection\) -> bool/,
    'the core server reads the claim of the administrator'
  );
  assert.match(
    gate,
    /pub async fn is_solo_local_now\(db: &DatabaseConnection\) -> bool/,
    'and the mode is decided by the claim as well as by the environment'
  );
  assert.match(
    gate,
    /is_demo\\" = 0/,
    'and the claim is the administrator of the workspace'
  );

  // Every gate that lets a caller through asks the claim too.
  assert.doesNotMatch(
    gate.replace(/pub fn is_solo_local\(\) -> bool \{[\s\S]*?\n\}/, ''),
    /^\s*if is_solo_local\(\) \{/m,
    'no gate lets a caller through on the environment alone'
  );
  assert.match(
    orm,
    /is_solo_local_now\(&ctx\.db\)\.await/,
    'and the read gate of the ORM asks it too'
  );
});
