import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import { createCraftKernel } from '../../packages/addons/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TS_ENGINE = path.join(ROOT, 'apps', 'api', 'src', 'orm', 'ormEngine.ts');
const RUST_ACTIONS = path.join(ROOT, 'apps', 'server', 'src', 'db', 'actions.rs');

/**
 * The step of the bump is the one the caller asked for.
 *
 * The data plane used the step of the field — so a caller that asked for
 * a bump of five got a bump of one, or a bump of twenty-five when the
 * field was a stock. And the Rust engine answered the value the caller
 * asked for — so the same action moved the record by two different
 * amounts depending on which plane answered it.
 */
test('The step of the bump is the one the caller asked for', () => {
  const db = new CraftDatabase(':memory:', createCraftKernel());
  try {
    const model = db.kernel.listModels().find((entry) => entry.name === 'cloud.cluster');
    assert.ok(model, 'the frontier has a model with a number in it');
    const fieldKey = Object.entries(model.fields).find(([, def]) => def.type === 'integer')?.[0];
    assert.ok(fieldKey, 'and the model has a field that is a number');

    const payload: Record<string, unknown> = { [fieldKey]: 10 };
    for (const [key, def] of Object.entries(model.fields)) {
      if (def.required && payload[key] === undefined) {
        payload[key] = def.type === 'integer' ? 1 : 'probe';
      }
    }
    const created = db.orm.create(model.name, payload, { workspaceId: 'ws-studio-zero' });
    assert.equal(created[fieldKey], 10, 'the record starts where it was put');

    const byFive = db.orm.executeAction(
      model.name,
      created.id,
      'bump_metric',
      { by: 5 },
      'ws-studio-zero'
    );
    assert.equal(
      byFive?.record?.[fieldKey],
      15,
      'a bump of five moves the record by five'
    );

    const byNone = db.orm.executeAction(
      model.name,
      created.id,
      'bump_metric',
      {},
      'ws-studio-zero'
    );
    assert.equal(
      byNone?.record?.[fieldKey],
      16,
      'a bump of nothing moves the record by one'
    );
  } finally {
    db.close();
  }
});

/**
 * The two planes hold to the same step.
 *
 * The Rust engine reads the step the caller asked for — and so does the
 * data plane now.
 */
test('The two planes hold to the same step', () => {
  const ts = fs.readFileSync(TS_ENGINE, 'utf8');
  const rust = fs.readFileSync(RUST_ACTIONS, 'utf8');

  assert.match(
    ts,
    /const asked = Number\(params\.by\);/,
    'the data plane reads the step the caller asked for'
  );
  assert.match(
    ts,
    /Number\.isFinite\(asked\) && Number\.isInteger\(asked\) \? asked : 1;/,
    'and a step that is not a whole number is one'
  );
  assert.match(
    rust,
    /params\.get\("by"\)\.and_then\(Value::as_i64\)\.unwrap_or\(1\)/,
    'and the Rust engine reads it the same way'
  );
});
