import rawBellum from '../../../docs/universe/99-bellum-expansion.json';
import {
  CONTINENTS,
  UNIVERSE_WORLDS,
  getContinentById,
  getWorldBySlug,
  type ContinentId,
  type UniverseWorldMeta,
  type WorldSlug,
} from './universeRegistry';

export interface BellumExpansionWorldMeta {
  number: string;
  slug: string;
  name: string;
  route: `/world/${string}`;
  tier: 'expansion';
  parentWorldSlug: WorldSlug;
  continent: ContinentId;
  category: string;
  enterpriseDiscipline: string;
  referenceEcosystems: string[];
  description: string;
  primaryResponsibilities: string[];
  ownedEntities: string[];
  explicitExclusions: string[];
  sharedServices: string[];
  neighborSlugs: string[];
  workflowCodes: string[];
  wingLabel: string;
}

export interface UnifiedBellumWorld {
  number: string;
  slug: string;
  name: string;
  route: `/world/${string}`;
  tier: 'primary' | 'expansion';
  parentWorldSlug: WorldSlug | null;
  continent: ContinentId;
  category: string;
  enterpriseDiscipline: string;
  description: string;
  primaryResponsibilities: string[];
  ownedEntities: string[];
  explicitExclusions: string[];
  sharedServices: string[];
  neighborSlugs: string[];
  workflowCodes: string[];
  referenceEcosystems: string[];
  wingLabel: string;
  subWorldCount: number;
}

type RawBellumFile = {
  expansionName: string;
  version: string;
  invariant: {
    continents: number;
    primaryWorlds: number;
    expansionWorlds: number;
    totalWorlds: number;
    sharedNexusServices: number;
  };
  expansionWorlds: Array<Omit<BellumExpansionWorldMeta, 'route' | 'tier'>>;
};

const BELLUM_DATA = rawBellum as RawBellumFile;

export const BELLUM_META = {
  name: BELLUM_DATA.expansionName,
  version: BELLUM_DATA.version,
  invariant: BELLUM_DATA.invariant,
} as const;

export const BELLUM_EXPANSION_WORLDS: readonly BellumExpansionWorldMeta[] =
  BELLUM_DATA.expansionWorlds.map((w) => ({
    ...w,
    route: `/world/${w.slug}` as const,
    tier: 'expansion' as const,
  }));

const SUBWORLDS_BY_PARENT = new Map<WorldSlug, BellumExpansionWorldMeta[]>();
for (const primary of UNIVERSE_WORLDS) {
  SUBWORLDS_BY_PARENT.set(primary.slug, []);
}
for (const sub of BELLUM_EXPANSION_WORLDS) {
  const bucket = SUBWORLDS_BY_PARENT.get(sub.parentWorldSlug);
  if (bucket) {
    bucket.push(sub);
  }
}

export const ALL_99_WORLDS: readonly UnifiedBellumWorld[] = [
  ...UNIVERSE_WORLDS.map((w): UnifiedBellumWorld => {
    const children = SUBWORLDS_BY_PARENT.get(w.slug) ?? [];
    return {
      number: w.number,
      slug: w.slug,
      name: w.name,
      route: w.route,
      tier: 'primary',
      parentWorldSlug: null,
      continent: w.continent,
      category: w.category,
      enterpriseDiscipline: w.category,
      description: w.description,
      primaryResponsibilities: w.primaryResponsibilities,
      ownedEntities: w.ownedEntities,
      explicitExclusions: w.explicitExclusions,
      sharedServices: w.sharedServices,
      neighborSlugs: [...w.neighborRelationships, ...children.map((c) => c.slug)],
      workflowCodes: [],
      referenceEcosystems: ['CRAFT Canonical Domain'],
      wingLabel: w.name.replace(/^The\s+/i, '').toUpperCase(),
      subWorldCount: children.length,
    };
  }),
  ...BELLUM_EXPANSION_WORLDS.map(
    (w): UnifiedBellumWorld => ({
      number: w.number,
      slug: w.slug,
      name: w.name,
      route: w.route,
      tier: 'expansion',
      parentWorldSlug: w.parentWorldSlug,
      continent: w.continent,
      category: w.category,
      enterpriseDiscipline: w.enterpriseDiscipline,
      description: w.description,
      primaryResponsibilities: w.primaryResponsibilities,
      ownedEntities: w.ownedEntities,
      explicitExclusions: w.explicitExclusions,
      sharedServices: w.sharedServices,
      neighborSlugs: w.neighborSlugs,
      workflowCodes: w.workflowCodes,
      referenceEcosystems: w.referenceEcosystems,
      wingLabel: w.wingLabel,
      subWorldCount: 0,
    })
  ),
];

export const VALID_99_WORLD_SLUGS: ReadonlySet<string> = new Set(
  ALL_99_WORLDS.map((w) => w.slug)
);

export function isValid99WorldSlug(slug: string): boolean {
  return VALID_99_WORLD_SLUGS.has(slug);
}

export function getExpansionWorldBySlug(slug: string): BellumExpansionWorldMeta | undefined {
  return BELLUM_EXPANSION_WORLDS.find((w) => w.slug === slug);
}

export function getAnyBellumWorldBySlug(slug: string): UnifiedBellumWorld | undefined {
  return ALL_99_WORLDS.find((w) => w.slug === slug);
}

export function getSubWorldsForParent(parentSlug: WorldSlug): readonly BellumExpansionWorldMeta[] {
  return SUBWORLDS_BY_PARENT.get(parentSlug) ?? [];
}

export function getParentPrimaryWorld(slug: string): UniverseWorldMeta | undefined {
  const direct = getWorldBySlug(slug);
  if (direct) return direct;
  const sub = getExpansionWorldBySlug(slug);
  return sub ? getWorldBySlug(sub.parentWorldSlug) : undefined;
}

export function getBellumStats() {
  const continentTotals = CONTINENTS.map((c) => {
    const primary = UNIVERSE_WORLDS.filter((w) => w.continent === c.id).length;
    const expansion = BELLUM_EXPANSION_WORLDS.filter((w) => w.continent === c.id).length;
    return {
      continentId: c.id,
      roman: c.roman,
      name: c.name,
      primary,
      expansion,
      total: primary + expansion,
    };
  });

  return {
    name: BELLUM_META.name,
    version: BELLUM_META.version,
    primaryWorlds: UNIVERSE_WORLDS.length,
    expansionWorlds: BELLUM_EXPANSION_WORLDS.length,
    totalWorlds: ALL_99_WORLDS.length,
    continentTotals,
  };
}

export function searchAll99Worlds(
  query: string,
  options?: {
    tier?: 'all' | 'primary' | 'expansion';
    continent?: 'all' | ContinentId;
    parentSlug?: WorldSlug | null;
  }
): UnifiedBellumWorld[] {
  const q = query.trim().toLowerCase();
  const tier = options?.tier ?? 'all';
  const continent = options?.continent ?? 'all';
  const parentSlug = options?.parentSlug ?? null;

  return ALL_99_WORLDS.filter((w) => {
    if (tier !== 'all' && w.tier !== tier) return false;
    if (continent !== 'all' && w.continent !== continent) return false;
    if (parentSlug) {
      const isParentOrChild = w.slug === parentSlug || w.parentWorldSlug === parentSlug;
      if (!isParentOrChild) return false;
    }
    if (!q) return true;

    const parent = w.parentWorldSlug ? getWorldBySlug(w.parentWorldSlug) : null;
    const cont = getContinentById(w.continent);
    const haystack = [
      w.number,
      w.name,
      w.slug,
      w.tier,
      w.category,
      w.enterpriseDiscipline,
      w.description,
      parent?.name ?? '',
      parent?.number ?? '',
      cont?.name ?? '',
      cont?.roman ?? '',
      ...w.ownedEntities,
      ...w.primaryResponsibilities,
      ...w.referenceEcosystems,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}
