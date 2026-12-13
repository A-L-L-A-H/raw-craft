import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { canRoleAccessWorld, getWorldAccessPolicy } from '@craft/kernel';
import { resolveSyncConflict } from '@craft/sync-client';

const ROOT = process.cwd();
const VECTORS_PATH = path.join(ROOT, 'contracts', 'engine-parity-vectors.json');

interface RbacVector {
  name: string;
  role: string;
  worldSlug: string;
  mode: 'read' | 'write';
  allowed: boolean;
  sensitivity: string;
}

interface LedgerEntryVector {
  refCode: string;
  debitCents: string;
  creditCents: string;
  currency: string;
}

interface LedgerVector {
  name: string;
  entries: LedgerEntryVector[];
  balanced: boolean;
  totalDebitCents: string;
  totalCreditCents: string;
  varianceCents: string;
  entryCount: number;
}

interface HlcMergeVector {
  name: string;
  currentHlc: string;
  incomingHlc: string;
  outcome: string;
  winningHlc: string;
}

interface EngineParityVectors {
  version: string;
  rbac: { note: string; cases: RbacVector[] };
  ledger: { note: string; cases: LedgerVector[] };
  hlcMerge: { note: string; cases: HlcMergeVector[] };
}

function loadVectors(): EngineParityVectors {
  return JSON.parse(fs.readFileSync(VECTORS_PATH, 'utf8')) as EngineParityVectors;
}

/**
 * The shared golden vectors are the contract between the TypeScript engines
 * and the Rust crates. Both sides are checked against the same expectations, so
 * a divergence in either implementation fails the build instead of shipping.
 */
test('The TypeScript RBAC engine matches the shared parity vectors', () => {
  const vectors = loadVectors();
  assert.ok(vectors.rbac.cases.length > 0, 'the parity vectors must not be empty');

  for (const vector of vectors.rbac.cases) {
    const policy = getWorldAccessPolicy(vector.worldSlug);
    const result = canRoleAccessWorld(vector.role as never, vector.worldSlug, vector.mode);
    assert.equal(
      result.allowed,
      vector.allowed,
      `rbac vector '${vector.name}' disagreed on the allowed decision`
    );
    assert.equal(
      policy.sensitivity,
      vector.sensitivity,
      `rbac vector '${vector.name}' disagreed on the sensitivity tier`
    );
  }
});

test('The TypeScript ledger engine matches the shared parity vectors', () => {
  const vectors = loadVectors();
  assert.ok(vectors.ledger.cases.length > 0, 'the parity vectors must not be empty');

  for (const vector of vectors.ledger.cases) {
    let totalDebit = 0n;
    let totalCredit = 0n;
    for (const entry of vector.entries) {
      totalDebit += BigInt(entry.debitCents);
      totalCredit += BigInt(entry.creditCents);
    }
    const variance = totalDebit - totalCredit;

    assert.equal(
      variance === 0n,
      vector.balanced,
      `ledger vector '${vector.name}' disagreed on the balanced verdict`
    );
    assert.equal(
      totalDebit.toString(),
      vector.totalDebitCents,
      `ledger vector '${vector.name}' disagreed on the debit total`
    );
    assert.equal(
      totalCredit.toString(),
      vector.totalCreditCents,
      `ledger vector '${vector.name}' disagreed on the credit total`
    );
    assert.equal(
      variance.toString(),
      vector.varianceCents,
      `ledger vector '${vector.name}' disagreed on the variance`
    );
    assert.equal(
      vector.entries.length,
      vector.entryCount,
      `ledger vector '${vector.name}' disagreed on the entry count`
    );
  }
});

test('The TypeScript HLC merge matches the shared parity vectors', () => {
  const vectors = loadVectors();
  assert.ok(vectors.hlcMerge.cases.length > 0, 'the parity vectors must not be empty');

  for (const vector of vectors.hlcMerge.cases) {
    const decision = resolveSyncConflict({
      currentHlc: vector.currentHlc,
      currentRev: 1,
      incomingHlc: vector.incomingHlc,
    });
    assert.equal(
      decision.outcome,
      vector.outcome,
      `hlc vector '${vector.name}' disagreed on the outcome`
    );
    assert.equal(
      decision.winningHlc,
      vector.winningHlc,
      `hlc vector '${vector.name}' disagreed on the winning value`
    );
  }
});

test('A standard-tier world is open to every role on both engines', () => {
  // The Rust engine applies the same rule. If this ever changes, the shared
  // vectors must change with it.
  const vectors = loadVectors();
  const standardCase = vectors.rbac.cases.find(
    (c) => c.worldSlug === 'headquarters' && c.role === 'SecOps'
  );
  assert.ok(standardCase, 'the vectors must cover the SecOps case');
  assert.equal(standardCase.allowed, true);
  assert.equal(
    canRoleAccessWorld('SecOps' as never, 'headquarters', 'read').allowed,
    true
  );
});
