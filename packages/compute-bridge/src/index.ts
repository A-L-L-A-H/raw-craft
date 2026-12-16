import crypto from 'node:crypto';
import {
  API_ROUTES_CONTRACT,
  RBAC_CONTRACT,
  SCHEMA_VERSION_CONTRACT,
  WORKFLOWS_CONTRACT,
} from '@craft/contracts';
import { compareBytes, resolveSyncConflict, type SyncMergeDecision } from '@craft/sync-client';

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

  // An IPv4 address that an IPv6 address maps.
  //
  // The address is written in hexadecimal, the way the URL keeps it.
  const mappedIpv4 = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host);
  const mappedIsLoopbackOrPrivate = mappedIpv4
    ? (() => {
        const high = Number.parseInt(mappedIpv4[1], 16);
        const low = Number.parseInt(mappedIpv4[2], 16);
        // The two halves of the address, as an IPv4 address.
        const first = high >> 8;
        const second = high & 0xff;
        const third = low >> 8;
        const fourth = low & 0xff;
        return (
          first === 127 ||
          first === 10 ||
          (first === 172 && second >= 16 && second <= 31) ||
          (first === 192 && second === 168) ||
          (first === 169 && second === 254) ||
          first === 0
        );
      })()
    : false;

  // An IPv4 address written as a number.
  //
  // "2130706433" is 127.0.0.1 in base ten, "017700000001" is it in base
  // eight, and "0x7f000001" is it in base sixteen. The parser of the
  // address refused all of them, so they were taken for names — and a name
  // was never resolved.
  const numericHost = numericAddress(host);

  if (
    !isLocalDev &&
    (host === '::1' ||
      host === '0:0:0:0:0:0:0:1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^0\./.test(host) ||
      // An IPv6 unique-local address (fc00::/7).
      /^f[cd][0-9a-f]{2}:/.test(host) ||
      // An IPv6 link-local address (fe80::/10).
      /^fe[89ab][0-9a-f]:/.test(host) ||
      mappedIsLoopbackOrPrivate ||
      // An IPv4 address written as a number.
      (numericHost !== null &&
        (numericHost.startsWith('127.') ||
          numericHost.startsWith('10.') ||
          numericHost.startsWith('192.168.') ||
          numericHost.startsWith('169.254.') ||
          numericHost.startsWith('0.') ||
          /^172\.(1[6-9]|2\d|3[0-1])\./.test(numericHost))))
  ) {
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
 * An IPv4 address that was written as a number.
 *
 * "2130706433" is 127.0.0.1 in base ten, "017700000001" is it in base
 * eight, and "0x7f000001" is it in base sixteen. The parser of the
 * address refused all of them, so they were taken for names — and a name
 * was never resolved, so every one of them passed the rules.
 */
function numericAddress(host: string): string | null {
  if (!/^\d+$/.test(host)) {
    // The hexadecimal form.
    const hex = /^0x([0-9a-f]+)$/.exec(host);
    if (!hex) return null;
    return ipv4FromNumber(Number.parseInt(hex[1], 16));
  }
  // The decimal form, and the octal form when it has a leading zero.
  const value = Number.parseInt(host, host.startsWith('0') && host.length > 1 ? 8 : 10);
  if (!Number.isFinite(value) || value < 0 || value > 0xffffffff) return null;
  return ipv4FromNumber(value);
}

/**
 * The four parts of an IPv4 address, from the number that holds it.
 */
function ipv4FromNumber(value: number): string {
  return [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff].join('.');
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

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Craft-Contract-Checksum': this.getContractChecksum(),
    };
    if (this.serviceToken) {
      headers.Authorization = `Bearer ${this.serviceToken}`;
    }
    return headers;
  }

  private async getRust<T>(endpointPath: string): Promise<T | null> {
    if (!this.rustUrl) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.rustUrl}${endpointPath}`, {
        method: 'GET',
        headers: this.buildHeaders(),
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

  private async postRust<T>(endpointPath: string, body: unknown): Promise<T | null> {
    if (!this.rustUrl) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.rustUrl}${endpointPath}`, {
        method: 'POST',
        headers: this.buildHeaders(),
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
    const variance = totalDebit - totalCredit;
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
    if (remote) return { ...remote, engine: 'rust-compute' };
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
