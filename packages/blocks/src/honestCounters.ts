/**
 * The counters of the workspace, as the workspace really holds them.
 *
 * The panels of the interface used to answer questions of the shape
 * "how many are there?" with the number of the records that happened to
 * be in their hand — and the hand was bounded. So the panel showed two
 * hundred and called it the whole, while the database held a thousand and
 * eight hundred.
 *
 * So the number that is shown is the number the server counted, and the
 * bound is said out loud — so a reader can tell "there are two hundred"
 * from "there are two hundred of a thousand and eight hundred".
 */

import { CONTINENTS, UNIVERSE_WORLDS } from '@craft/kernel';
import type { ContinentId, WorkItemRecord } from '@craft/kernel';

/**
 * How many records the reader is holding, and how many there are.
 *
 * The two are told apart — so a panel that was handed a bounded page can
 * say "showing the first 200 of 1844" instead of claiming the page is
 * the whole.
 */
export interface WorkItemCountSummary {
  /** How many records the reader holds. */
  shown: number;
  /** How many records there really are. */
  total: number;
  /** Whether the reader holds fewer than there are. */
  hasMore: boolean;
  /** How many of the records the reader holds are not done. */
  shownOpen: number;
}

/**
 * Reads the number of the work items, and says whether the reader holds
 * all of them.
 *
 * The `total` is the number the server counted — not the number of the
 * records that arrived. A server that cannot be asked (an error, or an
 * older build that does not answer with a total) leaves the total equal
 * to what was shown, so the panel never claims a number it did not get.
 */
export function summarizeWorkItems(
  items: readonly WorkItemRecord[],
  total?: number
): WorkItemCountSummary {
  const shown = items.length;
  const knownTotal = typeof total === 'number' && Number.isFinite(total) ? total : shown;
  return {
    shown,
    total: knownTotal,
    hasMore: knownTotal > shown,
    shownOpen: items.filter((item) => item.status !== 'done').length,
  };
}

/**
 * The sentence that says what the reader is looking at.
 *
 * It is said plainly, so a person knows whether they are looking at the
 * whole of the work or at the first page of it.
 */
export function describeWorkItemCount(summary: WorkItemCountSummary): string {
  if (!summary.hasMore) {
    return `${summary.total} persisted in SQLite`;
  }
  return `showing first ${summary.shown} of ${summary.total} persisted in SQLite`;
}

/**
 * The number of the worlds of a continent, and how many of them are on.
 *
 * The denominator is counted from the registry — so it is the number of
 * worlds the continent really holds, and not a number written down
 * beside the code.
 */
export interface ContinentWorldCount {
  id: ContinentId;
  /** How many worlds of the continent are on. */
  activeCount: number;
  /** How many worlds the continent holds. */
  totalCount: number;
}

/**
 * Counts the worlds of every continent, and how many of them are on.
 *
 * The count of a continent is the count of the worlds of that continent
 * that are on. A world of another continent does not count for it — so
 * the counters of the continents and the settings of the workspace agree.
 */
export function computeContinentWorldCounts(
  enabledWorlds: readonly string[]
): ContinentWorldCount[] {
  const enabledSet = new Set(enabledWorlds);
  return CONTINENTS.map((continent) => {
    const worlds = UNIVERSE_WORLDS.filter((w) => w.continent === continent.id);
    return {
      id: continent.id,
      activeCount: worlds.filter((w) => enabledSet.has(w.slug)).length,
      totalCount: worlds.length,
    };
  });
}

/**
 * How many worlds the whole universe holds.
 *
 * It is counted from the registry — so it is 27 while the registry holds
 * 27, and it moves when the registry moves.
 */
export function countUniverseWorlds(): number {
  return UNIVERSE_WORLDS.length;
}
