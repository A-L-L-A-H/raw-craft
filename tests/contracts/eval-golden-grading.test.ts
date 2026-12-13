import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { CodingAgentOrchestrator } from '../../apps/coding-agent/ts-cli/src/index.ts';
import {
  getEvalVector,
  loadEvalVectors,
} from '../../apps/coding-agent/ts-cli/src/evalArena.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ARENA_PATH = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'evalArena.ts');

/**
 * The Eval Arena has to be able to fail.
 *
 * It graded itself: the accuracy was the pass flag times a hundred, the
 * compliance was a constant, and the verification gate was a runner that
 * answered whatever it was told. A harness like that passes no matter what
 * it does, so it proves nothing. The arena is now graded against recorded
 * expectations and runs the real toolchain, and these tests hold it to that.
 */
test('The arena grades itself against recorded expectations', async () => {
  const vectors = loadEvalVectors(ROOT);

  assert.ok(vectors.cases.length >= 5, 'every case of the suite has expectations');
  for (const vector of vectors.cases) {
    assert.ok(
      vector.id && vector.name,
      `an expectation without an identity cannot be graded: ${JSON.stringify(vector)}`
    );
    assert.ok(
      vector.passes === true,
      `the recorded expectation for '${vector.id}' has to state that it should pass`
    );
  }

  const db = new DatabaseSync(':memory:');
  try {
    const agent = new CodingAgentOrchestrator({ workspaceRoot: ROOT, db });
    const run = await agent.evalArena.runEvaluationSuite({
      mode: 'deterministic',
      label: 'Golden grading',
    });

    assert.equal(
      run.passedCases,
      run.totalCases,
      `every case has to meet its expectations: ${JSON.stringify(
        run.results.map((r) => ({ id: r.caseId, passed: r.passed, evidence: r.evidence })),
        null,
        2
      )}`
    );

    // The accuracy is measured, so it is not a constant any more.
    for (const result of run.results) {
      assert.ok(
        result.patchAccuracyPct >= 0 && result.patchAccuracyPct <= 100,
        `the accuracy of '${result.caseId}' has to be a measured share`
      );
    }
  } finally {
    db.close();
  }
});

test('The negative control is caught', async () => {
  const vectors = loadEvalVectors(ROOT);
  assert.ok(
    (vectors.negativeControls?.length ?? 0) >= 1,
    'the fixture has to hold a negative control'
  );

  const db = new DatabaseSync(':memory:');
  try {
    const agent = new CodingAgentOrchestrator({ workspaceRoot: ROOT, db });
    const control = await agent.evalArena.runNegativeControl(ROOT);

    assert.equal(
      control.passed,
      true,
      `a wrong answer has to be caught, but the arena accepted it: ${control.evidence}`
    );
    assert.ok(
      control.patchAccuracyPct < 100,
      `the control scores less than a hundred, but it scored ${control.patchAccuracyPct}`
    );
  } finally {
    db.close();
  }
});

test('The arena does not grade itself with a runner it told what to answer', () => {
  const source = fs.readFileSync(ARENA_PATH, 'utf8');

  // A case that injects a runner decides its own outcome.
  const injections = [
    ...source.matchAll(/customCheckRunner\s*:/g),
  ];

  assert.deepEqual(
    injections.map((m) => m[0]),
    [],
    'the arena must not inject a verification runner that decides the outcome'
  );

  // The accuracy and the compliance are derived from what happened.
  assert.equal(
    /patchAccuracyPct:\s*passed\s*\?\s*100\s*:\s*0/.test(source),
    false,
    'the accuracy must be measured, not derived from the pass flag'
  );
  assert.equal(
    /policyCompliant:\s*true/.test(source),
    false,
    'the compliance must be measured, not asserted'
  );
});

test('Every case of the suite has recorded expectations', () => {
  const source = fs.readFileSync(ARENA_PATH, 'utf8');

  // The cases are the branches of the suite; the expectation of each one is
  // looked up by its id.
  const caseIds = [...source.matchAll(/spec\.id === '([a-z0-9-]+)'/g)].map((m) => m[1]);
  // The last case is the one that reads the workspace, so it names its
  // expectations through the lookup rather than through a branch of its own.
  const suite = loadEvalVectors(ROOT);
  const graded = [...caseIds, ...suite.cases.map((c) => c.id)];

  assert.ok(graded.length >= 5, `the suite has at least five cases, found ${graded.length}`);

  for (const caseId of new Set(graded)) {
    assert.ok(
      getEvalVector(caseId, ROOT),
      `the case '${caseId}' has no recorded expectations, so it cannot be graded`
    );
  }
});
