import crypto from 'node:crypto';
import { isPrivateOrMetadataHost } from '@craft/kernel';
import {
  API_ROUTES_CONTRACT,
  RBAC_CONTRACT,
  SCHEMA_VERSION_CONTRACT,
  WORKFLOWS_CONTRACT,
} from '@craft/contracts';
import {
  compareBytes,
  isSyncMergeDecision,
  resolveSyncConflict,
  type SyncMergeDecision,
} from '@craft/sync-client';

export type ComputeEngineSource = 'rust-compute' | 'ts-parity-fallback';

export interface LedgerEntryInput {
  refCode: string;
  /** The amount in cents. A string keeps a total beyond the safe integer
   * range of a JavaScript number exact. */
  debitCents: number | string;
  creditCents: number | string;
  currency: string;
}

export interface LedgerReconciliationResult {
  engine: ComputeEngineSource;
  balanced: boolean;
  /** The exact totals, rendered as decimal strings so a ledger beyond the
   * safe integer range is reported faithfully. */
  totalDebitCents: string;
  totalCreditCents: string;
  varianceCents: string;
  entryCount: number;
  checksum: string;
  /**
   * Why the ledger was refused, when it was refused.
   *
   * A ledger whose total is out of range is refused — and the refusal is
   * carried in the answer, so the caller is told that the ledger was not
   * reconciled instead of being handed a number that is wrong.
   *
   * The field is absent from the answer of a ledger that reconciled.
   */
  refused?: string;
}

export interface AuditHashResult {
  engine: ComputeEngineSource;
  hash: string;
  previousHash: string;
  algorithm: 'SHA-256';
}

export interface RbacEvaluationInput {
  role: string;
  worldSlug: string;
  mode: 'read' | 'write';
}

export interface RbacEvaluationResult {
  engine: ComputeEngineSource;
  allowed: boolean;
  role: string;
  worldSlug: string;
  sensitivity: string;
  reason: string | null;
  /**
   * The policy that was applied.
   *
   * The Rust engine sends it, so a client can show why the world is
   * closed — and the fallback sends it too, so the answer reads the same
   * whichever engine answered.
   */
  policy?: {
    worldSlug: string;
    sensitivity: string;
    allowedReadRoles: string[];
    allowedWriteRoles: string[];
    rationale: string;
    authorityOwner: string;
  };
}

export interface WorkflowPlanResult {
  engine: ComputeEngineSource;
  code: string;
  name: string;
  acyclic: boolean;
  steps: string[];
}

export interface GraphEdgeInput {
  from: string;
  to: string;
}

export interface WorldBottleneckScore {
  worldSlug: string;
  degree: number;
  queueDepth: number;
  riskScore: number;
}

export interface GraphAnalysisResult {
  engine: ComputeEngineSource;
  scores: WorldBottleneckScore[];
}

export interface ComputeHealthReport {
  status: 'ok';
  mode: 'rust-remote' | 'ts-parity-fallback';
  activeEngine: ComputeEngineSource;
  rustReachable: boolean;
  rustUrl: string | null;
  /** Why the address of the sidecar was refused, when it was. */
  rustUrlError: string | null;
  contractChecksum: string;
  remoteChecksum: string | null;
  /**
   * Whether the two checksums are the same.
   *
   * It is `null` when there was nothing to compare — when the sidecar was
   * not reachable, there is no checksum of the sidecar, so there is no
   * answer either. It used to say "aligned", which claimed a comparison
   * that was never made.
   */
  checksumAligned: boolean | null;
  latencyMs: number;
  endpoints: ReadonlyArray<{ method: string; path: string; purpose: string }>;
}

export interface ComputeKernelBenchmarkItem {
  id: string;
  endpoint: string;
  label: string;
  engine: ComputeEngineSource;
  passed: boolean;
  durationMs: number;
  summary: string;
}

export interface ComputeParityBenchmarkReport {
  checkedAt: string;
  mode: 'rust-remote' | 'ts-parity-fallback';
  contractChecksum: string;
  allPassed: boolean;
  totalDurationMs: number;
  kernels: ComputeKernelBenchmarkItem[];
}

export interface ComputeBridgeConfig {
  rustEngineUrl?: string;
  serviceToken?: string;
  timeoutMs?: number;
}

/**
 * The guard for the address of the compute sidecar.
 *
 * The sidecar is reached over the network, and the address comes from the
 * environment. Without a guard, an address that points at a private or a
 * metadata address is called and the answer is handed back to whoever
 * asked. The other three upstreams of the workspace are guarded the same
 * way.
 */
export function validateSafeRustEngineUrl(
  rawUrl: string
): { ok: true; baseUrl: string } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid CRAFT_RUST_ENGINE_URL format.' };
  }

  // The host is stripped of its brackets and of the zone a link-local
  // address may carry, because the address a URL keeps is not the shape the
  // rules below are written for.
  const rawHost = parsed.hostname.toLowerCase();
  const host = rawHost.replace(/^\[/, '').replace(/\]$/, '').split('%')[0] ?? '';
  const isLocalDev =
    host === 'localhost' || host === '127.0.0.1' || host === 'server-rust';

  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalDev)) {
    return {
      ok: false,
      reason:
        'CRAFT_RUST_ENGINE_URL must use https:// (or http://localhost for local Rust compute dev).',
    };
  }

  // The rules of the address are in one place, so every upstream of the
  // workspace is held to the same ones.
  if (!isLocalDev && isPrivateOrMetadataHost(host)) {
    return {
      ok: false,
      reason: `Blocked private or metadata host "${rawHost}" for the Rust compute sidecar.`,
    };
  }

  // The loopback over https is not the machine of the developer.
  //
  // The address of the developer is served over http, and only there. So
  // an address that says the loopback over https is refused — and the
  // address written as a number is refused too, because the parser of the
  // address turns it into the loopback.
  if (isLocalDev && parsed.protocol !== 'http:' && host !== 'server-rust') {
    return {
      ok: false,
      reason: `Blocked private or metadata host "${rawHost}" for the Rust compute sidecar.`,
    };
  }

  return { ok: true, baseUrl: parsed.toString().replace(/\/+$/, '') };
}

/**
 * Enterprise Polyglot Compute Bridge:
 * Routes all 7 heavy-compute & strict-invariant workloads to the local/remote
 * Rust Compute Sidecar (`apps/server/compute-rust`) when `CRAFT_RUST_ENGINE_URL`
 * is configured and reachable, and falls back seamlessly to contract-identical
 * TypeScript parity kernels (`ts-parity-fallback`) with identical JSON schemas.
 */
export class CraftComputeBridge {
  private readonly rustUrl: string | null;
  private readonly serviceToken: string | null;
  private readonly timeoutMs: number;
  /** Why the address of the sidecar was refused, when it was. */
  private readonly rustUrlError: string | null;

  constructor(config?: ComputeBridgeConfig) {
    const rawUrl = (config?.rustEngineUrl ?? process.env.CRAFT_RUST_ENGINE_URL ?? '').trim();
    if (!rawUrl) {
      this.rustUrl = null;
      this.rustUrlError = null;
    } else {
      const check = validateSafeRustEngineUrl(rawUrl);
      if (check.ok) {
        this.rustUrl = check.baseUrl;
        this.rustUrlError = null;
      } else {
        // An address that is refused is not called at all, and the bridge
        // falls back to the TypeScript kernels.
        this.rustUrl = null;
        this.rustUrlError = check.reason;
      }
    }
    this.serviceToken =
      (config?.serviceToken ?? process.env.CRAFT_RUST_ENGINE_TOKEN ?? '').trim() || null;
    this.timeoutMs = config?.timeoutMs ?? 2500;
  }

  getMode(): 'rust-remote' | 'ts-parity-fallback' {
    return this.rustUrl ? 'rust-remote' : 'ts-parity-fallback';
  }

  getRustUrl(): string | null {
    return this.rustUrl;
  }

  /** Why the address of the sidecar was refused, when it was. */
  getRustUrlError(): string | null {
    return this.rustUrlError;
  }

  getContractChecksum(): string {
    return SCHEMA_VERSION_CONTRACT.masterChecksum;
  }

  listSupportedEndpoints(): ReadonlyArray<{ method: string; path: string; purpose: string }> {
    return API_ROUTES_CONTRACT.rustComputeEndpoints;
  }

  private buildHeaders(traceparent?: string): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Craft-Contract-Checksum': this.getContractChecksum(),
    };
    if (this.serviceToken) {
      headers.Authorization = `Bearer ${this.serviceToken}`;
    }
    // The trace is carried on to the sidecar — so the work it does
    // belongs to the same trace as the work that was asked for.
    if (traceparent) {
      headers.traceparent = traceparent;
    }
    return headers;
  }

  private async getRust<T>(endpointPath: string, traceparent?: string): Promise<T | null> {
    if (!this.rustUrl) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.rustUrl}${endpointPath}`, {
        method: 'GET',
        headers: this.buildHeaders(traceparent),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async postRust<T>(
    endpointPath: string,
    body: unknown,
    traceparent?: string
  ): Promise<T | null> {
    if (!this.rustUrl) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.rustUrl}${endpointPath}`, {
        method: 'POST',
        headers: this.buildHeaders(traceparent),
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async checkHealth(): Promise<ComputeHealthReport> {
    const started = Date.now();
    const contractChecksum = this.getContractChecksum();
    const remote = await this.getRust<{ status?: string; contractChecksum?: string }>('/compute/health');
    const latencyMs = Math.max(1, Date.now() - started);

    if (remote && remote.status === 'ok') {
      const remoteChecksum = remote.contractChecksum ?? null;
      return {
        status: 'ok',
        mode: 'rust-remote',
        activeEngine: 'rust-compute',
        rustReachable: true,
        rustUrl: this.rustUrl,
        rustUrlError: this.rustUrlError,
        contractChecksum,
        remoteChecksum,
        checksumAligned: remoteChecksum === contractChecksum,
        latencyMs,
        endpoints: this.listSupportedEndpoints(),
      };
    }

    return {
      status: 'ok',
      mode: this.getMode(),
      activeEngine: 'ts-parity-fallback',
      rustReachable: false,
      rustUrl: this.rustUrl,
      rustUrlError: this.rustUrlError,
      contractChecksum,
      remoteChecksum: null,
      // There is no checksum of the sidecar to compare with, so there is
      // no answer to give. It used to say "aligned", which claimed a
      // comparison that was never made — and a client that trusted it
      // believed the sidecar and the contracts agreed, when the sidecar
      // was not even there.
      checksumAligned: null,
      latencyMs,
      endpoints: this.listSupportedEndpoints(),
    };
  }

  async evaluateRbac(input: RbacEvaluationInput): Promise<RbacEvaluationResult> {
    const remote = await this.postRust<Omit<RbacEvaluationResult, 'engine'>>(
      '/compute/rbac/evaluate',
      input
    );
    if (remote) {
      return { ...remote, engine: 'rust-compute' };
    }

    const policy = RBAC_CONTRACT.policies.find((p) => p.worldSlug === input.worldSlug);
    if (!policy) {
      // An unlisted world is a standard-tier open workspace, the same way the
      // Rust engine resolves it.
      return {
        engine: 'ts-parity-fallback',
        allowed: true,
        role: input.role,
        worldSlug: input.worldSlug,
        sensitivity: 'standard',
        reason: null,
      };
    }

    // A standard-tier world is open to every role.
    if (policy.sensitivity.toLowerCase() === 'standard') {
      return {
        engine: 'ts-parity-fallback',
        allowed: true,
        role: input.role,
        worldSlug: policy.worldSlug,
        sensitivity: policy.sensitivity,
        reason: null,
      };
    }

    const allowedList =
      input.mode === 'read' ? policy.allowedReadRoles : policy.allowedWriteRoles;
    const allowed = allowedList.some((r) => r.toLowerCase() === input.role.toLowerCase());
    return {
      engine: 'ts-parity-fallback',
      allowed,
      role: input.role,
      worldSlug: policy.worldSlug,
      sensitivity: policy.sensitivity,
      // The reason reads the way the Rust engine reads it, so a refusal is
      // explained in the same words whichever engine answered.
      //
      // It used to read differently, and the answer of a refusal depended
      // on whether the sidecar happened to be running.
      reason: allowed
        ? null
        : `Role "${input.role}" is not authorized to ${input.mode === 'read' ? 'view records in' : 'modify or execute actions in'} "${policy.worldSlug}" (${policy.sensitivity.toUpperCase()} tier — requires ${allowedList.join(' or ')}).`,
      // The policy is sent as well, the way the Rust engine sends it.
      policy,
    };
  }

  async reconcileLedger(entries: LedgerEntryInput[]): Promise<LedgerReconciliationResult> {
    const remote = await this.postRust<LedgerReconciliationResult>('/compute/ledger/reconcile', {
      entries,
    });
    if (remote) return { ...remote, engine: 'rust-compute' };

    // The amounts are whole numbers of cents, and they are read as such.
    //
    // They used to be read through a float, so an amount beyond the safe
    // range of a number lost its last digits — and a ledger whose
    // difference was one cent was reported as balanced, while the Rust
    // engine reported it as unbalanced. The verdict of a reconciliation
    // depended on whether the sidecar happened to be running.
    let totalDebit = 0n;
    let totalCredit = 0n;
    const normalized: string[] = [];
    for (const entry of entries) {
      const debit = toCents(entry.debitCents);
      const credit = toCents(entry.creditCents);
      totalDebit += debit;
      totalCredit += credit;
      normalized.push(`${entry.refCode}:${debit}:${credit}:${entry.currency}`);
    }
    // The difference of the two totals is the difference of the two, and
    // it is checked as well — so a ledger whose totals are each held and
    // whose difference is not is refused too.
    //
    // The totals used to be saturated, and the saturation hid the
    // difference: a debit of `i128::MAX + 10` against a credit of
    // `i128::MAX + 8` — a true difference of two cents — was reported as
    // balanced, with a variance of zero. So the verdict of the ledger
    // depended on whether the sidecar happened to be running.
    const variance = totalDebit - totalCredit;
    if (!isWithinLedgerRange(totalDebit) || !isWithinLedgerRange(totalCredit)) {
      // A ledger whose total is out of range is REFUSED — the accounting
      // does not answer with a number it cannot hold, and it says so
      // instead of hiding the difference.
      return {
        engine: 'ts-parity-fallback',
        balanced: false,
        // The totals are not reported as numbers, because they are not
        // known.
        totalDebitCents: '',
        totalCreditCents: '',
        varianceCents: '',
        entryCount: entries.length,
        checksum: '',
        refused: `The total of the ledger is out of range: the accounting holds whole numbers of cents up to ${MAX_LEDGER_CENTS}.`,
      };
    }
    if (!isWithinLedgerRange(variance)) {
      return {
        engine: 'ts-parity-fallback',
        balanced: false,
        totalDebitCents: '',
        totalCreditCents: '',
        varianceCents: '',
        entryCount: entries.length,
        checksum: '',
        refused: `The difference of the totals is out of range: the debits are ${totalDebit} and the credits are ${totalCredit}.`,
      };
    }
    // The checksum is made of the amounts as they were read, the way the
    // Rust engine makes it — so the two planes give the same checksum for
    // the same ledger, even when the amount was written as "01200".
    const canonical = normalized.join('|');
    const checksum = crypto.createHash('sha256').update(canonical).digest('hex');

    return {
      engine: 'ts-parity-fallback',
      balanced: variance === 0n,
      totalDebitCents: totalDebit.toString(),
      totalCreditCents: totalCredit.toString(),
      varianceCents: variance.toString(),
      entryCount: entries.length,
      checksum,
    };
  }

  async buildWorkflowPlan(code: string): Promise<WorkflowPlanResult | null> {
    const remote = await this.postRust<Omit<WorkflowPlanResult, 'engine'>>(
      '/compute/workflow/plan',
      { code }
    );
    if (remote) {
      return { ...remote, engine: 'rust-compute' };
    }

    const wf = WORKFLOWS_CONTRACT.workflows.find(
      (item) => item.code.toLowerCase() === code.trim().toLowerCase()
    );
    if (!wf) return null;

    const stepSlugs = wf.steps.map((step) =>
      typeof step === 'string' ? step : step.worldSlug
    );
    const seen = new Set<string>();
    let acyclic = true;
    for (const slug of stepSlugs) {
      if (seen.has(slug)) {
        acyclic = false;
        break;
      }
      seen.add(slug);
    }

    return {
      engine: 'ts-parity-fallback',
      code: wf.code,
      name: wf.name,
      acyclic,
      steps: stepSlugs,
    };
  }

  async analyzeConstellation(
    edges: GraphEdgeInput[],
    queueDepths: Record<string, number> = {}
  ): Promise<GraphAnalysisResult> {
    const remote = await this.postRust<{ scores: WorldBottleneckScore[] }>(
      '/compute/graph/analyze',
      { edges, queueDepths }
    );
    if (remote && Array.isArray(remote.scores)) {
      return { engine: 'rust-compute', scores: remote.scores };
    }

    const degrees = new Map<string, number>();
    for (const edge of edges) {
      degrees.set(edge.from, (degrees.get(edge.from) ?? 0) + 1);
      degrees.set(edge.to, (degrees.get(edge.to) ?? 0) + 1);
    }

    const scores: WorldBottleneckScore[] = Array.from(degrees.entries()).map(
      ([worldSlug, degree]) => {
        const queueDepth = Math.max(0, Math.round(queueDepths[worldSlug] ?? 0));
        const riskScore = degree * 1.25 + queueDepth * 3.5;
        return { worldSlug, degree, queueDepth, riskScore };
      }
    );

    // The scores are ordered by the risk and then by the name of the
    // world.
    //
    // The name is compared by its bytes, the way the Rust engine
    // compares it. It used to be compared by the rules of the language,
    // which put `'a'` before `'Z'` — while the bytes put `'Z'` first. So
    // the same graph came back in a different order depending on which
    // engine answered, and the client could not tell which world was the
    // greatest bottleneck.
    scores.sort(
      (a, b) => b.riskScore - a.riskScore || compareBytes(a.worldSlug, b.worldSlug)
    );
    return {
      engine: 'ts-parity-fallback',
      scores,
    };
  }

  async computeAuditHash(params: {
    previousHash: string;
    workspaceId: string;
    actorId: string;
    action: string;
    target: string;
    payloadJson: string;
    timestamp: string;
  }): Promise<AuditHashResult> {
    const remote = await this.postRust<AuditHashResult>('/compute/audit/hash', params);
    if (remote) return { ...remote, engine: 'rust-compute' };

    const preimage = [
      params.previousHash,
      params.workspaceId,
      params.actorId,
      params.action,
      params.target,
      params.payloadJson,
      params.timestamp,
    ].join('|');

    return {
      engine: 'ts-parity-fallback',
      hash: crypto.createHash('sha256').update(preimage).digest('hex'),
      previousHash: params.previousHash,
      algorithm: 'SHA-256',
    };
  }

  async mergeSyncDelta(params: {
    worldSlug?: string;
    currentHlc: string;
    currentRev: number;
    incomingHlc: string;
    incomingBaseRev?: number;
  }): Promise<SyncMergeDecision & { engine: ComputeEngineSource }> {
    const remote = await this.postRust<SyncMergeDecision>('/compute/sync/merge', params);

    // The answer of the sidecar has to be a decision — with the outcome
    // it gives.
    //
    // It used to be taken as it was — so a sidecar that answered with
    // something else, or with nothing at all, gave a decision with no
    // outcome. And the outcome was written to the log of the changes,
    // where it may not be empty — so every change of the workspace was
    // refused, and the message of the database went to the caller.
    //
    // So an answer that is not a decision is not taken — and the merge
    // of this plane answers it.
    if (remote && isSyncMergeDecision(remote)) {
      return { ...remote, engine: 'rust-compute' };
    }
    return {
      ...resolveSyncConflict(params),
      engine: 'ts-parity-fallback',
    };
  }

  /**
   * Executes all 6 deterministic compute kernels against the active engine
   * (Rust Sidecar if online, or contract-identical TS parity fallback) to verify
   * end-to-end polyglot compute readiness locally.
   */
  async runParitySelfTest(): Promise<ComputeParityBenchmarkReport> {
    const suiteStart = Date.now();
    const kernels: ComputeKernelBenchmarkItem[] = [];

    // 1. RBAC Evaluation
    {
      const t0 = Date.now();
      const res = await this.evaluateRbac({
        role: 'Operator',
        worldSlug: 'payroll-mint',
        mode: 'write',
      });
      kernels.push({
        id: 'rbac-evaluate',
        endpoint: 'POST /compute/rbac/evaluate',
        label: 'RBAC Policy Guard (craft-rbac)',
        engine: res.engine,
        passed: res.allowed === false && res.sensitivity === 'privileged',
        durationMs: Math.max(1, Date.now() - t0),
        summary: `Operator write to payroll-mint -> ${res.allowed ? 'ALLOW' : 'DENY'} (${res.sensitivity})`,
      });
    }

    // 2. Double-Entry Ledger Reconciliation
    {
      const t0 = Date.now();
      const res = await this.reconcileLedger([
        { refCode: 'JRN-1001', debitCents: 125000, creditCents: 0, currency: 'USD' },
        { refCode: 'JRN-1002', debitCents: 0, creditCents: 125000, currency: 'USD' },
      ]);
      kernels.push({
        id: 'ledger-reconcile',
        endpoint: 'POST /compute/ledger/reconcile',
        label: 'Double-Entry Ledger (craft-ledger)',
        engine: res.engine,
        passed: res.balanced && res.varianceCents === '0' && res.checksum.length === 64,
        durationMs: Math.max(1, Date.now() - t0),
        summary: `Balanced=${res.balanced} · variance=${res.varianceCents}¢ · sha256=${res.checksum.slice(0, 12)}…`,
      });
    }

    // 3. Workflow A-J DAG Planner
    {
      const t0 = Date.now();
      const res = await this.buildWorkflowPlan('A');
      kernels.push({
        id: 'workflow-plan',
        endpoint: 'POST /compute/workflow/plan',
        label: 'Workflow A-J DAG Planner (craft-workflow)',
        engine: res?.engine ?? 'ts-parity-fallback',
        passed: Boolean(res && res.acyclic && res.steps.length >= 2),
        durationMs: Math.max(1, Date.now() - t0),
        summary: res
          ? `Workflow ${res.code} (${res.name}) · ${res.steps.length} steps · acyclic=${res.acyclic}`
          : 'Workflow A not found',
      });
    }

    // 4. 99-Node Constellation Graph Bottleneck Radar
    {
      const t0 = Date.now();
      const res = await this.analyzeConstellation(
        [
          { from: 'mission-yard', to: 'garage' },
          { from: 'garage', to: 'circuit-lab' },
          { from: 'circuit-lab', to: 'signal-tower' },
        ],
        { garage: 4, 'circuit-lab': 2 }
      );
      const top = res.scores[0];
      kernels.push({
        id: 'graph-analyze',
        endpoint: 'POST /compute/graph/analyze',
        label: 'Constellation Bottleneck Radar (craft-graph)',
        engine: res.engine,
        passed: Boolean(top && top.worldSlug === 'garage' && top.riskScore === 16.5),
        durationMs: Math.max(1, Date.now() - t0),
        summary: top
          ? `Top bottleneck: ${top.worldSlug} (deg=${top.degree}, queue=${top.queueDepth}, risk=${top.riskScore})`
          : 'No graph nodes scored',
      });
    }

    // 5. SHA-256 Tamper-Evident Audit Hash
    {
      const t0 = Date.now();
      const res = await this.computeAuditHash({
        previousHash: 'GENESIS',
        workspaceId: 'ws-craft-hq',
        actorId: 'usr-admin',
        action: 'compute.parity.probe',
        target: 'craft-compute-rust',
        payloadJson: '{"probe":true}',
        timestamp: '2026-01-01T00:00:00.000Z',
      });
      kernels.push({
        id: 'audit-hash',
        endpoint: 'POST /compute/audit/hash',
        label: 'SHA-256 Audit Chain (craft-audit)',
        engine: res.engine,
        passed: res.algorithm === 'SHA-256' && res.hash.length === 64,
        durationMs: Math.max(1, Date.now() - t0),
        summary: `SHA-256 chain hash verified (${res.hash.slice(0, 14)}…)`,
      });
    }

    // 6. Local-First HLC Conflict Merge
    {
      const t0 = Date.now();
      const res = await this.mergeSyncDelta({
        worldSlug: 'garage',
        currentHlc: '1740000000000#0001@web',
        currentRev: 3,
        incomingHlc: '1740000000100#0000@tauri-desktop',
        incomingBaseRev: 3,
      });
      kernels.push({
        id: 'sync-merge',
        endpoint: 'POST /compute/sync/merge',
        label: 'HLC Sync Conflict Merge (craft-sync-core)',
        engine: res.engine,
        passed: res.outcome === 'applied' && res.winningHlc === '1740000000100#0000@tauri-desktop',
        durationMs: Math.max(1, Date.now() - t0),
        summary: `Outcome=${res.outcome} · winner=${res.winningHlc} (${res.reason})`,
      });
    }

    return {
      checkedAt: new Date().toISOString(),
      mode: this.getMode(),
      contractChecksum: this.getContractChecksum(),
      allPassed: kernels.every((k) => k.passed),
      totalDurationMs: Math.max(1, Date.now() - suiteStart),
      kernels,
    };
  }
}

export const defaultComputeBridge = new CraftComputeBridge();

/**
 * An amount of cents, as a whole number.
 *
 * The amount is read from its text, so an amount beyond the safe range of
 * a number keeps every digit it has. A number of the language is only
 * used when it is a whole number that the language can hold exactly.
 */
export function toCents(value: string | number): bigint {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new Error(`An amount must be a whole number of cents: ${String(value)}`);
    }
    return BigInt(value);
  }
  const text = String(value).trim();
  if (!/^[+-]?\d+$/.test(text)) {
    throw new Error(`An amount must be a whole number of cents: ${text}`);
  }
  return BigInt(text);
}

/**
 * The largest whole number of cents the accounting holds.
 *
 * It is the same range the Rust engine holds — a signed one hundred and
 * twenty-eight bit integer — so the two planes agree about what a ledger
 * can hold, and a ledger that one of them refuses is refused by the
 * other one too.
 */
export const MAX_LEDGER_CENTS = 170141183460469231731687303715884105727n;

/**
 * Whether a whole number of cents fits in the range of the accounting.
 *
 * A total that does not fit is refused — and not saturated. The
 * saturation hid the difference: a debit of `i128::MAX + 10` against a
 * credit of `i128::MAX + 8` is a true difference of two cents, and the
 * saturated engine reported it as balanced.
 */
export function isWithinLedgerRange(value: bigint): boolean {
  return value <= MAX_LEDGER_CENTS && value >= -MAX_LEDGER_CENTS - 1n;
}
