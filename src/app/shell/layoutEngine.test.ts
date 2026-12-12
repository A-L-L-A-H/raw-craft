import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeContinentCoverage,
  describeWorldBridge,
  listCompanionCandidates,
  resolveDefaultCompanionWorld,
  resolveSpineSection,
} from './layoutEngine';

test('resolveSpineSection maps routes to the right Zine Spine section', () => {
  assert.equal(resolveSpineSection('/'), 'universe');
  assert.equal(resolveSpineSection('/universe'), 'universe');
  assert.equal(resolveSpineSection('/universe/the-business'), 'universe');
  assert.equal(resolveSpineSection('/world/exchange'), 'universe');
  assert.equal(resolveSpineSection('/dashboard'), 'broadsheet');
  assert.equal(resolveSpineSection('/settings'), 'settings');
  assert.equal(resolveSpineSection('/profile'), 'profile');
  assert.equal(resolveSpineSection('/auth'), 'auth');
});

test('resolveDefaultCompanionWorld selects primary bridge neighbor and never returns self', () => {
  const companion = resolveDefaultCompanionWorld('exchange');
  assert.notEqual(companion.slug, 'exchange');
  assert.equal(companion.slug, 'market-square');

  const sameRequested = resolveDefaultCompanionWorld('exchange', 'exchange');
  assert.notEqual(sameRequested.slug, 'exchange');

  const explicit = resolveDefaultCompanionWorld('exchange', 'cloudworks');
  assert.equal(explicit.slug, 'cloudworks');
});

test('listCompanionCandidates puts direct bridges first and excludes current World', () => {
  const candidates = listCompanionCandidates('commerce-harbor');
  assert.ok(candidates.length > 0);
  assert.ok(candidates.every((w) => w.slug !== 'commerce-harbor'));
  assert.equal(candidates[0]?.slug, 'supply-yard');
});

test('computeContinentCoverage tallies active worlds and open work items per continent', () => {
  const summary = computeContinentCoverage(
    ['headquarters', 'mission-yard', 'exchange', 'cloudworks'],
    [
      {
        id: 'wi-1',
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'headquarters',
        title: 'Finalize Q4 charter',
        kind: 'task',
        status: 'open',
        priority: 'high',
        assignee: 'Mina',
        createdAt: '',
      },
      {
        id: 'wi-2',
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'headquarters',
        title: 'Closed task',
        kind: 'task',
        status: 'done',
        priority: 'low',
        assignee: 'Mina',
        createdAt: '',
      },
      {
        id: 'wi-3',
        workspaceId: 'ws-studio-zero',
        destinationSlug: 'exchange',
        title: 'Negotiate Helios deal',
        kind: 'issue',
        status: 'in_progress',
        priority: 'urgent',
        assignee: 'Sora',
        createdAt: '',
      },
    ]
  );

  assert.equal(summary.length, 3);
  assert.equal(summary[0]?.activeCount, 2);
  assert.equal(summary[0]?.openItemCount, 1);
  assert.equal(summary[1]?.activeCount, 1);
  assert.equal(summary[1]?.openItemCount, 1);
  assert.equal(summary[2]?.activeCount, 1);
  assert.equal(summary[2]?.openItemCount, 0);
});

test('describeWorldBridge distinguishes intra-continent and cross-continent links', () => {
  assert.match(describeWorldBridge('exchange', 'treasury'), /The Business Rail/);
  assert.match(describeWorldBridge('exchange', 'cloudworks'), /Cross-Continent → III/);
});
