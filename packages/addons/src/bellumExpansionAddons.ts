import {
  BELLUM_EXPANSION_WORLDS,
  fields,
  resolveBlueprintArchetype,
  type AddonDefinition,
  type BellumExpansionWorldMeta,
  type BlueprintArchetype,
  type SelectionOption,
} from '@craft/kernel';

interface ArchetypeSchemaProfile {
  codeLabel: string;
  ownerLabel: string;
  metricLabel: string;
  metricType: 'currency' | 'integer';
  stages: readonly SelectionOption[];
  advanceLabel: string;
  resolveLabel: string;
  defaultOwners: readonly string[];
  metricSamples: readonly (string | number)[];
}

const ARCHETYPE_PROFILES: Record<BlueprintArchetype, ArchetypeSchemaProfile> = {
  governance: {
    codeLabel: 'Charter / Objective',
    ownerLabel: 'Executive Owner',
    metricLabel: 'Target Score (%)',
    metricType: 'integer',
    stages: [
      { value: 'Draft', label: 'Draft' },
      { value: 'In Review', label: 'In Review' },
      { value: 'Active', label: 'Active' },
      { value: 'Ratified', label: 'Ratified' },
    ],
    advanceLabel: 'Advance Stage',
    resolveLabel: 'Ratify',
    defaultOwners: ['Mina K.', 'Taro N.', 'Hiroshi K.'],
    metricSamples: [94, 82, 100],
  },
  engineering: {
    codeLabel: 'Artifact / Pipeline',
    ownerLabel: 'Lead Engineer',
    metricLabel: 'Coverage / Checks',
    metricType: 'integer',
    stages: [
      { value: 'Queued', label: 'Queued' },
      { value: 'Running', label: 'Running' },
      { value: 'Verified', label: 'Verified' },
      { value: 'Shipped', label: 'Shipped' },
    ],
    advanceLabel: 'Promote Stage',
    resolveLabel: 'Ship',
    defaultOwners: ['Kade R.', 'Sora T.', 'Devon L.'],
    metricSamples: [98, 42, 128],
  },
  'agent-ai': {
    codeLabel: 'Agent / Model Spec',
    ownerLabel: 'AI Operator',
    metricLabel: 'Eval Score / Runs',
    metricType: 'integer',
    stages: [
      { value: 'Staging', label: 'Staging' },
      { value: 'Evaluating', label: 'Evaluating' },
      { value: 'Approved', label: 'Approved' },
      { value: 'Live', label: 'Live' },
    ],
    advanceLabel: 'Advance Gate',
    resolveLabel: 'Promote Live',
    defaultOwners: ['Sora T.', 'Patchbot-04', 'Mina K.'],
    metricSamples: [96, 89, 100],
  },
  'finance-ledger': {
    codeLabel: 'Ledger / Batch Entry',
    ownerLabel: 'Controller',
    metricLabel: 'Amount (USD)',
    metricType: 'currency',
    stages: [
      { value: 'Draft', label: 'Draft' },
      { value: 'Audited', label: 'Audited' },
      { value: 'Approved', label: 'Approved' },
      { value: 'Settled', label: 'Settled' },
    ],
    advanceLabel: 'Advance Close',
    resolveLabel: 'Mark Settled',
    defaultOwners: ['Mina K.', 'LedgerWatch-01', 'Taro N.'],
    metricSamples: ['$84,000', '$46,500', '$19,200'],
  },
  'revenue-commerce': {
    codeLabel: 'Account / Order',
    ownerLabel: 'Commercial Lead',
    metricLabel: 'Value (USD)',
    metricType: 'currency',
    stages: [
      { value: 'Open', label: 'Open' },
      { value: 'Qualified', label: 'Qualified' },
      { value: 'Committed', label: 'Committed' },
      { value: 'Fulfilled', label: 'Fulfilled' },
    ],
    advanceLabel: 'Advance Pipeline',
    resolveLabel: 'Mark Fulfilled',
    defaultOwners: ['Kenji S.', 'Taro N.', 'HarborBot-02'],
    metricSamples: ['$62,000', '$28,400', '$14,900'],
  },
  'people-culture': {
    codeLabel: 'Record / Program',
    ownerLabel: 'People Lead',
    metricLabel: 'Participants / Units',
    metricType: 'integer',
    stages: [
      { value: 'Draft', label: 'Draft' },
      { value: 'In Progress', label: 'In Progress' },
      { value: 'Reviewed', label: 'Reviewed' },
      { value: 'Completed', label: 'Completed' },
    ],
    advanceLabel: 'Advance Cycle',
    resolveLabel: 'Complete',
    defaultOwners: ['Rina V.', 'Mina K.', 'Taro N.'],
    metricSamples: [24, 18, 65],
  },
  'supply-physical': {
    codeLabel: 'Lot / Shipment / Order',
    ownerLabel: 'Operations Lead',
    metricLabel: 'Units / Qty',
    metricType: 'integer',
    stages: [
      { value: 'Scheduled', label: 'Scheduled' },
      { value: 'In Transit', label: 'In Transit' },
      { value: 'Inspected', label: 'Inspected' },
      { value: 'Cleared', label: 'Cleared' },
    ],
    advanceLabel: 'Advance Flow',
    resolveLabel: 'Clear Lot',
    defaultOwners: ['Taro N.', 'FreightBot-09', 'Kade R.'],
    metricSamples: [480, 125, 960],
  },
  'data-observability': {
    codeLabel: 'Pipeline / Monitor',
    ownerLabel: 'Platform SRE',
    metricLabel: 'Nodes / SLA (%)',
    metricType: 'integer',
    stages: [
      { value: 'Detecting', label: 'Detecting' },
      { value: 'Calibrating', label: 'Calibrating' },
      { value: 'Verified', label: 'Verified' },
      { value: 'Nominal', label: 'Nominal' },
    ],
    advanceLabel: 'Advance Check',
    resolveLabel: 'Mark Nominal',
    defaultOwners: ['InfraBot-07', 'Kade R.', 'Sora T.'],
    metricSamples: [99, 16, 100],
  },
  'security-legal': {
    codeLabel: 'Policy / Matter / Control',
    ownerLabel: 'Governance Lead',
    metricLabel: 'Controls / Risk',
    metricType: 'integer',
    stages: [
      { value: 'Open', label: 'Open' },
      { value: 'Under Review', label: 'Under Review' },
      { value: 'Mitigated', label: 'Mitigated' },
      { value: 'Certified', label: 'Certified' },
    ],
    advanceLabel: 'Advance Control',
    resolveLabel: 'Certify',
    defaultOwners: ['Aiko M.', 'Mina K.', 'GuardBot-03'],
    metricSamples: [18, 42, 100],
  },
};

/** Hand-crafted high-priority seed overrides for flagship operational sub-worlds */
const FLAGSHIP_SEED_OVERRIDES: Record<
  string,
  ReadonlyArray<{
    ref: string;
    title: string;
    owner: string;
    metric: string | number;
    stage: string;
    notes: string;
  }>
> = {
  'billing-mint': [
    {
      ref: 'SUB-9041',
      title: 'Kuroda Robotics — Annual 99-Bellum Enterprise Seat Plan',
      owner: 'Mina K.',
      metric: '$84,000',
      stage: 'Approved',
      notes: 'Auto-reconciled with 53 Deal Desk quote Q-408 & 55 General Ledger.',
    },
    {
      ref: 'INV-9042',
      title: 'Nordic Freight Co — Commerce Harbor & WMS Quarterly Billing',
      owner: 'LedgerWatch-01',
      metric: '$46,500',
      stage: 'Audited',
      notes: 'Net-30 invoice issued; automated dunning schedule armed.',
    },
    {
      ref: 'AP-9043',
      title: 'Osaka Cloud & Freight Carrier Settlement Batch',
      owner: 'Taro N.',
      metric: '$19,200',
      stage: 'Settled',
      notes: '3-way PO match cleared against 72 Procurement Quay.',
    },
  ],
  'general-ledger': [
    {
      ref: 'JE-2026-Q4',
      title: 'Q4 Multi-Currency Revenue Recognition Accrual',
      owner: 'Mina K.',
      metric: '$149,700',
      stage: 'Audited',
      notes: 'Balanced double-entry ledger across USD, EUR, and JPY sub-books.',
    },
    {
      ref: 'TB-2026-11',
      title: 'November Consolidated Trial Balance Close',
      owner: 'LedgerWatch-01',
      metric: '$612,400',
      stage: 'Settled',
      notes: 'Zero variance verified across intercompany eliminations.',
    },
    {
      ref: 'REC-8812',
      title: 'Stripe & Bank Wire Clearing Reconciliation',
      owner: 'Taro N.',
      metric: '$84,000',
      stage: 'Approved',
      notes: 'Matched 100% against 56 Billing Mint receipts.',
    },
  ],
  'payroll-mint': [
    {
      ref: 'PAY-2026-12A',
      title: 'December Global Engineering & Ops Bi-Weekly Payroll Run',
      owner: 'Mina K.',
      metric: '$128,400',
      stage: 'In Progress',
      notes: 'Includes US, Japan, and EU statutory social withholdings.',
    },
    {
      ref: 'BEN-2026-Q4',
      title: 'Quarterly Health & Retirement Contribution Remittance',
      owner: 'Rina V.',
      metric: '$34,600',
      stage: 'Reviewed',
      notes: 'Synced with 60 Onboarding Hall active headcount roster.',
    },
    {
      ref: 'COM-2026-11',
      title: 'Enterprise AE Commission Disbursement (Kuroda & MonoPress)',
      owner: 'Taro N.',
      metric: '$14,850',
      stage: 'Completed',
      notes: 'Verified against 54 Revenue Ledger closed-won splits.',
    },
  ],
  'aiops-deck': [
    {
      ref: 'INC-8801',
      title: 'EU-West Edge Replica Latency Spike Auto-Remediation',
      owner: 'InfraBot-07',
      metric: 99,
      stage: 'Verified',
      notes: 'Deduplicated 42 alerts into 1 CMDB root cause; scaled pool +2 nodes.',
    },
    {
      ref: 'CMDB-8802',
      title: 'SQLite WAL Checkpoint & Backup Integrity Topology Scan',
      owner: 'Kade R.',
      metric: 100,
      stage: 'Nominal',
      notes: 'Verified zero lock contention across 126 ORM tables.',
    },
    {
      ref: 'RBK-8803',
      title: 'Zero-Downtime Signal Tower Failover Runbook Drill',
      owner: 'Sora T.',
      metric: 98,
      stage: 'Calibrating',
      notes: 'Self-healing fallback route tested under synthetic 429 burst.',
    },
  ],
  'deal-desk': [
    {
      ref: 'CPQ-5301',
      title: 'Kuroda Robotics — 3-Year Enterprise Volume Tier & SLA Addendum',
      owner: 'Kenji S.',
      metric: '$252,000',
      stage: 'Committed',
      notes: 'Discount guardrails cleared; routed to 92 Contract Chambers for signature.',
    },
    {
      ref: 'CPQ-5302',
      title: 'Aether BioLabs — Frontier Research & Compliance Bundle Quote',
      owner: 'Mina K.',
      metric: '$62,000',
      stage: 'Qualified',
      notes: 'Awaiting CFO margin sign-off from 57 FP&A Vault.',
    },
    {
      ref: 'RNW-5303',
      title: 'MonoPress Collective — Annual Expansion Renewal (+18 Seats)',
      owner: 'Taro N.',
      metric: '$29,400',
      stage: 'Fulfilled',
      notes: 'Subscription provisioned automatically in 56 Billing Mint.',
    },
  ],
  'identity-keep': [
    {
      ref: 'IAM-8201',
      title: 'Production Admin Break-Glass PAM Session Policy (4h TTL)',
      owner: 'Aiko M.',
      metric: 100,
      stage: 'Certified',
      notes: 'Hardware passkey + dual-operator approval required for root key rotation.',
    },
    {
      ref: 'SSO-8202',
      title: 'Enterprise SAML / OIDC Directory Sync for Studio Zero',
      owner: 'GuardBot-03',
      metric: 42,
      stage: 'Mitigated',
      notes: 'Automated deprovisioning linked directly to 60 Onboarding Hall.',
    },
    {
      ref: 'RBAC-8203',
      title: '99-Bellum Privileged World Access Quarterly Entitlement Audit',
      owner: 'Mina K.',
      metric: 18,
      stage: 'Under Review',
      notes: 'Verifying Admin/Director isolation on Payroll, Tax, and Capital Desk.',
    },
  ],
};

function slugToSafeToken(slug: string): string {
  return slug.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase();
}

function buildExpansionAddon(sub: BellumExpansionWorldMeta): AddonDefinition {
  const safeToken = slugToSafeToken(sub.slug);
  const archetype = resolveBlueprintArchetype(sub.slug);
  const profile = ARCHETYPE_PROFILES[archetype];
  const modelName = `bellum.${safeToken}`;
  const tableName = `bellum_${safeToken}`;
  const primaryEntity = sub.ownedEntities[0] ?? sub.category;
  const secondaryEntity = sub.ownedEntities[1] ?? sub.enterpriseDiscipline;
  const linkedTarget = sub.neighborSlugs[0] ?? sub.parentWorldSlug;
  const isCurrencyMetric =
    profile.metricType === 'currency' ||
    sub.slug === 'payroll-mint' ||
    sub.slug === 'capital-desk' ||
    sub.slug === 'procurement-quay' ||
    sub.slug === 'revenue-ledger';

  const flagshipSeeds = FLAGSHIP_SEED_OVERRIDES[sub.slug];
  const seedRecords = flagshipSeeds
    ? flagshipSeeds.map((row, idx) => ({
        id: `b${sub.number}-r${idx + 1}`,
        ref_code: row.ref,
        title: row.title,
        owner: row.owner,
        metric: row.metric,
        stage: row.stage,
        linked_world: linkedTarget,
        notes: row.notes,
      }))
    : sub.ownedEntities.slice(0, 3).map((entityName, idx) => {
        const stageOpt = profile.stages[Math.min(idx + 1, profile.stages.length - 1)].value;
        const owner = profile.defaultOwners[idx % profile.defaultOwners.length];
        const metricVal = isCurrencyMetric
          ? ['$84,000', '$42,500', '$18,900'][idx % 3]
          : profile.metricSamples[idx % profile.metricSamples.length];
        return {
          id: `b${sub.number}-r${idx + 1}`,
          ref_code: `W${sub.number}-0${idx + 1}`,
          title: `${entityName} — ${sub.name.replace(/^The\s+/i, '')} Production Cycle`,
          owner,
          metric: metricVal,
          stage: stageOpt,
          linked_world: sub.neighborSlugs[idx % sub.neighborSlugs.length] ?? sub.parentWorldSlug,
          notes: `Governed by ${sub.number} ${sub.name} (${sub.enterpriseDiscipline}). Connected to ${linkedTarget}.`,
        };
      });

  return {
    id: `addon.bellum.${safeToken}`,
    name: `${sub.number} ${sub.name}`,
    version: '3.5.0',
    worldSlug: sub.slug,
    continent: sub.continent,
    depends: ['craft.base'],
    layoutPreset: 'main-rail',
    showWorldQueue: true,
    models: [
      {
        name: modelName,
        tableName,
        label: primaryEntity,
        pluralLabel: `${sub.name} Ledger`,
        workspaceScoped: true,
        recName: 'title',
        fields: {
          ref_code: fields.char('Ref Code', {
            required: true,
            default: `W${sub.number}-NEW`,
            placeholder: `e.g. W${sub.number}-04`,
          }),
          title: fields.char(profile.codeLabel, {
            required: true,
            placeholder: `Enter ${primaryEntity} or ${secondaryEntity}…`,
          }),
          owner: fields.char(profile.ownerLabel, {
            default: profile.defaultOwners[0],
          }),
          metric: isCurrencyMetric
            ? fields.currency(
                profile.metricType === 'currency' ? profile.metricLabel : 'Value (USD)',
                { default: '$12,500' }
              )
            : fields.integer(profile.metricLabel, { default: 100 }),
          stage: fields.selection('Stage', profile.stages),
          linked_world: fields.worldRef('Linked World', { default: linkedTarget }),
          notes: fields.text('Operational Notes', {
            placeholder: `Context for ${sub.enterpriseDiscipline} handoff or audit trail…`,
          }),
        },
        actions: [
          {
            name: 'advance_stage',
            label: profile.advanceLabel,
            variant: 'acid',
            emitsNexusEvent: true,
          },
          {
            name: 'mark_resolved',
            label: profile.resolveLabel,
            variant: 'primary',
            emitsNexusEvent: true,
          },
        ],
      },
    ],
    views: [
      {
        id: `bellum-${safeToken}-ledger`,
        wingId: 'ledger',
        title: `${primaryEntity} Ledger`,
        subtitle: sub.description,
        type: 'list',
        model: modelName,
        columns: ['ref_code', 'title', 'owner', 'metric', 'stage', 'linked_world'],
        groupByField: 'stage',
        rowActions: ['advance_stage', 'mark_resolved'],
        allowCreate: true,
        allowEdit: true,
        allowDelete: true,
      },
    ],
    seeds: [
      {
        model: modelName,
        workspaceId: 'ws-studio-zero',
        records: seedRecords,
      },
    ],
  };
}

/**
 * All 72 Expansion World Add-Ons (Worlds 28–99).
 * Auto-synced into SQLite alongside the 27 Primary Worlds (54 + 72 = 126 live SQLite tables).
 */
export const BELLUM_EXPANSION_ADDONS: readonly AddonDefinition[] =
  BELLUM_EXPANSION_WORLDS.map(buildExpansionAddon);

export function getExpansionModelName(slug: string): string {
  return `bellum.${slugToSafeToken(slug)}`;
}
