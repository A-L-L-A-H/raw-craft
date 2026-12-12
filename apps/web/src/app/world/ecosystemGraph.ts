import {
  ALL_99_WORLDS,
  BELLUM_EXPANSION_WORLDS,
  getSubWorldsForParent,
  isValid99WorldSlug,
} from '@craft/kernel';
import {
  CONTINENTS,
  UNIVERSE_WORLDS,
  type ContinentId,
  type WorldSlug,
} from '@craft/kernel';
import { getWorldAccessPolicy, type WorldSensitivityTier } from '@craft/kernel';

export interface EcosystemNode {
  id: string;
  slug: string;
  number: string;
  name: string;
  shortName: string;
  continent: ContinentId;
  tier: 'primary' | 'expansion';
  parentSlug: WorldSlug | null;
  x: number;
  y: number;
  angleDeg: number;
  accentColor: string;
  accessTier: WorldSensitivityTier;
  category: string;
}

export interface EcosystemEdge {
  id: string;
  from: string;
  to: string;
  kind: 'nexus-spine' | 'parent-child' | 'bridge';
  continent: ContinentId;
}

export {
  SUBWORLD_WORKFLOW_CHAINS,
  getSubWorldWorkflowByCode,
  type SubWorldWorkflowChain,
  type SubWorldWorkflowStep,
} from '@craft/kernel';

export const GRAPH_WIDTH = 1600;
export const GRAPH_HEIGHT = 1040;
export const NEXUS_CENTER = { x: 800, y: 520 };

const CONTINENT_SECTORS: Record<
  ContinentId,
  { startDeg: number; spanDeg: number; color: string }
> = {
  'the-core': { startDeg: -168, spanDeg: 102, color: '#FF6A24' },
  'the-business': { startDeg: -48, spanDeg: 102, color: '#D9A726' },
  'the-frontier': { startDeg: 72, spanDeg: 102, color: '#5F9EFF' },
};

export interface EcosystemGraphData {
  nodes: EcosystemNode[];
  edges: EcosystemEdge[];
  nodeMap: Map<string, EcosystemNode>;
  continentLabels: Array<{
    id: ContinentId;
    name: string;
    roman: string;
    x: number;
    y: number;
    color: string;
  }>;
}

let cachedGraph: EcosystemGraphData | null = null;

export function buildEcosystemGraph(): EcosystemGraphData {
  if (cachedGraph) return cachedGraph;

  const nodes: EcosystemNode[] = [];
  const edges: EcosystemEdge[] = [];
  const nodeMap = new Map<string, EcosystemNode>();

  const PRIMARY_RADIUS = 248;
  const EXPANSION_RINGS = [372, 426, 480] as const;

  const continentLabels: EcosystemGraphData['continentLabels'] = [];

  for (const continent of CONTINENTS) {
    const sector = CONTINENT_SECTORS[continent.id];
    const midRad = ((sector.startDeg + sector.spanDeg / 2) * Math.PI) / 180;
    continentLabels.push({
      id: continent.id,
      name: continent.name,
      roman: continent.roman,
      x: NEXUS_CENTER.x + Math.cos(midRad) * 142,
      y: NEXUS_CENTER.y + Math.sin(midRad) * 142,
      color: sector.color,
    });

    const primaries = UNIVERSE_WORLDS.filter((w) => w.continent === continent.id);
    const stepDeg = sector.spanDeg / Math.max(1, primaries.length - 1);

    primaries.forEach((primary, pIdx) => {
      const pAngleDeg = sector.startDeg + pIdx * stepDeg;
      const pRad = (pAngleDeg * Math.PI) / 180;
      const px = Math.round(NEXUS_CENTER.x + Math.cos(pRad) * PRIMARY_RADIUS);
      const py = Math.round(NEXUS_CENTER.y + Math.sin(pRad) * PRIMARY_RADIUS);

      const primaryNode: EcosystemNode = {
        id: primary.slug,
        slug: primary.slug,
        number: primary.number,
        name: primary.name,
        shortName: primary.name.replace(/^The\s+/i, ''),
        continent: primary.continent,
        tier: 'primary',
        parentSlug: null,
        x: px,
        y: py,
        angleDeg: pAngleDeg,
        accentColor: sector.color,
        accessTier: getWorldAccessPolicy(primary.slug).sensitivity,
        category: primary.category,
      };
      nodes.push(primaryNode);
      nodeMap.set(primaryNode.slug, primaryNode);

      edges.push({
        id: `nexus-${primary.slug}`,
        from: 'nexus',
        to: primary.slug,
        kind: 'nexus-spine',
        continent: primary.continent,
      });

      // Position child Expansion Worlds along a crisp 3-ring staggered fan arc so zero nodes collide
      const children = getSubWorldsForParent(primary.slug);
      const fanWidth = Math.min(8.2, Math.max(4.4, (children.length - 1) * 2.7));
      children.forEach((child, cIdx) => {
        const ratio = children.length === 1 ? 0 : cIdx / (children.length - 1) - 0.5;
        const cAngleDeg = pAngleDeg + ratio * fanWidth;
        const cRad = (cAngleDeg * Math.PI) / 180;
        const ringRadius = EXPANSION_RINGS[(pIdx * 2 + cIdx) % EXPANSION_RINGS.length];
        const cx = Math.round(NEXUS_CENTER.x + Math.cos(cRad) * ringRadius);
        const cy = Math.round(NEXUS_CENTER.y + Math.sin(cRad) * ringRadius);

        const childNode: EcosystemNode = {
          id: child.slug,
          slug: child.slug,
          number: child.number,
          name: child.name,
          shortName: child.name.replace(/^The\s+/i, ''),
          continent: child.continent,
          tier: 'expansion',
          parentSlug: primary.slug,
          x: cx,
          y: cy,
          angleDeg: cAngleDeg,
          accentColor: sector.color,
          accessTier: getWorldAccessPolicy(child.slug).sensitivity,
          category: child.category,
        };
        nodes.push(childNode);
        nodeMap.set(childNode.slug, childNode);

        edges.push({
          id: `parent-${primary.slug}-${child.slug}`,
          from: primary.slug,
          to: child.slug,
          kind: 'parent-child',
          continent: child.continent,
        });
      });
    });
  }

  // Add deduplicated cross-world neighbor bridge edges
  const seenBridges = new Set<string>();
  for (const sub of BELLUM_EXPANSION_WORLDS) {
    for (const target of sub.neighborSlugs) {
      if (!isValid99WorldSlug(target) || target === sub.parentWorldSlug) continue;
      const pairKey = [sub.slug, target].sort().join('::');
      if (seenBridges.has(pairKey)) continue;
      seenBridges.add(pairKey);
      edges.push({
        id: `bridge-${pairKey}`,
        from: sub.slug,
        to: target,
        kind: 'bridge',
        continent: sub.continent,
      });
    }
  }

  // Ensure invariant: ALL_99_WORLDS are present
  if (nodes.length !== ALL_99_WORLDS.length) {
    throw new Error(`Expected ${ALL_99_WORLDS.length} graph nodes, built ${nodes.length}`);
  }

  cachedGraph = { nodes, edges, nodeMap, continentLabels };
  return cachedGraph;
}
