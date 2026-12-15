import type { AuthUserRecord } from './types.ts';
import {
  ALL_99_WORLDS,
  getExpansionWorldBySlug,
  type BellumExpansionWorldMeta,
} from './bellumRegistry.ts';

export type AuthRole = AuthUserRecord['role'];

export type WorldSensitivityTier = 'standard' | 'restricted' | 'privileged';

export type BlueprintArchetype =
  | 'governance'
  | 'engineering'
  | 'agent-ai'
  | 'finance-ledger'
  | 'revenue-commerce'
  | 'people-culture'
  | 'supply-physical'
  | 'data-observability'
  | 'security-legal';

export interface WorldAccessPolicy {
  worldSlug: string;
  sensitivity: WorldSensitivityTier;
  allowedReadRoles: readonly AuthRole[];
  allowedWriteRoles: readonly AuthRole[];
  rationale: string;
  authorityOwner: string;
}

export interface WorldAccessCheckResult {
  allowed: boolean;
  reason?: string;
  policy: WorldAccessPolicy;
}

export interface DomainAuthorityNote {
  cluster: string;
  authorityTier: 'Policy Authority' | 'Operational Execution' | 'Telemetry & Analytics' | 'District Hub';
  primaryOwner: string;
  boundaryRule: string;
}

const PRIVILEGED_WORLDS: Record<string, { rationale: string; authorityOwner: string }> = {
  'payroll-mint': {
    rationale: 'Contains employee salaries, tax withholdings, and disbursement batches.',
    authorityOwner: 'Finance & People Leadership (Admin / Director)',
  },
  'tax-bureau': {
    rationale: 'Manages statutory corporate tax filings, VAT remittances, and fixed asset depreciation.',
    authorityOwner: 'Corporate Tax Controller (Admin / Director)',
  },
  'identity-keep': {
    rationale: 'Controls SSO identity federation, privileged PAM elevation, and root key custody.',
    authorityOwner: 'Security & IAM Authority (Admin / Director)',
  },
  'capital-desk': {
    rationale: 'Holds cap table instruments, M&A term sheets, and board-confidential investor filings.',
    authorityOwner: 'Executive Capital Committee (Admin / Director)',
  },
  boardroom: {
    rationale: 'Governs legal entity bylaws, board resolutions, and executive voting records.',
    authorityOwner: 'Corporate Secretary & Executives (Admin / Director)',
  },
};

const RESTRICTED_WORLDS: Record<
  string,
  {
    rationale: string;
    authorityOwner: string;
    allowEngineerWrite?: boolean;
    /**
     * The roles of the security operations team.
     *
     * The security operations team watches the security of the workspace,
     * so it may read and change the worlds that hold the security of it —
     * and nothing else. It has no business in the worlds that hold the
     * money or the contracts of the company.
     */
    allowSecOps?: boolean;
  }
> = {
  'general-ledger': {
    rationale: 'Authoritative chart of accounts and period-close double-entry journal postings.',
    authorityOwner: 'Controller & Treasury (Admin / Director)',
  },
  'billing-mint': {
    rationale: 'Customer invoicing, recurring subscription revenue recognition, and AP clearing.',
    authorityOwner: 'Revenue Operations & Finance (Admin / Director)',
  },
  'fpa-vault': {
    rationale: 'Annual operating budgets, departmental headcount allocations, and cashflow forecasts.',
    authorityOwner: 'FP&A Office (Admin / Director)',
  },
  treasury: {
    rationale: 'Primary Finance OS vault coordinating ledger close, AR/AP, and liquidity.',
    authorityOwner: 'Finance Leadership (Admin / Director)',
  },
  'risk-bastion': {
    rationale: 'Enterprise GRC control frameworks (SOC 2, ISO 27001), risk registers, and audit evidence.',
    authorityOwner: 'GRC & Compliance Authority (Admin / Director / SecOps)',
    allowSecOps: true,
  },
  'secops-watch': {
    rationale: 'SIEM incident response, vulnerability triage, and active containment playbooks.',
    authorityOwner: 'Security Operations (Admin / Director / Engineer / SecOps)',
    allowEngineerWrite: true,
    allowSecOps: true,
  },
  'guardian-citadel': {
    rationale: 'Primary Security & Governance OS defining organization-wide access and risk controls.',
    authorityOwner: 'Security Authority (Admin / Director / Engineer / SecOps)',
    allowEngineerWrite: true,
    allowSecOps: true,
  },
  'guardrail-gate': {
    rationale: 'Human-in-the-loop approval policies and execution budgets for autonomous agents.',
    authorityOwner: 'AI Governance & Engineering (Admin / Director / Engineer / SecOps)',
    allowEngineerWrite: true,
    allowSecOps: true,
  },
  'contract-chambers': {
    rationale: 'Executed MSAs, DPAs, redline negotiation history, and legal obligation tracking.',
    authorityOwner: 'Legal Counsel (Admin / Director)',
  },
  'privacy-court': {
    rationale: 'GDPR/CCPA data subject requests, regulatory filings, and registered IP protection.',
    authorityOwner: 'Legal & Privacy Officer (Admin / Director)',
  },
  'legal-hall': {
    rationale: 'Primary Legal & Contract OS holding canonical enterprise legal obligations.',
    authorityOwner: 'General Counsel (Admin / Director)',
  },
};

const ALL_ROLES: readonly AuthRole[] = ['Admin', 'Director', 'Engineer', 'Operator'];
const LEADERSHIP_ROLES: readonly AuthRole[] = ['Admin', 'Director'];
const TECH_LEAD_ROLES: readonly AuthRole[] = ['Admin', 'Director', 'Engineer'];
/**
 * The roles of the security operations team.
 *
 * The role is in the contract of the access rules, so it is a role of the
 * workspace — but it was in no list of any world, so the security
 * operations team could read no world at all: not even the watchtower it
 * is there to watch.
 */
const SECOPS_ROLES: readonly AuthRole[] = ['Admin', 'Director', 'SecOps'];
/**
 * The roles that may read and change the worlds of the security of the
 * workspace.
 */
const SECURITY_ROLES: readonly AuthRole[] = ['Admin', 'Director', 'Engineer', 'SecOps'];

export function getWorldAccessPolicy(worldSlug: string): WorldAccessPolicy {
  const priv = PRIVILEGED_WORLDS[worldSlug];
  if (priv) {
    return {
      worldSlug,
      sensitivity: 'privileged',
      allowedReadRoles: LEADERSHIP_ROLES,
      allowedWriteRoles: LEADERSHIP_ROLES,
      rationale: priv.rationale,
      authorityOwner: priv.authorityOwner,
    };
  }

  const rest = RESTRICTED_WORLDS[worldSlug];
  if (rest) {
    const writeRoles = rest.allowEngineerWrite ? TECH_LEAD_ROLES : LEADERSHIP_ROLES;
    return {
      worldSlug,
      sensitivity: 'restricted',
      allowedReadRoles: rest.allowSecOps ? SECURITY_ROLES : TECH_LEAD_ROLES,
      allowedWriteRoles: rest.allowSecOps ? SECURITY_ROLES : writeRoles,
      rationale: rest.rationale,
      authorityOwner: rest.authorityOwner,
    };
  }

  return {
    worldSlug,
    sensitivity: 'standard',
    allowedReadRoles: ALL_ROLES,
    allowedWriteRoles: ALL_ROLES,
    rationale: 'Open operational workspace accessible to all workspace operators.',
    authorityOwner: 'Workspace Team (All Roles)',
  };
}

export function canRoleAccessWorld(
  role: AuthRole | null | undefined,
  worldSlug: string,
  mode: 'read' | 'write'
): WorldAccessCheckResult {
  const policy = getWorldAccessPolicy(worldSlug);
  if (policy.sensitivity === 'standard') {
    return { allowed: true, policy };
  }

  const effectiveRole: AuthRole = role ?? 'Operator';
  const allowedList = mode === 'read' ? policy.allowedReadRoles : policy.allowedWriteRoles;
  // The role is compared without regard to its case.
  //
  // The Rust engine compares it that way, and so does the compute bridge
  // — but this side compared the texts as they were. So a role of
  // `'admin'` was allowed here and refused there, and the same request
  // was answered differently depending on which plane answered it. And
  // the refusal was the stricter one, so a role that was written in
  // another case was locked out of a world it belongs to.
  if (
    allowedList.some(
      (allowed) => allowed.toLowerCase() === effectiveRole.toLowerCase()
    )
  ) {
    return { allowed: true, policy };
  }

  const actionLabel = mode === 'read' ? 'view records in' : 'modify or execute actions in';
  return {
    allowed: false,
    policy,
    reason: `Role "${effectiveRole}" is not authorized to ${actionLabel} "${worldSlug}" (${policy.sensitivity.toUpperCase()} tier — requires ${allowedList.join(' or ')}).`,
  };
}

/**
 * Resolves one of 9 bespoke Industrial Blueprint visual archetypes for any of the 99 Worlds
 * so Expansion Worlds never share a single generic flat banner.
 */
export function resolveBlueprintArchetype(worldSlug: string): BlueprintArchetype {
  const exp = getExpansionWorldBySlug(worldSlug);
  const parent = exp?.parentWorldSlug ?? worldSlug;

  switch (parent) {
    case 'headquarters':
    case 'mission-yard':
    case 'town-square':
      return 'governance';
    case 'garage':
    case 'workshop':
    case 'circuit-lab':
    case 'portal-gate':
    case 'product-foundry':
      return 'engineering';
    case 'crew-district':
    case 'signal-tower':
    case 'research-lab':
      return 'agent-ai';
    case 'treasury':
      return 'finance-ledger';
    case 'exchange':
    case 'market-square':
    case 'commerce-harbor':
    case 'service-quarter':
    case 'bazaar':
    case 'network':
      return 'revenue-commerce';
    case 'people-commons':
    case 'academy':
    case 'archive':
      return 'people-culture';
    case 'supply-yard':
    case 'operations-plant':
      return 'supply-physical';
    case 'observatory':
    case 'cloudworks':
      return 'data-observability';
    case 'guardian-citadel':
    case 'legal-hall':
      return 'security-legal';
    default:
      return 'governance';
  }
}

/**
 * Explicit Domain Authority Clarifications resolving cross-continent overlaps
 * identified during the 99-Bellum production architecture audit.
 */
export const DOMAIN_AUTHORITY_NOTES: Record<string, DomainAuthorityNote> = {
  'attribution-yard': {
    cluster: 'Analytics & Decision Hierarchy',
    authorityTier: 'Operational Execution',
    primaryOwner: '65 Attribution Yard (Channel Attribution)',
    boundaryRule:
      'Owns marketing channel attribution & campaign lift experiments only; governed enterprise KPIs live in 79 Metric Atlas and statistical forecasting models live in 80 Forecast Dome.',
  },
  'metric-atlas': {
    cluster: 'Analytics & Decision Hierarchy',
    authorityTier: 'Policy Authority',
    primaryOwner: '79 Metric Atlas (Canonical Semantic KPIs)',
    boundaryRule:
      'Single source of truth for certified executive KPI definitions across all 99 Worlds; consumes curated tables from 78 Data Lakehouse.',
  },
  'forecast-dome': {
    cluster: 'Analytics & Decision Hierarchy',
    authorityTier: 'Telemetry & Analytics',
    primaryOwner: '80 Forecast Dome (Predictive & ML Decisioning)',
    boundaryRule:
      'Owns forward-looking demand, churn, and capacity simulations; never alters historical accounting actuals owned by 55 General Ledger.',
  },
  'guardrail-gate': {
    cluster: 'Governance & Risk Hierarchy',
    authorityTier: 'Operational Execution',
    primaryOwner: '40 Guardrail Gate (Runtime AI Execution Approvals)',
    boundaryRule:
      'Enforces real-time tool-call approvals and token/cost budgets for autonomous agents under master risk controls published by 83 Risk Bastion.',
  },
  'risk-bastion': {
    cluster: 'Governance & Risk Hierarchy',
    authorityTier: 'Policy Authority',
    primaryOwner: '83 Risk Bastion (Enterprise GRC & Control Authority)',
    boundaryRule:
      'Master control framework authority (SOC 2, ISO 27001, audit readiness); delegates AI runtime enforcement to 40 Guardrail Gate and statutory privacy law to 93 Privacy Court.',
  },
  'privacy-court': {
    cluster: 'Governance & Risk Hierarchy',
    authorityTier: 'Policy Authority',
    primaryOwner: '93 Privacy Court (Statutory Privacy & Registered IP)',
    boundaryRule:
      'Owns legal privacy compliance (GDPR/CCPA) and registered patent/trademark defense; upstream invention disclosures begin in 98 Patent Forge.',
  },
  'patent-forge': {
    cluster: 'R&D → Legal IP Pipeline',
    authorityTier: 'Operational Execution',
    primaryOwner: '98 Patent Forge (Invention Capture & Tech Transfer)',
    boundaryRule:
      'Captures early lab invention disclosures and transfers approved filings downstream to 93 Privacy Court for formal legal registration.',
  },
  'process-weaver': {
    cluster: 'Workflow Orchestration Hierarchy',
    authorityTier: 'Operational Execution',
    primaryOwner: '44 Process Weaver (User-Authored BPMN Automations)',
    boundaryRule:
      'Authors and executes tenant-specific durable BPMN automations on top of the shared Nexus Workflow Foundation event bus.',
  },
  'broadcast-hall': {
    cluster: 'Single-Child District Specialization',
    authorityTier: 'Operational Execution',
    primaryOwner: '77 Broadcast Hall (Structured Executive Announcements)',
    boundaryRule:
      'Specializes in scheduled company-wide broadcasts & read receipts, distinct from day-to-day team messaging in Parent 18 Town Square.',
  },
  'certification-hall': {
    cluster: 'Single-Child District Specialization',
    authorityTier: 'Operational Execution',
    primaryOwner: '96 Certification Hall (Credentialed Exams & Compliance Badges)',
    boundaryRule:
      'Issues verifiable operator & safety credentials with expiry tracking, distinct from general learning paths in Parent 25 Academy.',
  },
  'partner-portal': {
    cluster: 'Single-Child District Specialization',
    authorityTier: 'Operational Execution',
    primaryOwner: '99 Partner Portal (External B2B Portal & EDI Onboarding)',
    boundaryRule:
      'Operates authenticated external partner/supplier workspaces, distinct from network topology & federation routing in Parent 27 Network.',
  },
};

export function getDomainAuthorityNote(subWorld: BellumExpansionWorldMeta): DomainAuthorityNote {
  if (DOMAIN_AUTHORITY_NOTES[subWorld.slug]) {
    return DOMAIN_AUTHORITY_NOTES[subWorld.slug];
  }
  return {
    cluster: subWorld.enterpriseDiscipline,
    authorityTier: 'Operational Execution',
    primaryOwner: `${subWorld.number} ${subWorld.name}`,
    boundaryRule: `Specialized execution ledger operating inside Parent ${subWorld.parentWorldSlug}. Owns ${subWorld.ownedEntities.slice(0, 3).join(', ')} while delegating cross-cutting events to The Nexus.`,
  };
}

export function listSensitiveWorldSlugs(): string[] {
  return ALL_99_WORLDS.filter((w) => getWorldAccessPolicy(w.slug).sensitivity !== 'standard').map(
    (w) => w.slug
  );
}
