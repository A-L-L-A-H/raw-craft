import {
  BELLUM_EXPANSION_WORLDS,
  type AddonDefinition,
  type BellumExpansionWorldMeta,
} from '@craft/kernel';
import {
  deriveExpansionWorldModel,
  deriveExpansionWorldSchema,
  deriveExpansionWorldViews,
} from './bellumWorldSchemas.ts';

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
  const schema = deriveExpansionWorldSchema(sub, safeToken);
  const model = deriveExpansionWorldModel(sub, schema, safeToken);
  const views = deriveExpansionWorldViews(sub, schema, model.name);
  const linkedTarget = sub.neighborSlugs[0] ?? sub.parentWorldSlug;
  const isCurrencyMetric = schema.metricType === 'currency';

  /**
   * Maps a stage of a hand written seed onto a stage of this world.
   *
   * The stages of a world are derived from the workflows it follows, so a
   * seed that names a stage of another domain has to be placed in the stage
   * that means the same thing here. A stage the world does not have falls
   * back to the one it does, so a seed is never rejected for a stage that
   * does not exist.
   */
  const resolveSeedStage = (wanted: string): string => {
    const wantedLower = wanted.trim().toLowerCase();
    const exact = schema.stages.find((s) => s.value.toLowerCase() === wantedLower);
    if (exact) return exact.value;

    // The intent of the stage, so a seed written for another domain still
    // lands on the stage that means the same thing.
    const intent: ReadonlyArray<[RegExp, readonly string[]]> = [
      [/commit|won|closed|settl|paid|dispatch|ship|certif|ratif|complete|resolved/i, ['Closed', 'Verified']],
      [/qualif|audit|review|progress|under/i, ['In Progress', 'Verified']],
      [/draft|plan|schedul|open|pending|detect/i, ['Draft']],
      [/approved|live|nomin|active|cleared|mitigated/i, ['Verified', 'In Progress']],
    ];
    for (const [pattern, candidates] of intent) {
      if (!pattern.test(wantedLower)) continue;
      for (const candidate of candidates) {
        const match = schema.stages.find((s) => s.value === candidate);
        if (match) return match.value;
      }
    }
    return schema.stages[0]?.value ?? 'Draft';
  };

  const flagshipSeeds = FLAGSHIP_SEED_OVERRIDES[sub.slug];
  const seedRecords = flagshipSeeds
    ? flagshipSeeds.map((row, idx) => ({
        id: `b${sub.number}-r${idx + 1}`,
        ref_code: row.ref,
        title: row.title,
        owner: row.owner,
        metric: row.metric,
        stage: resolveSeedStage(row.stage),
        linked_world: linkedTarget,
        exclusions: schema.explicitExclusions.join('; '),
        notes: row.notes,
      }))
    : schema.entities.slice(0, 3).map((entityName, idx) => {
        const stageOpt = schema.stages[Math.min(idx + 1, schema.stages.length - 1)].value;
        const owner = schema.defaultOwners[idx % schema.defaultOwners.length];
        const metricVal = isCurrencyMetric
          ? ['$84,000', '$42,500', '$18,900'][idx % 3]
          : schema.metricSamples[idx % schema.metricSamples.length];
        return {
          id: `b${sub.number}-r${idx + 1}`,
          ref_code: `W${sub.number}-0${idx + 1}`,
          title: `${entityName} — ${sub.name.replace(/^The\s+/i, '')} Production Cycle`,
          owner,
          metric: metricVal,
          stage: stageOpt,
          linked_world: sub.neighborSlugs[idx % sub.neighborSlugs.length] ?? sub.parentWorldSlug,
          exclusions: schema.explicitExclusions.join('; '),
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
    models: [model],
    views,
    seeds: [
      {
        model: model.name,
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
