import {
  ALL_99_WORLDS,
  BELLUM_EXPANSION_WORLDS,
  getSubWorldsForParent,
  isValid99WorldSlug,
} from './bellumRegistry.ts';
import {
  CONTINENTS,
  UNIVERSE_WORLDS,
  type ContinentId,
  type WorldSlug,
} from './universeRegistry.ts';
import { getWorldAccessPolicy, type WorldSensitivityTier } from '../../kernel/rbac.ts';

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

export interface SubWorldWorkflowChain {
  code: string;
  name: string;
  steps: ReadonlyArray<{
    worldSlug: string;
    action: string;
  }>;
}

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

/**
 * Operational Sub-World Chains for Workflows A–J across the 99-Bellum Ecosystem.
 * Used both by the 99-Node Constellation Graph cable tracer and the live WorkflowRunEngine.
 */
export const SUBWORLD_WORKFLOW_CHAINS: readonly SubWorldWorkflowChain[] = [
  {
    code: 'A',
    name: 'Strategy → Sprint → Code → Production Release',
    steps: [
      { worldSlug: 'strategy-hall', action: 'Ratify quarterly OKR & initiative budget' },
      { worldSlug: 'portfolio-bridge', action: 'Prioritize roadmap epic & allocate capacity' },
      { worldSlug: 'sprint-yard', action: 'Decompose into active sprint backlog' },
      { worldSlug: 'repo-vault', action: 'Open feature branch & pull request' },
      { worldSlug: 'test-bench', action: 'Pass automated build, lint & QA gates' },
      { worldSlug: 'release-dock', action: 'Promote production rollout & verify telemetry' },
    ],
  },
  {
    code: 'B',
    name: 'Lead → CPQ Deal → Billing → Order → Warehouse',
    steps: [
      { worldSlug: 'lead-foundry', action: 'Qualify inbound enterprise lead & score intent' },
      { worldSlug: 'deal-desk', action: 'Approve CPQ quote & commercial discount tier' },
      { worldSlug: 'billing-mint', action: 'Activate recurring subscription & issue invoice' },
      { worldSlug: 'order-wharf', action: 'Commit fulfillment order & allocate inventory' },
      { worldSlug: 'warehouse-grid', action: 'Pick, pack & dispatch outbound freight lot' },
    ],
  },
  {
    code: 'C',
    name: 'Campaign → Storefront → Support → Customer Success',
    steps: [
      { worldSlug: 'campaign-stage', action: 'Launch multi-channel acquisition campaign' },
      { worldSlug: 'storefront-pier', action: 'Convert storefront checkout & cart bundle' },
      { worldSlug: 'ticket-desk', action: 'Resolve onboarding & post-purchase ticket' },
      { worldSlug: 'success-lounge', action: 'Track adoption health & expansion milestone' },
    ],
  },
  {
    code: 'D',
    name: 'Ticket → AIOps Remediation → Compute → Knowledge Wiki',
    steps: [
      { worldSlug: 'ticket-desk', action: 'Capture high-severity production customer ticket' },
      { worldSlug: 'aiops-deck', action: 'Correlate alert storm & isolate CMDB root cause' },
      { worldSlug: 'compute-grid', action: 'Autoscale edge compute pool & drain faulty node' },
      { worldSlug: 'wiki-commons', action: 'Publish blameless postmortem & runbook update' },
    ],
  },
  {
    code: 'E',
    name: 'Hiring → Onboarding → Identity Provisioning → Payroll',
    steps: [
      { worldSlug: 'talent-harbor', action: 'Extend accepted offer to engineering candidate' },
      { worldSlug: 'onboarding-hall', action: 'Trigger Day-1 equipment & orientation checklist' },
      { worldSlug: 'identity-keep', action: 'Provision SSO, RBAC role & hardware passkey' },
      { worldSlug: 'payroll-mint', action: 'Enroll employee in global payroll & benefits cycle' },
    ],
  },
  {
    code: 'F',
    name: 'Procurement → Warehouse → Quality → General Ledger Close',
    steps: [
      { worldSlug: 'procurement-quay', action: 'Issue approved purchase order to strategic vendor' },
      { worldSlug: 'warehouse-grid', action: 'Receive inbound shipment & log dock receipt' },
      { worldSlug: 'quality-foundry', action: 'Verify quality inspection & lot compliance' },
      { worldSlug: 'general-ledger', action: 'Post 3-way matched AP accrual to general ledger' },
    ],
  },
  {
    code: 'G',
    name: 'Model Registry → Eval Arena → Guardrail → Agent Foundry',
    steps: [
      { worldSlug: 'model-registry', action: 'Register versioned model weights & tool schema' },
      { worldSlug: 'eval-arena', action: 'Run regression benchmark & hallucination checks' },
      { worldSlug: 'guardrail-gate', action: 'Certify PII redaction & policy enforcement rules' },
      { worldSlug: 'agent-foundry', action: 'Deploy supervised agent into production fleet' },
    ],
  },
  {
    code: 'H',
    name: 'Data Lakehouse → Metric Atlas → FP&A Vault → Boardroom',
    steps: [
      { worldSlug: 'data-lakehouse', action: 'Ingest & transform daily warehouse telemetry' },
      { worldSlug: 'metric-atlas', action: 'Refresh executive unit-economics dashboard' },
      { worldSlug: 'fpa-vault', action: 'Update rolling 12-month cash & margin forecast' },
      { worldSlug: 'boardroom', action: 'Publish quarterly board pack & capital resolution' },
    ],
  },
  {
    code: 'I',
    name: 'Zero-Trust IAM → Risk Bastion → SecOps → Privacy Court',
    steps: [
      { worldSlug: 'identity-keep', action: 'Audit privileged PAM & RBAC entitlements' },
      { worldSlug: 'risk-bastion', action: 'Score enterprise risk register & control gaps' },
      { worldSlug: 'secops-watch', action: 'Verify SIEM threat rules & incident SLA' },
      { worldSlug: 'privacy-court', action: 'Certify GDPR/SOC2 data-processing compliance' },
    ],
  },
  {
    code: 'J',
    name: 'Experiment → Sandbox → Roadmap → Partner Portal',
    steps: [
      { worldSlug: 'experiment-chamber', action: 'Validate applied research thesis & feasibility' },
      { worldSlug: 'sandbox-loft', action: 'Build interactive design & engineering prototype' },
      { worldSlug: 'roadmap-loft', action: 'Graduate feature into GA product release line' },
      { worldSlug: 'partner-portal', action: 'Enable channel partners & publish integration' },
    ],
  },
];

export function getSubWorldWorkflowByCode(code: string): SubWorldWorkflowChain | undefined {
  return SUBWORLD_WORKFLOW_CHAINS.find((w) => w.code.toUpperCase() === code.toUpperCase());
}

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
