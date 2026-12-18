import {
  CONTINENTS,
  UNIVERSE_WORLDS,
  getContinentById,
  getWorldBySlug,
  type ContinentId,
  type UniverseWorldMeta,
  type WorldSlug,
} from './universeRegistry.ts';
import type { WorkItemRecord } from './types.ts';

export type SpineSection = 'universe' | 'graph' | 'broadsheet' | 'settings' | 'profile' | 'auth';

/**
 * Resolves which Zine Spine navigation tab is active for any CRAFT route.
 *
 * The graph is a section of its own — and it was not named here. So
 * every path that was not the dashboard, the settings, the profile or
 * the sign-in fell to the universe — and the button of the universe was
 * marked as the one that was active while the graph was open.
 *
 * So the person was told they were in the universe while they were
 * looking at the graph — and the graph was the one of the two that was
 * NOT marked.
 */
export function resolveSpineSection(pathname: string): SpineSection {
  if (pathname === '/dashboard') return 'broadsheet';
  if (pathname === '/settings') return 'settings';
  if (pathname === '/profile') return 'profile';
  if (pathname === '/auth') return 'auth';
  if (pathname === '/graph' || pathname.startsWith('/graph/')) return 'graph';
  return 'universe';
}

/**
 * Resolves the default companion World to dock side-by-side when the operator
 * activates Dual-World Split Mode inside a World.
 */
export function resolveDefaultCompanionWorld(
  currentSlug: WorldSlug,
  preferredSlug?: WorldSlug | null
): UniverseWorldMeta {
  if (preferredSlug && preferredSlug !== currentSlug) {
    const preferred = getWorldBySlug(preferredSlug);
    if (preferred) return preferred;
  }

  const current = getWorldBySlug(currentSlug);
  const firstNeighbor = current?.neighborRelationships.find((s) => s !== currentSlug);
  if (firstNeighbor) {
    const neighborMeta = getWorldBySlug(firstNeighbor);
    if (neighborMeta) return neighborMeta;
  }

  return UNIVERSE_WORLDS.find((w) => w.slug !== currentSlug) ?? UNIVERSE_WORLDS[0];
}

/**
 * Returns candidate companion Worlds ordered with direct bridges first, then same-continent siblings.
 */
export function listCompanionCandidates(currentSlug: WorldSlug): UniverseWorldMeta[] {
  const current = getWorldBySlug(currentSlug);
  if (!current) return UNIVERSE_WORLDS.slice(0, 6);

  const seen = new Set<WorldSlug>([currentSlug]);
  const ordered: UniverseWorldMeta[] = [];

  for (const slug of current.neighborRelationships) {
    if (seen.has(slug)) continue;
    const world = getWorldBySlug(slug);
    if (world) {
      seen.add(slug);
      ordered.push(world);
    }
  }

  for (const world of UNIVERSE_WORLDS) {
    if (seen.has(world.slug)) continue;
    if (world.continent === current.continent) {
      seen.add(world.slug);
      ordered.push(world);
    }
  }

  return ordered.slice(0, 8);
}

export interface ContinentCoverageSummary {
  id: ContinentId;
  roman: string;
  name: string;
  accent: string;
  activeCount: number;
  totalCount: number;
  openItemCount: number;
}

/**
 * Computes per-continent active coverage and open work-item volume for the Broadsheet Masthead.
 */
export function computeContinentCoverage(
  enabledWorlds: readonly string[],
  workItems: readonly WorkItemRecord[]
): ContinentCoverageSummary[] {
  const enabledSet = new Set(enabledWorlds);
  const openByWorld = new Map<string, number>();

  for (const item of workItems) {
    if (item.status !== 'done') {
      openByWorld.set(item.destinationSlug, (openByWorld.get(item.destinationSlug) ?? 0) + 1);
    }
  }

  return CONTINENTS.map((continent) => {
    const worlds = UNIVERSE_WORLDS.filter((w) => w.continent === continent.id);
    const activeCount = worlds.filter((w) => enabledSet.has(w.slug)).length;
    const openItemCount = worlds.reduce((sum, w) => sum + (openByWorld.get(w.slug) ?? 0), 0);
    return {
      id: continent.id,
      roman: continent.roman,
      name: continent.name,
      accent: continent.accentCue,
      activeCount,
      totalCount: worlds.length,
      openItemCount,
    };
  });
}

/**
 * Formats a concise architectural bridge descriptor between two Worlds.
 */
export function describeWorldBridge(fromSlug: WorldSlug, toSlug: WorldSlug): string {
  const from = getWorldBySlug(fromSlug);
  const to = getWorldBySlug(toSlug);
  if (!from || !to) return 'Direct Conduit';
  if (from.continent === to.continent) {
    const cont = getContinentById(from.continent);
    return `${cont?.name ?? 'Intra-Continent'} Rail`;
  }
  const toCont = getContinentById(to.continent);
  return `Cross-Continent → ${toCont?.roman ?? ''}`;
}
