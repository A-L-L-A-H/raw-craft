import type { SkillCategory } from '@craft/contracts';

export interface AddonSummary {
  id: string;
  name: string;
  version: string;
  worldSlug: string | null;
  continent: string | null;
  depends: string[];
  layoutPreset: string;
  modelsCount: number;
  viewsCount: number;
  installed: boolean;
}

export interface CraftValidationIssue {
  path: string;
  message: string;
  code?: string;
}

export interface CraftSdkConfig {
  /** Base origin for Data Plane / Gateway requests (empty string for relative same-origin browser calls). */
  baseUrl?: string;
  /** Prefix for Control Plane routes (defaults to '/api/control-plane'; set to '' when calling a standalone Edge/Go Control Plane origin). */
  controlPlanePrefix?: string;
  /** Optional dynamic token provider; takes precedence over the SDK's in-memory session token when returning a non-null value. */
  tokenProvider?: () => string | null | undefined;
  /** Custom fetch implementation (useful for Node tests, SSR, or Tauri wrappers). */
  fetchImpl?: typeof fetch;
  /** Default request timeout in milliseconds (0 disables timeout). */
  timeoutMs?: number;
  /** Optional callback invoked when the server responds with HTTP 401. */
  onUnauthorized?: () => void;
  /** Optional EventSource constructor override for SSE streams. */
  eventSourceImpl?: typeof EventSource;
}

export interface CraftStreamSubscription {
  close: () => void;
}

export interface LiveAgentStreamEvent {
  type?: string;
  event?: string;
  timestamp?: string;
  subAgent?: string;
  message?: string;
  sessionId?: string;
  pipelineId?: string;
  patchId?: string;
  data?: unknown;
  [key: string]: unknown;
}

export interface WorkflowRunStepDto {
  id: string;
  runId: string;
  stepOrder: number;
  worldSlug: string;
  worldName: string;
  action: string;
  status: 'pending' | 'active' | 'completed';
  executedAt: string | null;
}

export interface WorkflowRunDto {
  id: string;
  workspaceId: string;
  workflowCode: string;
  workflowName: string;
  mode: 'preview' | 'live';
  status: 'running' | 'completed';
  currentStepIndex: number;
  workItemId: string | null;
  createdAt: string;
  updatedAt: string;
  steps: WorkflowRunStepDto[];
}

export interface AiMessageDto {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface AiSessionDto {
  id: string;
  workspaceId: string;
  worldSlug: string;
  title: string;
  model: string;
  createdAt: string;
  updatedAt: string;
  messages: AiMessageDto[];
}

export interface AgentProposalDto {
  id: string;
  workspaceId: string;
  agentPersona: string;
  missionPrompt: string;
  toolName: 'create_work_item' | 'handoff_work_item' | 'emit_nexus_pulse' | 'activate_world_addon';
  toolArgs: Record<string, unknown>;
  rationale: string;
  status: 'pending' | 'executed' | 'rejected';
  executionResult: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface OidcDiscoveryDto {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  jwks_uri: string;
  code_challenge_methods_supported: string[];
  scopes_supported: string[];
}

export interface OidcUserinfoDto {
  sub: string;
  email: string;
  name: string;
  role: string;
  scope: string;
  iss: string;
}

export interface WebhookEndpointDto {
  id: string;
  workspaceId: string;
  url: string;
  events: string[];
  active: boolean;
  createdAt: string;
}

export interface WebhookDeliveryDto {
  id: string;
  endpointId: string | null;
  direction: 'outbound' | 'inbound';
  source: string;
  eventType: string;
  signatureValid: boolean;
  statusCode: number;
  payloadJson: string;
  createdAt: string;
}

export interface DxTelemetrySummaryDto {
  edgeUpstreamConfigured?: boolean;
  totalSpans: number;
  errorSpans: number;
  errorRatePct: number;
  avgLatencyMs: number;
  agentTurns: number;
  toolInvocations: number;
  totalTokens: number;
  servicesActive: string[];
  recentSpans: Array<{
    spanId: string;
    traceId: string;
    serviceName: string;
    operationName: string;
    statusCode: 'OK' | 'ERROR';
    durationMs: number;
    recordedAt: string;
  }>;
}

export interface SyncedBrainTaskDto {
  taskId: string;
  title: string;
  status: string;
  priority: string;
  domain: string;
  worldSlug: string;
  owner: string;
  dependsOn: string[];
  tags: string[];
  contentHash: string;
  hlc: string;
  deviceId: string;
  updatedAt: string;
}

export interface PolicyEvaluationDto {
  allowed: boolean;
  requiresAdmin: boolean;
  diffLineCount: number;
  violations: string[];
  warnings: string[];
  evaluationHash: string;
  evaluatedAt: string;
}

export interface PolicyGuardConfigDto {
  protectedReadOnlyGlobs: string[];
  adminOnlyWriteGlobs: string[];
  maxDiffLinesPerPatch: number;
  allowedApprovalRoles: string[];
  autoVerifyOnApprove: boolean;
  autoRollbackOnFail: boolean;
  autoVerifyChecks: string[];
  updatedAt: string;
}

export interface DualProviderStatusDto {
  id: 'gemini' | 'openai-compatible';
  label: string;
  model: string;
  configured: boolean;
  endpointHint: string;
}

export interface McpServerDto {
  id: string;
  uri: string;
  name: string;
  category: 'filesystem' | 'brain' | 'verification' | 'database' | 'governance';
  description: string;
  enabled: boolean;
  builtIn: boolean;
  tools: Array<{
    name: string;
    description: string;
    readOnly: boolean;
    sampleArgs: Record<string, unknown>;
  }>;
  assignedSubAgents: string[];
}

export interface AgentSkillDto {
  id: string;
  slug: string;
  name: string;
  category: SkillCategory;
  version: string;
  description: string;
  instructionPrompt: string;
  requiredMcpUris: string[];
  mountedSubAgents: string[];
  safetyTier: 'read-only' | 'staged-diff' | 'governance';
  enabled: boolean;
  builtIn: boolean;
  updatedAt: string;
}

export interface OfflineWorkspaceSnapshotDto {
  formatVersion: 'craft-forge-snapshot-v1';
  exportedAt: string;
  checksumSha256: string;
  payload: {
    policy: PolicyGuardConfigDto;
    mcpServers: McpServerDto[];
    skills: AgentSkillDto[];
    sessions: CodingAgentSessionDto[];
    patches: StagedPatchDto[];
    brainChecksum: string;
    brainTasksCount: number;
  };
}

export interface BrainTaskDto {
  id: string;
  title: string;
  status: 'backlog' | 'ready' | 'in_progress' | 'review' | 'blocked' | 'done';
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  domain: string;
  worldSlug: string;
  owner: string;
  dependsOn: string[];
  tags: string[];
  updatedAt: string;
  filePath: string;
  bodySummary: string;
  contentHash: string;
}

export interface BrainDagCompiledDto {
  index: {
    version: string;
    checksum: string;
    stats: {
      totalTasks: number;
      byStatus: Record<string, number>;
      byDomain: Record<string, number>;
      decisionsCount: number;
      contextPacksCount: number;
    };
    tasks: BrainTaskDto[];
  };
  graph: {
    version: string;
    nodes: Array<{ id: string; title: string; status: string; priority: string; domain: string }>;
    edges: Array<{ from: string; to: string; kind: 'depends_on' }>;
    cycles: string[][];
    readyQueue: string[];
  };
}

export interface StagedPatchDto {
  id: string;
  batchId?: string | null;
  sessionId: string;
  subAgent: string;
  filePath: string;
  rationale: string;
  unifiedDiff: string;
  beforeContent?: string;
  afterContent?: string;
  beforeHash?: string;
  policyEval?: PolicyEvaluationDto | null;
  verifyResults?: Array<{
    check: string;
    label: string;
    ok: boolean;
    exitCode: number;
    durationMs: number;
    stdout: string;
    stderr: string;
  }>;
  rollbackReason?: string | null;
  status: 'pending_approval' | 'applied' | 'rejected' | 'rolled_back' | 'rolled_back_auto';
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface PatchBatchDto {
  id: string;
  title: string;
  sessionId: string;
  subAgent: string;
  patchIds: string[];
  filePaths: string[];
  status: 'pending_approval' | 'applied' | 'rejected' | 'rolled_back' | 'rolled_back_auto';
  verifyResults: Array<{
    check: string;
    label: string;
    ok: boolean;
    exitCode: number;
    durationMs: number;
    stdout: string;
    stderr: string;
  }>;
  rollbackReason: string | null;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface PortableCartridgePackDto {
  formatVersion: 'craft-cartridge-pack-v1';
  packId: string;
  name: string;
  version: string;
  description: string;
  author: string;
  exportedAt: string;
  checksumSha256: string;
  payload: {
    skills: Array<Omit<AgentSkillDto, 'updatedAt' | 'builtIn'>>;
    mcpBindings: Array<{
      serverId: string;
      enabled: boolean;
      assignedSubAgents: string[];
    }>;
  };
}

export interface StarterCartridgeCatalogItemDto {
  packId: string;
  name: string;
  version: string;
  category: 'rust-systems' | 'refactoring' | 'secops' | 'local-first';
  description: string;
  skillsCount: number;
  recommendedSubAgents: string[];
  installed: boolean;
  installedSkillsCount: number;
  sealedPack: PortableCartridgePackDto;
}

export interface CodingAgentSessionDto {
  id: string;
  traceId: string;
  taskId: string | null;
  provider?: 'gemini' | 'openai-compatible' | 'deterministic';
  prompt: string;
  pinnedFiles?: string[];
  mountedSkills?: string[];
  mode: string;
  model: string;
  status: 'running' | 'completed' | 'needs_approval' | 'failed';
  summary: string;
  error: string | null;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  tokenEstimate: number;
  toolCalls: Array<{
    id: string;
    subAgent: string;
    toolName: string;
    ok: boolean;
    durationMs: number;
    summary: string;
    timestamp: string;
  }>;
  subAgentRuns: Array<{
    id: string;
    role: string;
    objective: string;
    status: string;
    durationMs: number;
    summary: string;
    toolCallsCount: number;
    stagedPatchIds: string[];
  }>;
  stagedPatchIds: string[];
}

export interface CodingAgentStatusDto {
  model: string;
  geminiConfigured: boolean;
  providers: DualProviderStatusDto[];
  /**
   * The path of the workspace of the machine is not here.
   *
   * It carries the name of the user and the shape of the folders, and
   * the status is served to anybody who asks for it.
   */
  tools: string[];
  allowlistedChecks: Array<{ name: string; label: string }>;
  subAgents: Array<{
    role: string;
    title: string;
    mission: string;
    readOnly: boolean;
    allowedTools: string[];
    mountedSkills?: string[];
    mountedMcpServers?: string[];
  }>;
  policy: PolicyGuardConfigDto;
  mcpServers: McpServerDto[];
  skills: AgentSkillDto[];
  recentSessions: CodingAgentSessionDto[];
  recentPipelines?: DurablePipelineDto[];
  stagedPatches: StagedPatchDto[];
  patchBatches?: PatchBatchDto[];
}

export interface PipelineStageArtifactDto {
  role: 'architect' | 'coder' | 'reviewer' | 'verifier';
  title: string;
  status: 'pending' | 'running' | 'completed' | 'awaiting_hitl' | 'skipped' | 'failed';
  sessionId: string | null;
  batonSummary: string;
  stagedPatchIds: string[];
  checkResults: Array<{
    check: string;
    label: string;
    ok: boolean;
    exitCode: number;
    durationMs: number;
  }>;
  durationMs: number;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface DurablePipelineDto {
  id: string;
  goal: string;
  taskId: string | null;
  provider: 'gemini' | 'openai-compatible' | 'deterministic';
  mode: 'autonomous_llm' | 'deterministic_chain';
  status: 'running' | 'awaiting_hitl' | 'completed' | 'failed' | 'aborted';
  currentStageIndex: number;
  stages: PipelineStageArtifactDto[];
  pendingPatchIds: string[];
  pinnedFiles: string[];
  error: string | null;
  createdAt: string;
  updatedAt: string;
  totalDurationMs: number;
}

export interface CraftDoctorCheckDto {
  id: string;
  pillar: string;
  status: 'pass' | 'warn' | 'fail';
  summary: string;
  remediation: string;
  durationMs: number;
}

export interface CraftDoctorReportDto {
  overallStatus: 'pass' | 'warn' | 'fail';
  checkedAt: string;
  durationMs: number;
  passedCount: number;
  warnCount: number;
  failedCount: number;
  checks: CraftDoctorCheckDto[];
}

export interface ComputeStatusDto {
  mode: 'rust-remote' | 'ts-parity-fallback';
  activeEngine: 'rust-compute' | 'ts-parity-fallback';
  rustReachable: boolean;
  rustUrl: string | null;
  contractChecksum: string;
  /**
   * Whether the two checksums are the same — `null` when there was
   * nothing to compare, because the sidecar was not reachable.
   */
  checksumAligned: boolean | null;
  latencyMs: number;
  endpoints: Array<{ method: string; path: string; purpose: string }>;
  contracts: {
    schemaVersion: string;
    masterChecksum: string;
    totalWorlds: number;
    workflowsCount: number;
  };
  auditChainHead: AuditChainEntryDto | null;
}

/**
 * One entry of the chain of the audit.
 *
 * The names are the names of the contract.
 */
export interface AuditChainEntryDto {
  id: string;
  seq: number;
  workspaceId: string;
  actorId: string;
  action: string;
  target: string;
  payload: string;
  entryHash: string;
  prevHash: string;
  createdAt: string;
}

export interface ComputeKernelBenchmarkDto {
  id: string;
  endpoint: string;
  label: string;
  engine: 'rust-compute' | 'ts-parity-fallback';
  passed: boolean;
  durationMs: number;
  summary: string;
}

export interface ComputeParityBenchmarkDto {
  checkedAt: string;
  mode: 'rust-remote' | 'ts-parity-fallback';
  contractChecksum: string;
  allPassed: boolean;
  totalDurationMs: number;
  kernels: ComputeKernelBenchmarkDto[];
}

export interface DesktopHarnessSurfaceDto {
  id: string;
  name: string;
  transport: string;
  status: 'active' | 'parity-ready' | 'partial';
  capabilities: string;
}

export interface DesktopHarnessManifestDto {
  contractChecksum: string;
  gatewayUrl: string;
  rustComputeUrl: string;
  computeMode: 'rust-compute' | 'ts-parity-fallback';
  rustReachable: boolean;
  desktop: {
    runtime: string;
    productName: string;
    modules: string[];
    localComputeAllowedInCsp: boolean;
    localGatewayAllowedInCsp: boolean;
    commands: string[];
  };
  surfaces: DesktopHarnessSurfaceDto[];
  isolatedPackages: string[];
}

export interface EvalBenchmarkCaseDto {
  id: string;
  name: string;
  category: 'patch-accuracy' | 'policy-guard' | 'auto-verify' | 'atomic-batch' | 'brain-mcp';
  description: string;
  supportsLiveLlm: boolean;
  livePrompt: string;
  expectedKeywords: string[];
}

export interface EvalCaseResultDto {
  caseId: string;
  caseName: string;
  category: EvalBenchmarkCaseDto['category'];
  passed: boolean;
  patchAccuracyPct: number;
  autoVerifyChecked: boolean;
  autoVerifyPassed: boolean;
  policyCompliant: boolean;
  latencyMs: number;
  tokenCount: number;
  evidence: string;
}

export interface EvalRunRecordDto {
  id: string;
  label: string;
  mode: 'deterministic' | 'live_hybrid';
  provider: 'deterministic' | 'gemini' | 'openai-compatible';
  model: string;
  status: 'passed' | 'partial' | 'failed';
  totalCases: number;
  passedCases: number;
  overallScorePct: number;
  patchAccuracyPct: number;
  autoVerifyPassRatePct: number;
  avgLatencyMs: number;
  totalDurationMs: number;
  totalTokens: number;
  results: EvalCaseResultDto[];
  createdAt: string;
}

export interface EvalReplayStepDto {
  stepIndex: number;
  toolCallId: string;
  subAgent: string;
  toolName: string;
  originalOk: boolean;
  replayOk: boolean;
  originalDurationMs: number;
  replayDurationMs: number;
  driftStatus: 'identical' | 'latency_shift' | 'output_drift' | 'non_deterministic_skipped';
  notes: string;
}

export interface EvalReplayRecordDto {
  id: string;
  sourceSessionId: string;
  sourceProvider: string;
  sourceModel: string;
  replayedStepsCount: number;
  driftCount: number;
  reproducibilityScorePct: number;
  durationMs: number;
  steps: EvalReplayStepDto[];
  createdAt: string;
}

export interface EvalProviderScorecardDto {
  provider: 'deterministic' | 'gemini' | 'openai-compatible';
  runsCount: number;
  avgOverallScorePct: number;
  avgPatchAccuracyPct: number;
  avgAutoVerifyPassRatePct: number;
  avgLatencyMs: number;
  totalTokens: number;
  lastRunAt: string | null;
}

export interface EvalArenaStateDto {
  cases: EvalBenchmarkCaseDto[];
  runs: EvalRunRecordDto[];
  replays: EvalReplayRecordDto[];
  scorecard: EvalProviderScorecardDto[];
}

export interface EdgeSyncLogEntryDto {
  id: string;
  action: 'probe' | 'dry_run' | 'push' | 'pull';
  mode: 'local-only' | 'hybrid-edge' | 'in-process-d1-dryrun';
  targetOrigin: string;
  ok: boolean;
  tasksCount: number;
  spansCount: number;
  cursorHlc: string;
  latencyMs: number;
  detail: string;
  createdAt: string;
}

export interface EdgeEnvReadinessItemDto {
  key: string;
  configured: boolean;
  requiredForEdge: boolean;
  purpose: string;
}

export interface EdgeBridgeStatusDto {
  mode: 'local-only' | 'hybrid-edge';
  edgeOrigin: string | null;
  edgeUrlValid: boolean;
  edgeUrlError: string | null;
  d1MigrationReady: boolean;
  wranglerConfigReady: boolean;
  wranglerPlaceholderIdsPending: boolean;
  envChecklist: EdgeEnvReadinessItemDto[];
  localCounts: {
    brainTasks: number;
    otelSpans: number;
    webhookEndpoints: number;
    webhookDeliveries: number;
  };
  lastCursorHlc: string | null;
  history: EdgeSyncLogEntryDto[];
}

export interface IdentityStatusDto {
  mode: 'solo-local' | 'auth-plugin';
  authPluginInstalled: boolean;
  activeAuthPluginId: string | null;
  claimed: boolean;
  providerLabel: string;
}

export interface MarketplacePluginCatalogItemDto {
  id: string;
  name: string;
  version: string;
  kind: 'system-auth' | 'system-i18n' | 'world' | 'bundle';
  worldSlug: string | null;
  continent: string | null;
  category: string;
  description: string;
  depends: string[];
  coreProtected: boolean;
  installed: boolean;
  enabled: boolean;
  sha256: string;
  sizeBytes: number;
  abiVersion: 1;
  modelsCount: number;
  slotsCount: number;
  capabilities: string[];
}

export interface WasmBundleDto {
  pluginId: string;
  sha256: string;
  sizeBytes: number;
  abiVersion: number;
  capabilities: number;
  descriptor: import('@craft/kernel').CraftWasmDescriptor;
  wasmBase64: string;
}

export interface WasmInvokeResultDto {
  pluginId: string;
  opcode: number;
  resultCode: number;
  syscall: {
    opcode: number;
    arg: number;
    authorized: boolean;
  };
  abiVersion: number;
  capabilities: number;
  descriptor: import('@craft/kernel').CraftWasmDescriptor;
}


// ---------------------------------------------------------------------------
// Data plane topology, the observatory summary and the compute kernels
// ---------------------------------------------------------------------------

export interface DataPlaneHealthDto {
  status: string;
  service: string;
  plane: 'data-plane';
  runtime: 'fastify';
  isolatedWorkspace: string;
  database: {
    engine: string;
    connected: boolean;
    modelsSynced: number;
    addonsLoaded: number;
    path: string;
  };
}

/**
 * The state of one plane of the workspace.
 *
 * A plane that is not configured is not a plane that is down — so the
 * state says the two apart.
 */
export interface PlaneHealthDto {
  plane: string;
  state: 'ok' | 'degraded' | 'down' | 'not-configured';
  configured: boolean;
  url: string | null;
  latencyMs: number | null;
  detail: string | null;
}

/**
 * The state of every plane of the workspace.
 *
 * The whole is the worst of the planes — so a workspace with one plane
 * down is degraded, and not reported as well.
 */
export interface DeepHealthDto {
  status: 'ok' | 'degraded';
  planes: {
    database: PlaneHealthDto;
    computeSidecar: PlaneHealthDto;
    controlPlane: PlaneHealthDto;
    coreServer: PlaneHealthDto;
    edge: PlaneHealthDto;
  };
  database: {
    connected: boolean;
    modelsSynced: number;
    addonsLoaded: number;
  };
  uptimeSeconds: number;
  timestamp: string;
}

export interface PlanesTopologyDto {
  rootSrcRemoved: boolean;
  pureRustCoreServer: boolean;
  contracts: {
    schemaVersion: string;
    masterChecksum: string;
    totalContractedRoutes: number;
    registeredApps: number;
    registeredPackages: number;
    registeredCrates: number;
  };
  planes: {
    web: { workspace: 'apps/web' };
    apiDataPlane: { workspace: 'apps/api' };
    controlPlane: { workspace: 'apps/control-plane' };
    coreServer: { workspace: 'apps/server' };
  };
  compute: { reachable: boolean; mode: string; activeEngine: string };
  controlPlaneGo: { reachable: boolean; baseUrl: string | null };
}

export interface ObservatorySummaryDto {
  pluginId: string;
  addonId: string;
  workspaceId: string;
  declaredSlots: string[];
  ormCounts: { metrics: number; pipelines: number };
  liveEventCounters: Record<string, number>;
  lastEventAt: string | null;
}

export interface ComputeEngineSourceDto {
  engine: 'rust-compute' | 'ts-parity-fallback';
}

export interface RbacEvaluationDto extends ComputeEngineSourceDto {
  allowed: boolean;
  role: string;
  worldSlug: string;
  sensitivity: string;
  reason: string | null;
}

export interface LedgerReconciliationDto extends ComputeEngineSourceDto {
  balanced: boolean;
  totalDebitCents: string;
  totalCreditCents: string;
  varianceCents: string;
  entryCount: number;
  checksum: string;
}

export interface WorkflowPlanDto extends ComputeEngineSourceDto {
  code: string;
  name: string;
  acyclic: boolean;
  steps: string[];
}

export interface GraphAnalysisDto extends ComputeEngineSourceDto {
  scores: Array<{
    worldSlug: string;
    degree: number;
    queueDepth: number;
    riskScore: number;
  }>;
}

export interface LedgerEntryInputDto {
  refCode: string;
  debitCents: number | string;
  creditCents: number | string;
  currency: string;
}

export interface OtelSpanRecordDto {
  spanId: string;
  traceId: string;
  parentSpanId?: string;
  serviceName: string;
  plane: string;
  operationName: string;
  kind: 'client' | 'server' | 'internal' | 'db';
  statusCode: 'OK' | 'ERROR';
  durationMs: number;
  startTimeIso: string;
  recordedAt: string;
  attributes: Record<string, string | number | boolean>;
}

export interface OtelTraceGroupDto {
  traceId: string;
  rootOperation: string;
  startedAt: string;
  totalDurationMs: number;
  spanCount: number;
  errorCount: number;
  planes: string[];
  spans: OtelSpanRecordDto[];
}

export interface ObservabilityTracesDto {
  totalSpans: number;
  errorSpans: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  activePlanes: string[];
  traces: OtelTraceGroupDto[];
  recentSpans: OtelSpanRecordDto[];
}

export interface KnowledgeGraphNodeDto {
  id: string;
  kind:
    | 'app'
    | 'service'
    | 'package'
    | 'contract'
    | 'route'
    | 'model'
    | 'function'
    | 'world'
    | 'character'
    | 'avatar';
  label: string;
  group: string;
  language?: 'ts' | 'rs' | 'go' | 'json';
  tier?: number;
  filePath?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface KnowledgeGraphEdgeDto {
  id: string;
  from: string;
  to: string;
  kind:
    | 'imports'
    | 'serves_route'
    | 'uses_model'
    | 'owns_world'
    | 'defines_function'
    | 'references_registry'
    | 'calls_plane';
}

export interface KnowledgeGraphSnapshotDto {
  version: string;
  generatedAt: string;
  checksum: string;
  stats: {
    totalNodes: number;
    totalEdges: number;
    byKind: Record<string, number>;
    cyclesCount: number;
    anomaliesCount: number;
  };
  nodes: KnowledgeGraphNodeDto[];
  edges: KnowledgeGraphEdgeDto[];
  cycles: string[][];
  anomalies: Array<{
    id: string;
    severity: 'error' | 'warn';
    code: string;
    message: string;
    nodeId?: string;
  }>;
}
