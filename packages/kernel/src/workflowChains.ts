export interface SubWorldWorkflowStep {
  worldSlug: string;
  action: string;
}

export interface SubWorldWorkflowChain {
  code: string;
  name: string;
  steps: ReadonlyArray<SubWorldWorkflowStep>;
}

/**
 * Canonical Operational Sub-World Chains for Workflows A–J across the 99-Bellum Ecosystem.
 * Owned centrally by @craft/kernel and synced into contracts/workflows-a-j.json (never reversed from apps/web).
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
