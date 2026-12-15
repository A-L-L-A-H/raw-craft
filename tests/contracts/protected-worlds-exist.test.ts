import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { resolveSyncConflict } from '../../packages/sync-client/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SYNC_PROTOCOL = path.join(ROOT, 'contracts', 'sync-protocol.json');
const UNIVERSE = path.join(ROOT, 'contracts', 'universe-99.json');
const RUST_SYNC = path.join(ROOT, 'crates', 'craft-sync-core', 'src', 'lib.rs');

interface SyncProtocol {
  conflictPolicies: {
    financial_authoritative: { protectedWorldSlugs: string[] };
  };
}

interface Universe {
  primaryWorlds: Array<{ slug: string }>;
  expansionWorlds?: Array<{ slug: string }>;
}

function protectedSlugs(): string[] {
  const contract = JSON.parse(fs.readFileSync(SYNC_PROTOCOL, 'utf8')) as SyncProtocol;
  return contract.conflictPolicies.financial_authoritative.protectedWorldSlugs;
}

function everyWorldSlug(): Set<string> {
  const universe = JSON.parse(fs.readFileSync(UNIVERSE, 'utf8')) as Universe;
  return new Set([
    ...universe.primaryWorlds.map((world) => world.slug),
    ...(universe.expansionWorlds ?? []).map((world) => world.slug),
  ]);
}

/**
 * Every world the contract protects is a world that exists.
 *
 * The list held a world that does not exist — so the protection was on
 * nothing, and the world that is really watched was merged without a
 * word: its stale changes were applied and never went to a person to look
 * at them.
 */
test('Every world the contract protects is a world that exists', () => {
  const worlds = everyWorldSlug();
  const missing = protectedSlugs().filter((slug) => !worlds.has(slug));

  assert.deepEqual(
    missing,
    [],
    `every world the contract protects is a world that exists: ${missing.join(', ')}`
  );
});

/**
 * The Rust engine protects the same worlds.
 *
 * The list was written out again in the Rust engine — so a change to the
 * contract did not reach it, and the two planes protected different
 * worlds.
 */
test('The Rust engine protects the same worlds', () => {
  const source = fs.readFileSync(RUST_SYNC, 'utf8');
  const block = source.slice(
    source.indexOf('PROTECTED_FINANCIAL_SLUGS'),
    source.indexOf('];', source.indexOf('PROTECTED_FINANCIAL_SLUGS'))
  );
  // Only the names of the list itself — the comment beside it names a
  // world too.
  const inRust = Array.from(block.matchAll(/^\s*"([a-z0-9-]+)",?$/gm)).map(
    (match) => match[1]
  );

  assert.deepEqual(
    inRust,
    protectedSlugs(),
    'the Rust engine protects the worlds the contract protects'
  );
});

/**
 * A stale change to a protected world goes to a person.
 *
 * The world that is watched was not on the list — so its stale change
 * was merged and never shown to anybody.
 */
test('A stale change to a protected world goes to a person', () => {
  const decision = resolveSyncConflict({
    worldSlug: 'secops-watch',
    currentHlc: '1740000000100#0000@web',
    currentRev: 5,
    incomingHlc: '1740000000000#0001@desktop',
    incomingBaseRev: 3,
  });

  assert.equal(
    decision.outcome,
    'conflict_review',
    `the stale change is reviewed, not merged: ${decision.reason}`
  );
});
