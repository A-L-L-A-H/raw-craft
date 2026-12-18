import { z } from 'zod';
import { SKILL_CATEGORIES } from './skillCategories.ts';

export type FastifyHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface FastifyZodRouteContract {
  method: FastifyHttpMethod;
  path: string;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  response: z.ZodType;
  /** Keep raw parsed body object intact without key stripping (e.g. HMAC webhook verification). */
  preserveRawBody?: boolean;
  /** Endpoint returns Server-Sent Events stream instead of a JSON object. */
  isSseStream?: boolean;
  /**
   * The endpoint answers with text that has a shape of its own.
   *
   * A stream is the only answer that has no JSON shape — but the metrics
   * of the server are text too, and the format Prometheus reads has a
   * shape: a line of help, a line of type, and then the lines of the
   * numbers.
   *
   * So a route that answers with such a text says so — and the schema
   * of the answer checks the shape of the text, rather than accepting
   * anything at all.
   */
  isTextFormat?: boolean;
}

/* ========================================================================= */
/* SHARED PRIMITIVE SCHEMAS                                                  */
/* ========================================================================= */

const AnyRecord = z.record(z.string(), z.unknown());
const NonEmptyId = z.string().trim().min(1);
/**
 * One entry of the chain of the audit.
 *
 * The names are the names of the contract — so a panel that reads the
 * chain reads the fields that are there, and not nothing at all.
 */
const AuditChainEntrySchema = z.object({
  id: z.string(),
  seq: z.number().int().nonnegative(),
  workspaceId: z.string(),
  actorId: z.string(),
  action: z.string(),
  target: z.string(),
  payload: z.string(),
  entryHash: z.string(),
  prevHash: z.string(),
  createdAt: z.string(),
});
const WorkspaceQuery = z.looseObject({
  workspaceId: z.string().trim().min(1).optional(),
});
const WorkspaceBody = z.object({
  workspaceId: z.string().trim().min(1).optional(),
});
const IdParams = z.object({ id: NonEmptyId });
const SlugParams = z.object({ slug: NonEmptyId });
const ModelParams = z.object({ model: NonEmptyId });
const ModelIdParams = z.object({ model: NonEmptyId, id: NonEmptyId });
const ModelIdActionParams = z.object({
  model: NonEmptyId,
  id: NonEmptyId,
  action: NonEmptyId,
});
const SourceParams = z.object({ source: NonEmptyId });

const AllowlistedCheckEnum = z.enum([
  'lint',
  'boundaries',
  'brain_verify',
  'contracts_test',
  'git_status',
  'git_diff',
]);

const WorkItemKindEnum = z.enum(['task', 'issue', 'agent-run', 'note']);
const WorkItemPriorityEnum = z.enum(['low', 'normal', 'high', 'urgent']);
const WorkItemStatusEnum = z.enum(['open', 'in_progress', 'done']);

const HealthResponseSchema = z.looseObject({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  database: z.looseObject({
    engine: z.string(),
    connected: z.boolean(),
    modelsSynced: z.number().int().nonnegative(),
    addonsLoaded: z.number().int().nonnegative(),
    path: z.string(),
  }),
  runtime: z.looseObject({
    activeServer: z.string(),
    rustScaffoldPath: z.string(),
    kernelMode: z.string(),
    uptimeSeconds: z.number().nonnegative(),
  }),
  timestamp: z.string(),
});

/**
 * The state of one plane of the workspace.
 *
 * A plane that is not configured is not a plane that is down — so the
 * state says the two apart.
 */
const PlaneHealthSchema = z.looseObject({
  plane: z.string(),
  state: z.enum(['ok', 'degraded', 'down', 'not-configured']),
  configured: z.boolean(),
  url: z.string().nullable(),
  latencyMs: z.number().nullable(),
  detail: z.string().nullable(),
});

/**
 * The state of every plane of the workspace.
 *
 * The whole is the worst of the planes — so a workspace with one plane
 * down is degraded, and not reported as well.
 */
const DeepHealthResponseSchema = z.looseObject({
  status: z.enum(['ok', 'degraded']),
  planes: z.looseObject({
    database: PlaneHealthSchema,
    computeSidecar: PlaneHealthSchema,
    controlPlane: PlaneHealthSchema,
    coreServer: PlaneHealthSchema,
    edge: PlaneHealthSchema,
  }),
  database: z.looseObject({
    connected: z.boolean(),
    modelsSynced: z.number().int().nonnegative(),
    addonsLoaded: z.number().int().nonnegative(),
  }),
  uptimeSeconds: z.number().nonnegative(),
  timestamp: z.string(),
});

const AuthUserResponseSchema = z.looseObject({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.string(),
});

const AuthSessionResponseSchema = z.looseObject({
  token: z.string().min(16),
  user: AuthUserResponseSchema,
});

// ---------------------------------------------------------------------------
// Response schemas for the routes that used to assert nothing
// ---------------------------------------------------------------------------

/** The engine that answered a compute kernel. */
const ComputeEngineSchema = z.enum(['rust-compute', 'ts-parity-fallback']);

/** One step of a workflow run. */
const WorkflowRunStepResponseSchema = z.looseObject({
  slug: z.string(),
  worldSlug: z.string(),
  action: z.string(),
  status: z.string(),
  completedAt: z.string().nullable().optional(),
});

/** A workflow run, as the engine reports it. */
const WorkflowRunResponseSchema = z.looseObject({
  id: z.string(),
  workspaceId: z.string(),
  workflowCode: z.string(),
  workflowName: z.string(),
  mode: z.string(),
  status: z.string(),
  currentStepIndex: z.number().int().nonnegative(),
  workItemId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  steps: z.array(WorkflowRunStepResponseSchema),
});

/** One proposal the agent produced. */
const AgentProposalResponseSchema = z.looseObject({
  id: z.string(),
  workspaceId: z.string(),
  agentPersona: z.string(),
  missionPrompt: z.string(),
  toolName: z.string(),
  toolArgs: z.record(z.string(), z.unknown()),
  rationale: z.string(),
  status: z.string(),
  executionResult: z.string().nullable(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
});

/** The result of a ledger reconciliation, reported in exact decimal strings. */
const LedgerReconciliationResponseSchema = z.looseObject({
  engine: ComputeEngineSchema,
  balanced: z.boolean(),
  totalDebitCents: z.string(),
  totalCreditCents: z.string(),
  varianceCents: z.string(),
  entryCount: z.number().int().nonnegative(),
  checksum: z.string(),
});

/** The result of a workflow plan. */
const WorkflowPlanResponseSchema = z.looseObject({
  engine: ComputeEngineSchema,
  code: z.string(),
  name: z.string(),
  acyclic: z.boolean(),
  steps: z.array(z.string()),
});

/** The result of a graph analysis. */
const GraphAnalysisResponseSchema = z.looseObject({
  engine: ComputeEngineSchema,
  scores: z.array(
    z.looseObject({
      worldSlug: z.string(),
      degree: z.number(),
      queueDepth: z.number(),
      riskScore: z.number(),
    })
  ),
});

/** One entry of the compute benchmark. */
const ComputeKernelBenchmarkResponseSchema = z.looseObject({
  id: z.string(),
  endpoint: z.string(),
  label: z.string(),
  engine: ComputeEngineSchema,
  passed: z.boolean(),
  durationMs: z.number().nonnegative(),
  summary: z.string(),
});

/** The report of the compute benchmark. */
const ComputeParityBenchmarkResponseSchema = z.looseObject({
  checkedAt: z.string(),
  mode: z.string(),
  contractChecksum: z.string(),
  allPassed: z.boolean(),
  totalDurationMs: z.number().nonnegative(),
  kernels: z.array(ComputeKernelBenchmarkResponseSchema),
});

const WorkspaceSettingsResponseSchema = z.looseObject({
  settings: z.looseObject({
    workspaceId: z.string(),
    enabledWorlds: z.array(z.string()),
    // The interface language of the workspace. The switcher writes it, so it
    // has to be part of the response contract.
    locale: z.enum(['en', 'id']).optional(),
  }),
});

const WorkItemResponseSchema = z.looseObject({
  id: z.string(),
  workspaceId: z.string(),
  destinationSlug: z.string(),
  title: z.string(),
});

/* ========================================================================= */
/* MARKETPLACE PLUGIN, WASM & IDENTITY PRIMITIVE SCHEMAS                      */
/* ========================================================================= */

const WasmPluginKindEnum = z.enum([
  'system-auth',
  'system-i18n',
  'world',
  'bundle',
  // A module somebody uploaded, which is not part of the shipped catalogue.
  'third-party',
]);

const PluginIdParams = z.object({ pluginId: NonEmptyId });

const IdentityStatusResponseSchema = z.looseObject({
  mode: z.enum(['solo-local', 'auth-plugin']),
  authPluginInstalled: z.boolean(),
  activeAuthPluginId: z.string().nullable(),
  claimed: z.boolean(),
  providerLabel: z.string(),
});

const AuthUserRecordResponseSchema = z.looseObject({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.string(),
  title: z.string().optional(),
  department: z.string().optional(),
  homeWorldSlug: z.string().optional(),
  avatarUrl: z.string().optional(),
  bio: z.string().optional(),
  isDemoAccount: z.boolean().optional(),
  createdAt: z.string().optional(),
});

const InstalledPluginRecordResponseSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  kind: z.string(),
  worldSlug: z.string().nullable(),
  enabled: z.boolean(),
  coreProtected: z.boolean(),
  sha256: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  installedAt: z.string(),
  // Where the plugin came from, so an uploaded module is told apart from a
  // shipped one.
  source: z.enum(['catalog', 'upload']).optional(),
});

const MarketplaceCatalogItemResponseSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  kind: WasmPluginKindEnum,
  worldSlug: z.string().nullable(),
  continent: z.string().nullable(),
  category: z.string(),
  description: z.string(),
  depends: z.array(z.string()),
  coreProtected: z.boolean(),
  installed: z.boolean(),
  enabled: z.boolean(),
  sha256: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  abiVersion: z.number().int(),
  modelsCount: z.number().int().nonnegative(),
  slotsCount: z.number().int().nonnegative(),
  capabilities: z.array(z.string()),
});

const WorkspaceSettingsFullResponseSchema = z.looseObject({
  workspaceId: z.string(),
  industryPackSlug: z.string(),
  enabledWorlds: z.array(z.string()),
  enabledSubWorlds: z.array(z.string()).optional(),
  progressiveMode: z.enum(['focused', 'full-99']).optional(),
  focusMode: z.boolean(),
  // The language is one the workspace knows.
  //
  // It used to be any text — so a language that is not one of them
  // passed the contract, while the same shape elsewhere names the two
  // the workspace has.
  locale: z.enum(['en', 'id']).optional(),
  updatedAt: z.string(),
});

const WasmDescriptorResponseSchema = z.looseObject({
  abiVersion: z.number().int(),
  pluginId: z.string(),
  name: z.string(),
  version: z.string(),
  kind: WasmPluginKindEnum,
  worldSlug: z.string().nullable().optional(),
  summary: z.string(),
  capabilities: z.number().int(),
  intents: z.array(
    z.looseObject({
      intent: z.string(),
      opcode: z.number().int(),
      label: z.string(),
      description: z.string(),
    })
  ),
  view: AnyRecord,
});

const WasmSyscallResponseSchema = z.looseObject({
  opcode: z.number().int(),
  arg: z.number().int(),
  authorized: z.boolean(),
});

/* ========================================================================= */
/* OBSERVABILITY PRIMITIVE SCHEMAS                                           */
/* ========================================================================= */

/**
 * One recorded span.
 *
 * The server writes these from its own request hooks, so the shape is the one
 * the collector produces rather than something a client may invent.
 */
const OtelSpanRecordSchema = z.looseObject({
  spanId: z.string(),
  traceId: z.string(),
  parentSpanId: z.string().optional(),
  serviceName: z.string(),
  plane: z.string(),
  operationName: z.string(),
  kind: z.enum(['client', 'server', 'internal', 'db']),
  statusCode: z.enum(['OK', 'ERROR']),
  durationMs: z.number().nonnegative(),
  startTimeIso: z.string(),
  recordedAt: z.string(),
  attributes: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
});

/** The spans of one trace, gathered under the operation that started it. */
const OtelTraceGroupSchema = z.looseObject({
  traceId: z.string(),
  rootOperation: z.string(),
  startedAt: z.string(),
  totalDurationMs: z.number().nonnegative(),
  spanCount: z.number().int().nonnegative(),
  errorCount: z.number().int().nonnegative(),
  planes: z.array(z.string()),
  spans: z.array(OtelSpanRecordSchema),
});

/**
 * The summary of everything the server has recorded.
 *
 * The Observatory reads this instead of describing a boot that never
 * happened.
 */
const ObservabilityTracesResponseSchema = z.looseObject({
  totalSpans: z.number().int().nonnegative(),
  errorSpans: z.number().int().nonnegative(),
  avgLatencyMs: z.number().nonnegative(),
  p95LatencyMs: z.number().nonnegative(),
  activePlanes: z.array(z.string()),
  traces: z.array(OtelTraceGroupSchema),
  recentSpans: z.array(OtelSpanRecordSchema),
  /**
   * How many of the spans are not listed.
   *
   * The totals are counted over every span, while the traces and the
   * recent spans are a view of them — so the two could disagree without
   * anybody being told. This says how many are left out.
   */
  unlistedSpans: z.number().int().nonnegative().optional(),
});

/** The answer to an ingest: how many of the offered spans were kept. */
const ObservabilityIngestResponseSchema = z.looseObject({
  accepted: z.number().int().nonnegative(),
});

/**
 * The shape of the monorepo knowledge graph.
 *
 * The graph is indexed from the working tree, so the nodes and the edges are
 * what the indexer found rather than what someone declared.
 */
const KnowledgeGraphNodeSchema = z.looseObject({
  id: z.string(),
  kind: z.enum([
    'app',
    'service',
    'package',
    'contract',
    'route',
    'model',
    'function',
    'world',
    'character',
    'avatar',
  ]),
  label: z.string(),
  group: z.string(),
  language: z.enum(['ts', 'rs', 'go', 'json']).optional(),
  tier: z.number().int().optional(),
  filePath: z.string().optional(),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

const KnowledgeGraphEdgeSchema = z.looseObject({
  id: z.string(),
  from: z.string(),
  to: z.string(),
  kind: z.enum([
    'imports',
    'serves_route',
    'uses_model',
    'owns_world',
    'defines_function',
    'references_registry',
    'calls_plane',
  ]),
});

const KnowledgeGraphSnapshotSchema = z.looseObject({
  version: z.string(),
  generatedAt: z.string(),
  checksum: z.string(),
  stats: z.looseObject({
    totalNodes: z.number().int().nonnegative(),
    totalEdges: z.number().int().nonnegative(),
    byKind: z.record(z.string(), z.number().int().nonnegative()),
    cyclesCount: z.number().int().nonnegative(),
    anomaliesCount: z.number().int().nonnegative(),
  }),
  nodes: z.array(KnowledgeGraphNodeSchema),
  edges: z.array(KnowledgeGraphEdgeSchema),
  cycles: z.array(z.array(z.string())),
  anomalies: z.array(
    z.looseObject({
      id: z.string(),
      severity: z.enum(['error', 'warn']),
      code: z.string(),
      message: z.string(),
      nodeId: z.string().optional(),
    })
  ),
});

/* ========================================================================= */
/* CANONICAL 119-ROUTE FASTIFY API ZOD CONTRACT REGISTRY                     */
/* ========================================================================= */

export const FASTIFY_API_ZOD_CONTRACTS: Record<string, FastifyZodRouteContract> = {
  /* === FASTIFY NATIVE DATA PLANE (2) === */
  'GET /api/data-plane/health': {
    method: 'GET',
    path: '/api/data-plane/health',
    response: HealthResponseSchema.extend({
      plane: z.literal('data-plane'),
      runtime: z.literal('fastify'),
      isolatedWorkspace: z.literal('apps/api'),
    }),
  },
  'GET /api/planes/topology': {
    method: 'GET',
    path: '/api/planes/topology',
    response: z.looseObject({
      rootSrcRemoved: z.boolean(),
      pureRustCoreServer: z.boolean(),
      contracts: z.looseObject({
        schemaVersion: z.string(),
        masterChecksum: z.string(),
        totalContractedRoutes: z.number().int().positive(),
        registeredApps: z.number().int().positive(),
        registeredPackages: z.number().int().positive(),
        registeredCrates: z.number().int().positive(),
      }),
      planes: z.looseObject({
        web: z.looseObject({ workspace: z.literal('apps/web') }),
        apiDataPlane: z.looseObject({ workspace: z.literal('apps/api') }),
        controlPlane: z.looseObject({ workspace: z.literal('apps/control-plane') }),
        coreServer: z.looseObject({ workspace: z.literal('apps/server') }),
      }),
    }),
  },
  'GET /api/openapi.json': {
    method: 'GET',
    path: '/api/openapi.json',
    response: z.looseObject({
      openapi: z.literal('3.1.0'),
      info: z.looseObject({
        title: z.string(),
        version: z.string(),
      }),
      paths: AnyRecord,
    }),
  },
  'GET /api/docs': {
    method: 'GET',
    path: '/api/docs',
    response: z.any(),
  },
  'GET /api/metrics': {
    method: 'GET',
    path: '/api/metrics',
    isTextFormat: true,
    // The metrics are text — and the text has a shape: a line of help,
    // a line of type, and then the lines of the numbers themselves.
    //
    // So the contract says what a line of the format Prometheus reads
    // looks like, and a metric that is written wrong is caught.
    response: z.string().superRefine((text, ctx) => {
      const lines = text.split('\n').filter((line) => line.trim().length > 0);
      const helpLines = lines.filter((line) => line.startsWith('# HELP '));
      const typeLines = lines.filter((line) => line.startsWith('# TYPE '));
      const valueLines = lines.filter(
        (line) => !line.startsWith('#') && /^[a-zA-Z_][a-zA-Z0-9_]*(\{.*\})? -?[0-9.]+$/.test(line)
      );

      if (helpLines.length === 0) {
        ctx.addIssue({ code: 'custom', message: 'the metrics say what they measure' });
      }
      if (typeLines.length === 0) {
        ctx.addIssue({ code: 'custom', message: 'the metrics say what they are' });
      }
      if (valueLines.length === 0) {
        ctx.addIssue({ code: 'custom', message: 'the metrics carry numbers' });
      }
    }),
  },
  'GET /api/bootstrap': {
    method: 'GET',
    path: '/api/bootstrap',
    query: WorkspaceQuery,
    response: z.looseObject({
      workspaceId: z.string(),
      health: HealthResponseSchema,
      meta: AnyRecord,
      workspaces: z.array(AnyRecord),
      settings: AnyRecord,
      workItems: z.array(AnyRecord),
      notifications: z.array(AnyRecord),
      nexusEvents: z.array(AnyRecord),
      demoUsers: z.array(AnyRecord),
      // The handler also reports who the caller is and what is installed, so
      // the contract names both.
      identity: IdentityStatusResponseSchema,
      installedPlugins: z.array(AnyRecord),
      generatedAt: z.string(),
    }),
  },
  'GET /api/events/stream': {
    method: 'GET',
    path: '/api/events/stream',
    query: WorkspaceQuery,
    isSseStream: true,
    response: z.any(),
  },

  /* === OBSERVABILITY (2) === */
  'GET /api/observability/traces': {
    method: 'GET',
    path: '/api/observability/traces',
    query: z.object({
      limit: z.coerce.number().int().min(1).max(200).optional(),
      plane: z.string().min(1).optional(),
    }),
    response: ObservabilityTracesResponseSchema,
  },
  'POST /api/observability/ingest': {
    method: 'POST',
    path: '/api/observability/ingest',
    body: z.object({
      spans: z.array(OtelSpanRecordSchema).optional(),
    }),
    response: ObservabilityIngestResponseSchema,
  },
  'GET /api/inventory/graph': {
    method: 'GET',
    path: '/api/inventory/graph',
    query: z.object({
      refresh: z.enum(['0', '1', 'true', 'false']).optional(),
    }),
    response: KnowledgeGraphSnapshotSchema,
  },

  /* === DATA PLANE ORM, AUTH, WORKSPACE, WORKFLOW & AI ROUTES (42) === */
  'GET /api/health': {
    method: 'GET',
    path: '/api/health',
    response: HealthResponseSchema,
  },
  'GET /api/health/deep': {
    method: 'GET',
    path: '/api/health/deep',
    response: DeepHealthResponseSchema,
  },
  'GET /api/meta': {
    method: 'GET',
    path: '/api/meta',
    response: z.looseObject({
      product: z.string(),
      worldsCount: z.number().int().positive(),
      nexusCapabilitiesCount: z.number().int().positive(),
      addonsCount: z.number().int().positive(),
    }),
  },
  'GET /api/auth/demo-users': {
    method: 'GET',
    path: '/api/auth/demo-users',
    response: z.object({ users: z.array(AuthUserResponseSchema) }),
  },
  'POST /api/auth/demo-login': {
    method: 'POST',
    path: '/api/auth/demo-login',
    body: z.object({
      userId: z.string().trim().min(1).optional(),
    }),
    response: AuthSessionResponseSchema,
  },
  'POST /api/auth/register': {
    method: 'POST',
    path: '/api/auth/register',
    body: z.object({
      email: z.string().email(),
      name: z.string().trim().min(1).max(120),
      password: z.string().min(4).max(256),
      title: z.string().max(120).optional(),
      department: z.string().max(120).optional(),
      homeWorldSlug: z.string().max(120).optional(),
    }),
    response: AuthSessionResponseSchema,
  },
  'POST /api/auth/login': {
    method: 'POST',
    path: '/api/auth/login',
    body: z.object({
      email: z.string().trim().min(1),
      password: z.string().min(1),
    }),
    response: AuthSessionResponseSchema,
  },
  'POST /api/auth/logout': {
    method: 'POST',
    path: '/api/auth/logout',
    body: z.looseObject({}).optional(),
    response: z.object({ ok: z.literal(true) }),
  },
  'GET /api/auth/me': {
    method: 'GET',
    path: '/api/auth/me',
    response: z.looseObject({ user: AuthUserResponseSchema }),
  },
  'PATCH /api/auth/profile': {
    method: 'PATCH',
    path: '/api/auth/profile',
    body: z.looseObject({
      name: z.string().trim().min(1).max(120).optional(),
      title: z.string().max(120).optional(),
      department: z.string().max(120).optional(),
      bio: z.string().max(1000).optional(),
      homeWorldSlug: z.string().max(120).optional(),
    }),
    response: z.object({ user: AuthUserResponseSchema }),
  },
  'GET /api/addons': {
    method: 'GET',
    path: '/api/addons',
    query: WorkspaceQuery,
    response: z.object({
      addons: z.array(
        z.looseObject({
          id: z.string(),
          name: z.string(),
          version: z.string(),
          installed: z.boolean(),
        })
      ),
    }),
  },
  'POST /api/addons/:slug/toggle': {
    method: 'POST',
    path: '/api/addons/:slug/toggle',
    params: SlugParams,
    body: WorkspaceBody,
    response: WorkspaceSettingsResponseSchema,
  },
  'GET /api/orm/models': {
    method: 'GET',
    path: '/api/orm/models',
    response: z.object({ models: z.array(z.looseObject({ name: z.string() })) }),
  },
  'GET /api/orm/:model': {
    method: 'GET',
    path: '/api/orm/:model',
    params: ModelParams,
    query: z.looseObject({
      workspaceId: z.string().optional(),
      search: z.string().optional(),
      limit: z.union([z.string(), z.number()]).optional(),
    }),
    response: z.object({ records: z.array(AnyRecord) }),
  },
  'POST /api/orm/:model': {
    method: 'POST',
    path: '/api/orm/:model',
    params: ModelParams,
    body: z.looseObject({
      workspaceId: z.string().optional(),
      workspace_id: z.string().optional(),
      values: AnyRecord.optional(),
    }),
    response: z.object({ record: AnyRecord }),
  },
  'PATCH /api/orm/:model/:id': {
    method: 'PATCH',
    path: '/api/orm/:model/:id',
    params: ModelIdParams,
    body: z.looseObject({
      workspaceId: z.string().optional(),
      values: AnyRecord.optional(),
    }),
    response: z.object({ record: AnyRecord }),
  },
  'DELETE /api/orm/:model/:id': {
    method: 'DELETE',
    path: '/api/orm/:model/:id',
    params: ModelIdParams,
    query: WorkspaceQuery,
    response: z.object({ ok: z.literal(true) }),
  },
  'POST /api/orm/:model/:id/action/:action': {
    method: 'POST',
    path: '/api/orm/:model/:id/action/:action',
    params: ModelIdActionParams,
    body: z.looseObject({
      workspaceId: z.string().optional(),
    }),
    response: z.looseObject({ record: AnyRecord }),
  },
  'GET /api/workspaces': {
    method: 'GET',
    path: '/api/workspaces',
    response: z.object({
      workspaces: z.array(z.looseObject({ id: z.string(), name: z.string() })),
    }),
  },
  'GET /api/workspaces/:id/settings': {
    method: 'GET',
    path: '/api/workspaces/:id/settings',
    params: IdParams,
    response: WorkspaceSettingsResponseSchema,
  },
  'PATCH /api/workspaces/:id/settings': {
    method: 'PATCH',
    path: '/api/workspaces/:id/settings',
    params: IdParams,
    body: z.object({
      industryPackSlug: z.string().optional(),
      enabledWorlds: z.array(z.string()).optional(),
      enabledSubWorlds: z.array(z.string()).optional(),
      focusMode: z.boolean().optional(),
      progressiveMode: z.enum(['focused', 'full-99']).optional(),
      locale: z.enum(['en', 'id']).optional(),
    }),
    response: WorkspaceSettingsResponseSchema,
  },
  'GET /api/work-items': {
    method: 'GET',
    path: '/api/work-items',
    query: WorkspaceQuery.extend({
      destinationSlug: z.string().optional(),
    }),
    response: z.object({ items: z.array(WorkItemResponseSchema) }),
  },
  'POST /api/work-items': {
    method: 'POST',
    path: '/api/work-items',
    body: z.object({
      workspaceId: z.string().optional(),
      destinationSlug: z.string().trim().min(1),
      title: z.string().trim().min(1),
      kind: WorkItemKindEnum.optional(),
      priority: WorkItemPriorityEnum.optional(),
      assignee: z.string().optional(),
    }),
    response: z.object({ item: WorkItemResponseSchema }),
  },
  'PATCH /api/work-items/:id': {
    method: 'PATCH',
    path: '/api/work-items/:id',
    params: IdParams,
    body: z.object({
      workspaceId: z.string().optional(),
      destinationSlug: z.string().optional(),
      title: z.string().trim().min(1).optional(),
      status: WorkItemStatusEnum.optional(),
      priority: WorkItemPriorityEnum.optional(),
      kind: WorkItemKindEnum.optional(),
      assignee: z.string().optional(),
    }),
    response: z.object({ item: WorkItemResponseSchema }),
  },
  'DELETE /api/work-items/:id': {
    method: 'DELETE',
    path: '/api/work-items/:id',
    params: IdParams,
    query: WorkspaceQuery,
    response: z.object({ ok: z.literal(true) }),
  },
  'POST /api/work-items/:id/handoff': {
    method: 'POST',
    path: '/api/work-items/:id/handoff',
    params: IdParams,
    body: z.object({
      toWorldSlug: z.string().trim().min(1),
      workspaceId: z.string().optional(),
      note: z.string().optional(),
      workflowCode: z.string().optional(),
    }),
    response: z.looseObject({ item: WorkItemResponseSchema }),
  },
  'GET /api/bellum': {
    method: 'GET',
    path: '/api/bellum',
    query: WorkspaceQuery,
    response: z.looseObject({
      stats: AnyRecord,
      totalWorlds: z.number().int().positive(),
      itemCounts: z.record(z.string(), z.number()),
      recordCounts: z.record(z.string(), z.number()),
      sensitiveWorlds: z.array(z.string()),
    }),
  },
  'GET /api/nexus/events': {
    method: 'GET',
    path: '/api/nexus/events',
    query: WorkspaceQuery.extend({
      limit: z.union([z.string(), z.number()]).optional(),
    }),
    response: z.object({ events: z.array(AnyRecord) }),
  },
  'POST /api/nexus/events': {
    method: 'POST',
    path: '/api/nexus/events',
    body: z.object({
      workspaceId: z.string().optional(),
      fromWorldSlug: z.string().trim().min(1),
      toWorldSlug: z.string().trim().min(1),
      workflowCode: z.string().optional(),
      eventType: z.string().optional(),
      summary: z.string().trim().min(1),
    }),
    response: z.object({ event: AnyRecord }),
  },
  'GET /api/notifications': {
    method: 'GET',
    path: '/api/notifications',
    query: WorkspaceQuery,
    response: z.object({ notifications: z.array(AnyRecord) }),
  },
  'PATCH /api/notifications/:id/read': {
    method: 'PATCH',
    path: '/api/notifications/:id/read',
    params: IdParams,
    response: z.object({ ok: z.literal(true) }),
  },
  'POST /api/notifications/read-all': {
    method: 'POST',
    path: '/api/notifications/read-all',
    body: WorkspaceBody.optional(),
    response: z.object({ updated: z.number().int().nonnegative() }),
  },
  'GET /api/workflows/runs': {
    method: 'GET',
    path: '/api/workflows/runs',
    query: WorkspaceQuery,
    response: z.object({ runs: z.array(AnyRecord) }),
  },
  'POST /api/workflows/runs': {
    method: 'POST',
    path: '/api/workflows/runs',
    body: z.object({
      workspaceId: z.string().optional(),
      workflowCode: z.string().trim().min(1).optional(),
      mode: z.enum(['preview', 'live']).optional(),
    }),
    response: z.object({ run: AnyRecord }),
  },
  'POST /api/workflows/runs/:id/step': {
    method: 'POST',
    path: '/api/workflows/runs/:id/step',
    params: IdParams,
    body: z.looseObject({}).optional(),
    response: z.looseObject({
      run: WorkflowRunResponseSchema,
      committedEventSummary: z.string().nullable(),
    }),
  },
  'POST /api/workflows/runs/:id/reset': {
    method: 'POST',
    path: '/api/workflows/runs/:id/reset',
    params: IdParams,
    body: z.looseObject({}).optional(),
    response: z.object({ run: AnyRecord }),
  },
  'GET /api/ai/status': {
    method: 'GET',
    path: '/api/ai/status',
    response: z.object({
      configured: z.boolean(),
      model: z.string(),
    }),
  },
  'GET /api/ai/sessions': {
    method: 'GET',
    path: '/api/ai/sessions',
    query: WorkspaceQuery,
    response: z.object({ sessions: z.array(AnyRecord) }),
  },
  'POST /api/ai/stream': {
    method: 'POST',
    path: '/api/ai/stream',
    body: z.object({
      workspaceId: z.string().optional(),
      worldSlug: z.string().optional(),
      prompt: z.string().trim().min(1),
      sessionId: z.string().optional(),
    }),
    response: z.string(),
    isSseStream: true,
  },
  'GET /api/ai/proposals': {
    method: 'GET',
    path: '/api/ai/proposals',
    query: WorkspaceQuery,
    response: z.object({ proposals: z.array(AnyRecord) }),
  },
  'POST /api/ai/agent-plan': {
    method: 'POST',
    path: '/api/ai/agent-plan',
    body: z.object({
      workspaceId: z.string().optional(),
      agentPersona: z.string().max(120).optional(),
      missionPrompt: z.string().trim().min(1),
    }),
    response: z.looseObject({
      proposals: z.array(AgentProposalResponseSchema),
      summary: z.string(),
    }),
  },
  'POST /api/ai/proposals/:id/approve': {
    method: 'POST',
    path: '/api/ai/proposals/:id/approve',
    params: IdParams,
    body: z.looseObject({}).optional(),
    response: z.object({ proposal: AnyRecord }),
  },
  'POST /api/ai/proposals/:id/reject': {
    method: 'POST',
    path: '/api/ai/proposals/:id/reject',
    params: IdParams,
    body: z.looseObject({}).optional(),
    response: z.object({ proposal: AnyRecord }),
  },

  /* === MARKETPLACE PLUGIN, WASM RUNTIME & IDENTITY ROUTES (9) === */
  'GET /api/marketplace/catalog': {
    method: 'GET',
    path: '/api/marketplace/catalog',
    response: z.looseObject({
      catalog: z.array(MarketplaceCatalogItemResponseSchema),
      identity: IdentityStatusResponseSchema,
      installedPlugins: z.array(InstalledPluginRecordResponseSchema),
    }),
  },
  'POST /api/marketplace/install': {
    method: 'POST',
    path: '/api/marketplace/install',
    body: z.looseObject({
      pluginId: z.string().trim().min(1),
      workspaceId: z.string().trim().min(1).optional(),
    }),
    response: z.looseObject({
      installed: InstalledPluginRecordResponseSchema.nullable(),
      installedCount: z.number().int().nonnegative().optional(),
      settings: WorkspaceSettingsFullResponseSchema,
      identity: IdentityStatusResponseSchema,
      installedPlugins: z.array(InstalledPluginRecordResponseSchema),
      catalog: z.array(MarketplaceCatalogItemResponseSchema),
    }),
  },
  'POST /api/marketplace/upload': {
    method: 'POST',
    path: '/api/marketplace/upload',
    body: z.looseObject({
      pluginId: z.string().trim().min(1),
      name: z.string().trim().min(1).optional(),
      version: z.string().trim().min(1).optional(),
      // The module is offered as base64 together with the digest of the
      // bytes it stands for, so the server can check it before it is loaded.
      wasmBase64: z.string().trim().min(1),
      sha256: z.string().trim().regex(/^[a-f0-9]{64}$/i),
      worldSlug: z.string().trim().min(1).optional(),
      workspaceId: z.string().trim().min(1).optional(),
    }),
    response: z.looseObject({
      installed: InstalledPluginRecordResponseSchema,
      plugin: z.looseObject({
        pluginId: z.string(),
        sha256: z.string(),
        sizeBytes: z.number().int().nonnegative(),
        abiVersion: z.number().int().nonnegative(),
        capabilities: z.number().int().nonnegative(),
        descriptor: AnyRecord,
      }),
      settings: WorkspaceSettingsFullResponseSchema,
      identity: IdentityStatusResponseSchema,
      installedPlugins: z.array(InstalledPluginRecordResponseSchema),
      catalog: z.array(MarketplaceCatalogItemResponseSchema),
    }),
  },
  'POST /api/marketplace/:pluginId/toggle': {
    method: 'POST',
    path: '/api/marketplace/:pluginId/toggle',
    params: PluginIdParams,
    body: z.looseObject({
      enabled: z.boolean().optional(),
      workspaceId: z.string().trim().min(1).optional(),
    }),
    response: z.looseObject({
      plugin: InstalledPluginRecordResponseSchema,
      settings: WorkspaceSettingsFullResponseSchema,
      identity: IdentityStatusResponseSchema,
      installedPlugins: z.array(InstalledPluginRecordResponseSchema),
      catalog: z.array(MarketplaceCatalogItemResponseSchema),
    }),
  },
  'DELETE /api/marketplace/:pluginId': {
    method: 'DELETE',
    path: '/api/marketplace/:pluginId',
    params: PluginIdParams,
    query: z.looseObject({
      purgeData: z.union([z.string(), z.boolean()]).optional(),
      workspaceId: z.string().trim().min(1).optional(),
    }),
    response: z.looseObject({
      uninstalled: z.literal(true),
      pluginId: z.string(),
      purgeData: z.boolean(),
      settings: WorkspaceSettingsFullResponseSchema,
      identity: IdentityStatusResponseSchema,
      installedPlugins: z.array(InstalledPluginRecordResponseSchema),
      catalog: z.array(MarketplaceCatalogItemResponseSchema),
    }),
  },
  'GET /api/plugins/:pluginId/wasm/bundle': {
    method: 'GET',
    path: '/api/plugins/:pluginId/wasm/bundle',
    params: PluginIdParams,
    response: z.looseObject({
      pluginId: z.string(),
      sha256: z.string(),
      sizeBytes: z.number().int().nonnegative(),
      abiVersion: z.number().int(),
      capabilities: z.number().int().nonnegative(),
      descriptor: WasmDescriptorResponseSchema,
      wasmBase64: z.string(),
    }),
  },
  'POST /api/plugins/:pluginId/wasm/invoke': {
    method: 'POST',
    path: '/api/plugins/:pluginId/wasm/invoke',
    params: PluginIdParams,
    body: z.looseObject({
      opcode: z.number().optional(),
      arg: z.number().optional(),
      workspaceId: z.string().trim().min(1).optional(),
    }),
    response: z.looseObject({
      pluginId: z.string(),
      opcode: z.number().int(),
      resultCode: z.number().int(),
      syscall: WasmSyscallResponseSchema,
      abiVersion: z.number().int(),
      capabilities: z.number().int().nonnegative(),
      descriptor: WasmDescriptorResponseSchema,
    }),
  },
  'GET /api/plugins/observatory/summary': {
    method: 'GET',
    path: '/api/plugins/observatory/summary',
    query: z.looseObject({
      workspaceId: z.string().trim().min(1).optional(),
    }),
    response: z.looseObject({
      pluginId: z.string(),
      addonId: z.string(),
      workspaceId: z.string(),
      declaredSlots: z.array(z.string()),
      ormCounts: z.looseObject({
        metrics: z.number().int().nonnegative(),
        pipelines: z.number().int().nonnegative(),
      }),
      liveEventCounters: z.record(z.string(), z.number().int().nonnegative()),
      lastEventAt: z.string().nullable(),
    }),
  },
  'GET /api/auth/status': {
    method: 'GET',
    path: '/api/auth/status',
    response: IdentityStatusResponseSchema,
  },
  'POST /api/auth/claim-admin': {
    method: 'POST',
    path: '/api/auth/claim-admin',
    body: z.looseObject({
      email: z.string().trim().min(1),
      name: z.string().trim().min(1),
      password: z.string().min(1),
      title: z.string().optional(),
      homeWorldSlug: z.string().optional(),
    }),
    response: z.looseObject({
      token: z.string().min(16),
      user: AuthUserRecordResponseSchema,
      identity: IdentityStatusResponseSchema,
    }),
  },

  /* === CONTROL PLANE MIRROR: OIDC, WEBHOOKS, OTEL, BRAIN, EDGE (21) === */
  'GET /api/control-plane/.well-known/openid-configuration': {
    method: 'GET',
    path: '/api/control-plane/.well-known/openid-configuration',
    response: z.looseObject({
      issuer: z.string(),
      authorization_endpoint: z.string(),
      token_endpoint: z.string(),
      code_challenge_methods_supported: z.array(z.string()),
    }),
  },
  'GET /api/control-plane/.well-known/jwks.json': {
    method: 'GET',
    path: '/api/control-plane/.well-known/jwks.json',
    response: z.looseObject({ keys: z.array(AnyRecord) }),
  },
  'POST /api/control-plane/oauth/authorize': {
    method: 'POST',
    path: '/api/control-plane/oauth/authorize',
    body: z.object({
      clientId: z.string().trim().min(1),
      redirectUri: z.string().trim().min(1),
      codeChallenge: z.string().trim().min(1),
      codeChallengeMethod: z.string().optional(),
      scope: z.string().optional(),
      demoUserId: z.string().optional(),
    }),
    response: z.looseObject({ code: z.string() }),
  },
  'POST /api/control-plane/oauth/token': {
    method: 'POST',
    path: '/api/control-plane/oauth/token',
    body: z.object({
      code: z.string().trim().min(1),
      clientId: z.string().trim().min(1),
      redirectUri: z.string().trim().min(1),
      codeVerifier: z.string().trim().min(1),
    }),
    response: z.looseObject({ access_token: z.string() }),
  },
  'GET /api/control-plane/oauth/userinfo': {
    method: 'GET',
    path: '/api/control-plane/oauth/userinfo',
    response: z.looseObject({
      sub: z.string(),
      email: z.string(),
      name: z.string(),
      role: z.string(),
    }),
  },
  'POST /api/control-plane/oauth/revoke': {
    method: 'POST',
    path: '/api/control-plane/oauth/revoke',
    body: z.object({}).optional(),
    response: z.looseObject({
      revoked: z.boolean(),
      jti: z.string(),
    }),
  },
  'POST /api/control-plane/oauth/introspect': {
    method: 'POST',
    path: '/api/control-plane/oauth/introspect',
    body: z.object({ token: z.string().min(1) }),
    response: z.looseObject({
      active: z.boolean(),
    }),
  },
  'POST /api/control-plane/webhooks/endpoints': {
    method: 'POST',
    path: '/api/control-plane/webhooks/endpoints',
    body: z.object({
      workspaceId: z.string().optional(),
      url: z.string().trim().min(1),
      events: z.array(z.string()).optional(),
    }),
    response: z.looseObject({ endpoint: AnyRecord }),
  },
  'GET /api/control-plane/webhooks/endpoints': {
    method: 'GET',
    path: '/api/control-plane/webhooks/endpoints',
    query: WorkspaceQuery,
    response: z.object({ endpoints: z.array(AnyRecord) }),
  },
  'POST /api/control-plane/webhooks/dispatch': {
    method: 'POST',
    path: '/api/control-plane/webhooks/dispatch',
    body: z.object({
      workspaceId: z.string().optional(),
      eventType: z.string().optional(),
      payload: AnyRecord.optional(),
    }),
    response: z.looseObject({ deliveries: z.array(AnyRecord) }),
  },
  'POST /api/control-plane/webhooks/inbound/:source': {
    method: 'POST',
    path: '/api/control-plane/webhooks/inbound/:source',
    params: SourceParams,
    body: z.union([z.string(), AnyRecord]),
    preserveRawBody: true,
    response: z.object({ accepted: z.literal(true), delivery: AnyRecord }),
  },
  'GET /api/control-plane/webhooks/deliveries': {
    method: 'GET',
    path: '/api/control-plane/webhooks/deliveries',
    response: z.object({ deliveries: z.array(AnyRecord) }),
  },
  'POST /api/control-plane/v1/traces': {
    method: 'POST',
    path: '/api/control-plane/v1/traces',
    body: z.looseObject({
      resourceSpans: z.array(AnyRecord).optional(),
    }),
    response: z.looseObject({
      acceptedSpans: z.number().int().nonnegative(),
    }),
  },
  'POST /api/control-plane/v1/metrics': {
    method: 'POST',
    path: '/api/control-plane/v1/metrics',
    body: z.looseObject({
      metrics: z.array(AnyRecord).optional(),
      resourceMetrics: z.array(AnyRecord).optional(),
    }),
    response: z.looseObject({
      acceptedMetrics: z.number().int().nonnegative(),
    }),
  },
  'GET /api/control-plane/v1/dx/summary': {
    method: 'GET',
    path: '/api/control-plane/v1/dx/summary',
    response: z.looseObject({
      edgeUpstreamConfigured: z.boolean(),
    }),
  },
  'POST /api/control-plane/v1/logs': {
    method: 'POST',
    path: '/api/control-plane/v1/logs',
    body: z.looseObject({
      resourceLogs: z.array(AnyRecord).optional(),
    }),
    response: z.looseObject({
      acceptedLogs: z.number().int().nonnegative(),
    }),
  },
  'GET /api/control-plane/v1/logs': {
    method: 'GET',
    path: '/api/control-plane/v1/logs',
    response: z.looseObject({
      logs: z.array(AnyRecord),
    }),
  },
  'POST /api/control-plane/v1/brain/sync/push': {
    method: 'POST',
    path: '/api/control-plane/v1/brain/sync/push',
    body: z.object({
      tasks: z.array(AnyRecord),
    }),
    response: z.looseObject({ synced: z.literal(true) }),
  },
  'GET /api/control-plane/v1/brain/sync/pull': {
    method: 'GET',
    path: '/api/control-plane/v1/brain/sync/pull',
    query: z.looseObject({
      sinceHlc: z.string().optional(),
    }),
    response: z.object({
      tasks: z.array(AnyRecord),
      count: z.number().int().nonnegative(),
    }),
  },
  'GET /api/control-plane/v1/brain/status': {
    method: 'GET',
    path: '/api/control-plane/v1/brain/status',
    response: z.looseObject({
      syncedTasksCount: z.number().int().nonnegative(),
      dx: AnyRecord,
      contracts: AnyRecord,
    }),
  },
  'POST /api/control-plane/v1/brain/sync/local': {
    method: 'POST',
    path: '/api/control-plane/v1/brain/sync/local',
    body: z.looseObject({}).optional(),
    response: z.looseObject({
      synced: z.literal(true),
      applied: z.number().int().nonnegative(),
      checksum: z.string(),
    }),
  },
  'GET /api/control-plane/edge/status': {
    method: 'GET',
    path: '/api/control-plane/edge/status',
    response: z.looseObject({
      mode: z.string(),
    }),
  },
  'POST /api/control-plane/edge/probe': {
    method: 'POST',
    path: '/api/control-plane/edge/probe',
    body: z.object({ forceDryRun: z.boolean().optional() }).optional(),
    response: z.looseObject({ status: AnyRecord }),
  },
  'POST /api/control-plane/edge/push': {
    method: 'POST',
    path: '/api/control-plane/edge/push',
    body: z.looseObject({}).optional(),
    response: z.looseObject({ status: AnyRecord }),
  },
  'POST /api/control-plane/edge/pull': {
    method: 'POST',
    path: '/api/control-plane/edge/pull',
    body: z.object({ sinceHlc: z.string().optional() }).optional(),
    response: z.looseObject({ status: AnyRecord }),
  },

  /* === LOCAL-FIRST HLC SYNC & SSE (3) === */
  'POST /api/sync/push': {
    method: 'POST',
    path: '/api/sync/push',
    body: z.object({
      mutations: z.array(AnyRecord),
    }),
    response: z.looseObject({
      cursorHlc: z.string(),
      // The offline outbox reads the outcome of every mutation, so the
      // contract has to name it.
      results: z.array(
        z.looseObject({
          mutationId: z.string(),
          // The outcomes the server gives.
          //
          // The contract used to take any text — so a new outcome of the
          // server would pass the contract, and a client that reads the
          // answer could not know what to do with it.
          outcome: z.enum(['applied', 'ignored_stale', 'conflict_review', 'rejected']),
          serverHlc: z.string(),
          reason: z.string().optional(),
          winningHlc: z.string().optional(),
        })
      ),
    }),
  },
  'GET /api/sync/pull': {
    method: 'GET',
    path: '/api/sync/pull',
    query: WorkspaceQuery.extend({
      // The protocol names two cursors: the number of the sequence of the
      // server, and the clock of a change.
      //
      // The clock was read as a number — and a clock is not a number, so
      // it became "NaN", and the pull always started from the beginning.
      //
      // So both are accepted here, and a cursor that is neither is
      // refused by the route with a 400.
      sinceSeq: z.string().optional(),
      sinceHlc: z.string().optional(),
      limit: z.union([z.string(), z.number()]).optional(),
    }),
    response: z.looseObject({ deltas: z.array(AnyRecord) }),
  },
  'GET /api/sync/conflicts': {
    method: 'GET',
    path: '/api/sync/conflicts',
    query: WorkspaceQuery.extend({
      limit: z.union([z.string(), z.number()]).optional(),
    }),
    response: z.looseObject({
      conflicts: z.array(
        z.looseObject({
          mutationId: z.string(),
          workspaceId: z.string(),
          model: z.string(),
          recordId: z.string(),
          op: z.string(),
          values: AnyRecord,
          hlc: z.string(),
          rev: z.number(),
          deviceId: z.string(),
          outcome: z.enum(['applied', 'ignored_stale', 'conflict_review', 'rejected']),
          createdAt: z.string(),
          seq: z.number(),
        })
      ),
    }),
  },
  'GET /api/sync/stream': {
    method: 'GET',
    path: '/api/sync/stream',
    response: z.string(),
    isSseStream: true,
  },

  /* === COMPUTE BRIDGE, DESKTOP HARNESS & AUDIT CHAIN (8) === */
  'GET /api/compute/status': {
    method: 'GET',
    path: '/api/compute/status',
    query: z.object({ workspaceId: z.string().trim().min(1).optional() }),
    response: z.looseObject({
      mode: z.string(),
      activeEngine: z.string(),
      rustReachable: z.boolean(),
      contractChecksum: z.string(),
      contracts: AnyRecord,
      // The head of the chain of the audit — the names are the names of
      // the contract.
      auditChainHead: AuditChainEntrySchema.nullable(),
    }),
  },
  'POST /api/compute/rbac/evaluate': {
    method: 'POST',
    path: '/api/compute/rbac/evaluate',
    body: z.object({
      role: z.string().optional(),
      worldSlug: z.string().optional(),
      mode: z.enum(['read', 'write']).optional(),
    }),
    response: z.looseObject({
      engine: ComputeEngineSchema,
      allowed: z.boolean(),
      role: z.string(),
      worldSlug: z.string(),
      sensitivity: z.string(),
      reason: z.string().nullable(),
    }),
  },
  'POST /api/compute/reconcile': {
    method: 'POST',
    path: '/api/compute/reconcile',
    body: z.object({
      entries: z.array(
        z.looseObject({
          refCode: z.string(),
          // An amount may arrive as a number or as an exact decimal
          // string.
          //
          // The amount is a whole number of cents. It used to be any
          // number — so a fraction of a cent passed the contract, while
          // the Rust engine refused it and the fallback threw. So the
          // three planes disagreed about the same request.
          debitCents: z.union([z.number().int().safe(), z.string().regex(/^[+-]?\d+$/)]),
          creditCents: z.union([z.number().int().safe(), z.string().regex(/^[+-]?\d+$/)]),
          currency: z.string(),
        })
      ),
    }),
    response: z.looseObject({
      balanced: z.boolean(),
      // The totals are exact decimal strings so a ledger beyond the safe
      // integer range is reported faithfully.
      totalDebitCents: z.string(),
      totalCreditCents: z.string(),
      varianceCents: z.string(),
      // The count of the entries is a whole number.
      entryCount: z.number().int().nonnegative(),
    }),
  },
  'POST /api/compute/workflow/plan': {
    method: 'POST',
    path: '/api/compute/workflow/plan',
    body: z.object({ code: z.string().trim().min(1).optional() }),
    response: WorkflowPlanResponseSchema,
  },
  'POST /api/compute/graph/analyze': {
    method: 'POST',
    path: '/api/compute/graph/analyze',
    body: z.object({
      edges: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
      queueDepths: z.record(z.string(), z.number()).optional(),
    }),
    response: GraphAnalysisResponseSchema,
  },
  'POST /api/compute/benchmark': {
    method: 'POST',
    path: '/api/compute/benchmark',
    body: z.looseObject({}).optional(),
    response: ComputeParityBenchmarkResponseSchema,
  },
  'GET /api/desktop/harness': {
    method: 'GET',
    path: '/api/desktop/harness',
    response: z.looseObject({
      contractChecksum: z.string(),
      desktop: z.looseObject({
        commands: z.array(z.string()).length(19),
      }),
      surfaces: z.array(AnyRecord),
      isolatedPackages: z.array(z.string()),
    }),
  },
  'GET /api/audit/chain': {
    method: 'GET',
    path: '/api/audit/chain',
    query: z.object({
      workspaceId: z.string().trim().min(1).optional(),
      limit: z.union([z.string(), z.number()]).optional(),
    }),
    response: z.object({ entries: z.array(AuditChainEntrySchema) }),
  },

  /* === FORGE LOOM WORKBENCH, AGENT, PATCHES, BATCHES, EXPLORER, MCP, SKILLS, EVALS (43) === */
  'GET /api/control-plane/agent/status': {
    method: 'GET',
    path: '/api/control-plane/agent/status',
    response: z.looseObject({ providers: z.array(AnyRecord) }),
  },
  'GET /api/control-plane/agent/stream': {
    method: 'GET',
    path: '/api/control-plane/agent/stream',
    response: z.string(),
    isSseStream: true,
  },
  'POST /api/control-plane/agent/verify': {
    method: 'POST',
    path: '/api/control-plane/agent/verify',
    body: z
      .object({
        checks: z.array(AllowlistedCheckEnum).optional(),
        taskId: z.string().optional(),
        inspectQuery: z.string().optional(),
        pinnedFiles: z.array(z.string()).optional(),
      })
      .optional(),
    response: z.looseObject({ session: AnyRecord, dx: AnyRecord }),
  },
  'POST /api/control-plane/agent/sessions': {
    method: 'POST',
    path: '/api/control-plane/agent/sessions',
    body: z.object({
      prompt: z.string().trim().min(1),
      provider: z.enum(['gemini', 'openai-compatible']).optional(),
      taskId: z.string().nullable().optional(),
      pinnedFiles: z.array(z.string()).optional(),
    }),
    response: z.looseObject({
      session: AnyRecord,
      stagedPatches: z.array(AnyRecord),
      dx: AnyRecord,
    }),
  },
  'GET /api/control-plane/agent/pipelines': {
    method: 'GET',
    path: '/api/control-plane/agent/pipelines',
    response: z.object({ pipelines: z.array(AnyRecord) }),
  },
  'POST /api/control-plane/agent/pipelines': {
    method: 'POST',
    path: '/api/control-plane/agent/pipelines',
    body: z.object({
      goal: z.string().trim().min(1),
      taskId: z.string().nullable().optional(),
      provider: z.enum(['gemini', 'openai-compatible']).optional(),
      pinnedFiles: z.array(z.string()).optional(),
      checks: z.array(AllowlistedCheckEnum).optional(),
      stagePatch: z
        .object({
          filePath: z.string().trim().min(1),
          oldSnippet: z.string(),
          newSnippet: z.string(),
          rationale: z.string(),
        })
        .optional(),
    }),
    response: z.looseObject({ pipeline: AnyRecord }),
  },
  'POST /api/control-plane/agent/pipelines/:id/resume': {
    method: 'POST',
    path: '/api/control-plane/agent/pipelines/:id/resume',
    params: IdParams,
    body: z.object({ checks: z.array(AllowlistedCheckEnum).optional() }).optional(),
    response: z.looseObject({ pipeline: AnyRecord, dx: AnyRecord }),
  },
  'POST /api/control-plane/agent/pipelines/:id/abort': {
    method: 'POST',
    path: '/api/control-plane/agent/pipelines/:id/abort',
    params: IdParams,
    body: z.object({ reason: z.string().optional() }).optional(),
    response: z.object({ pipeline: AnyRecord }),
  },
  'POST /api/control-plane/agent/patches/stage': {
    method: 'POST',
    path: '/api/control-plane/agent/patches/stage',
    body: z.object({
      filePath: z.string().trim().min(1),
      oldSnippet: z.string(),
      newSnippet: z.string(),
      rationale: z.string().optional(),
      subAgent: z.string().optional(),
    }),
    response: z.object({ patch: AnyRecord }),
  },
  'POST /api/control-plane/agent/patches/:id/approve': {
    method: 'POST',
    path: '/api/control-plane/agent/patches/:id/approve',
    params: IdParams,
    body: z.looseObject({}).optional(),
    response: z.looseObject({ patch: AnyRecord }),
  },
  'POST /api/control-plane/agent/patches/:id/reject': {
    method: 'POST',
    path: '/api/control-plane/agent/patches/:id/reject',
    params: IdParams,
    body: z.looseObject({}).optional(),
    response: z.object({ patch: AnyRecord }),
  },
  'POST /api/control-plane/agent/patches/:id/rollback': {
    method: 'POST',
    path: '/api/control-plane/agent/patches/:id/rollback',
    params: IdParams,
    body: z.object({ reason: z.string().optional() }).optional(),
    response: z.object({ patch: AnyRecord }),
  },
  'GET /api/control-plane/agent/batches': {
    method: 'GET',
    path: '/api/control-plane/agent/batches',
    response: z.object({ batches: z.array(AnyRecord) }),
  },
  'POST /api/control-plane/agent/batches/stage': {
    method: 'POST',
    path: '/api/control-plane/agent/batches/stage',
    body: z.object({
      title: z.string().optional(),
      subAgent: z.string().optional(),
      edits: z
        .array(
          z.object({
            filePath: z.string().trim().min(1),
            oldSnippet: z.string(),
            newSnippet: z.string(),
            rationale: z.string().optional(),
          })
        )
        .min(1),
    }),
    response: z.looseObject({ batch: AnyRecord }),
  },
  'POST /api/control-plane/agent/batches/:id/approve': {
    method: 'POST',
    path: '/api/control-plane/agent/batches/:id/approve',
    params: IdParams,
    body: z.looseObject({}).optional(),
    response: z.looseObject({ batch: AnyRecord }),
  },
  'POST /api/control-plane/agent/batches/:id/reject': {
    method: 'POST',
    path: '/api/control-plane/agent/batches/:id/reject',
    params: IdParams,
    body: z.looseObject({}).optional(),
    response: z.looseObject({ batch: AnyRecord }),
  },
  'POST /api/control-plane/agent/batches/:id/rollback': {
    method: 'POST',
    path: '/api/control-plane/agent/batches/:id/rollback',
    params: IdParams,
    body: z.object({ reason: z.string().optional() }).optional(),
    response: z.looseObject({ batch: AnyRecord }),
  },
  'GET /api/control-plane/explorer/tree': {
    method: 'GET',
    path: '/api/control-plane/explorer/tree',
    query: z.looseObject({ dir: z.string().optional() }),
    response: z.object({
      directory: z.string(),
      entries: z.array(
        z.looseObject({
          path: z.string(),
          kind: z.enum(['file', 'dir']),
        })
      ),
    }),
  },
  'GET /api/control-plane/explorer/file': {
    method: 'GET',
    path: '/api/control-plane/explorer/file',
    query: z.looseObject({
      path: z.string().optional(),
      start: z.union([z.string(), z.number()]).optional(),
      end: z.union([z.string(), z.number()]).optional(),
    }),
    response: z.looseObject({ content: z.string() }),
  },
  'GET /api/control-plane/explorer/grep': {
    method: 'GET',
    path: '/api/control-plane/explorer/grep',
    query: z.looseObject({
      q: z.string().optional(),
      dir: z.string().optional(),
    }),
    response: z.object({
      query: z.string(),
      matches: z.array(
        z.object({
          filePath: z.string(),
          line: z.number(),
          preview: z.string(),
        })
      ),
    }),
  },
  'GET /api/control-plane/mcp/servers': {
    method: 'GET',
    path: '/api/control-plane/mcp/servers',
    response: z.object({ servers: z.array(AnyRecord) }),
  },
  'PATCH /api/control-plane/mcp/servers/:id': {
    method: 'PATCH',
    path: '/api/control-plane/mcp/servers/:id',
    params: IdParams,
    body: z.object({
      enabled: z.boolean().optional(),
      assignedSubAgents: z.array(z.string()).optional(),
    }),
    response: z.object({ server: AnyRecord }),
  },
  'POST /api/control-plane/mcp/rpc': {
    method: 'POST',
    path: '/api/control-plane/mcp/rpc',
    body: z.object({
      jsonrpc: z.literal('2.0').optional(),
      id: z.union([z.string(), z.number()]).optional(),
      method: z.enum(['tools/list', 'tools/call']).optional(),
      params: AnyRecord.optional(),
    }),
    response: z.looseObject({ jsonrpc: z.literal('2.0') }),
  },
  'GET /api/control-plane/skills': {
    method: 'GET',
    path: '/api/control-plane/skills',
    response: z.object({ skills: z.array(AnyRecord) }),
  },
  'POST /api/control-plane/skills': {
    method: 'POST',
    path: '/api/control-plane/skills',
    body: z.object({
      name: z.string().trim().min(1),
      instructionPrompt: z.string().trim().min(1),
      slug: z.string().optional(),
      // The categories are the ones the contract names.
      category: z.enum(SKILL_CATEGORIES).optional(),
      version: z.string().optional(),
      description: z.string().optional(),
      requiredMcpUris: z.array(z.string()).optional(),
      mountedSubAgents: z.array(z.string()).optional(),
      safetyTier: z.enum(['read-only', 'staged-diff', 'governance']).optional(),
      enabled: z.boolean().optional(),
    }),
    response: z.object({ skill: AnyRecord }),
  },
  'PATCH /api/control-plane/skills/:id': {
    method: 'PATCH',
    path: '/api/control-plane/skills/:id',
    params: IdParams,
    body: z.object({
      name: z.string().optional(),
      description: z.string().optional(),
      instructionPrompt: z.string().optional(),
      enabled: z.boolean().optional(),
      mountedSubAgents: z.array(z.string()).optional(),
    }),
    response: z.object({ skill: AnyRecord }),
  },
  'DELETE /api/control-plane/skills/:id': {
    method: 'DELETE',
    path: '/api/control-plane/skills/:id',
    params: IdParams,
    response: z.object({ deleted: z.literal(true), id: z.string() }),
  },
  'GET /api/control-plane/cartridges/catalog': {
    method: 'GET',
    path: '/api/control-plane/cartridges/catalog',
    response: z.object({ catalog: z.array(AnyRecord) }),
  },
  'POST /api/control-plane/cartridges/install': {
    method: 'POST',
    path: '/api/control-plane/cartridges/install',
    body: z.object({ packId: z.string().trim().min(1) }),
    response: z.looseObject({ packId: z.string() }),
  },
  'GET /api/control-plane/cartridges/export': {
    method: 'GET',
    path: '/api/control-plane/cartridges/export',
    query: z.looseObject({ name: z.string().optional() }),
    response: z.looseObject({ checksumSha256: z.string() }),
  },
  'POST /api/control-plane/cartridges/import': {
    method: 'POST',
    path: '/api/control-plane/cartridges/import',
    body: z.looseObject({
      checksumSha256: z.string().trim().min(1),
    }),
    response: z.looseObject({
      packId: z.string(),
      name: z.string(),
      installedSkills: z.number().int().nonnegative(),
      updatedMcpBindings: z.number().int().nonnegative(),
    }),
  },
  'GET /api/control-plane/policy': {
    method: 'GET',
    path: '/api/control-plane/policy',
    response: z.object({ policy: AnyRecord }),
  },
  'PUT /api/control-plane/policy': {
    method: 'PUT',
    path: '/api/control-plane/policy',
    body: z.object({
      protectedReadOnlyGlobs: z.array(z.string()).optional(),
      adminOnlyWriteGlobs: z.array(z.string()).optional(),
      maxDiffLinesPerPatch: z.number().int().positive().optional(),
      allowedApprovalRoles: z.array(z.string()).optional(),
      autoVerifyOnApprove: z.boolean().optional(),
      autoRollbackOnFail: z.boolean().optional(),
      autoVerifyChecks: z.array(AllowlistedCheckEnum).optional(),
    }),
    response: z.object({ policy: AnyRecord }),
  },
  'POST /api/control-plane/policy/evaluate': {
    method: 'POST',
    path: '/api/control-plane/policy/evaluate',
    body: z.object({
      filePath: z.string(),
      unifiedDiff: z.string().optional(),
      actorRole: z.string().optional(),
    }),
    response: z.object({ evaluation: AnyRecord }),
  },
  'GET /api/control-plane/snapshot/export': {
    method: 'GET',
    path: '/api/control-plane/snapshot/export',
    response: z.looseObject({ checksumSha256: z.string() }),
  },
  'POST /api/control-plane/snapshot/import': {
    method: 'POST',
    path: '/api/control-plane/snapshot/import',
    body: z.looseObject({
      checksumSha256: z.string().trim().min(1),
    }),
    response: z.looseObject({
      verified: z.boolean(),
      restored: z.looseObject({
        policy: z.boolean(),
        mcpServers: z.number().int().nonnegative(),
        skills: z.number().int().nonnegative(),
        sessions: z.number().int().nonnegative(),
        patches: z.number().int().nonnegative(),
      }),
    }),
  },
  'GET /api/control-plane/brain/dag': {
    method: 'GET',
    path: '/api/control-plane/brain/dag',
    response: z.looseObject({
      index: AnyRecord,
      graph: AnyRecord,
    }),
  },
  'POST /api/control-plane/brain/tasks': {
    method: 'POST',
    path: '/api/control-plane/brain/tasks',
    body: z.looseObject({
      id: z.string().optional(),
      title: z.string().trim().min(1),
    }),
    response: z.looseObject({ task: AnyRecord, index: AnyRecord }),
  },
  'DELETE /api/control-plane/brain/tasks/:id': {
    method: 'DELETE',
    path: '/api/control-plane/brain/tasks/:id',
    params: IdParams,
    response: z.looseObject({ deletedId: z.string() }),
  },
  'GET /api/control-plane/doctor': {
    method: 'GET',
    path: '/api/control-plane/doctor',
    response: z.looseObject({
      overallStatus: z.enum(['pass', 'warn', 'fail']),
      checkedAt: z.string(),
      durationMs: z.number().nonnegative(),
      passedCount: z.number().int().nonnegative(),
      warnCount: z.number().int().nonnegative(),
      failedCount: z.number().int().nonnegative(),
      checks: z.array(
        z.looseObject({
          id: z.string(),
          pillar: z.string(),
          status: z.enum(['pass', 'warn', 'fail']),
          summary: z.string(),
        })
      ),
    }),
  },
  'GET /api/control-plane/agent/evals': {
    method: 'GET',
    path: '/api/control-plane/agent/evals',
    response: z.object({
      cases: z.array(AnyRecord),
      runs: z.array(AnyRecord),
      replays: z.array(AnyRecord),
      scorecard: z.array(AnyRecord),
    }),
  },
  'POST /api/control-plane/agent/evals/run': {
    method: 'POST',
    path: '/api/control-plane/agent/evals/run',
    body: z
      .object({
        mode: z.enum(['deterministic', 'live_hybrid']).optional(),
        provider: z.enum(['deterministic', 'gemini', 'openai-compatible']).optional(),
        caseIds: z.array(z.string()).optional(),
        label: z.string().optional(),
      })
      .optional(),
    response: z.looseObject({ run: AnyRecord, scorecard: z.array(AnyRecord) }),
  },
  'POST /api/control-plane/agent/evals/replay': {
    method: 'POST',
    path: '/api/control-plane/agent/evals/replay',
    body: z.object({
      sessionId: z.string().trim().min(1),
    }),
    response: z.object({ replay: AnyRecord }),
  },
  'GET /api/control-plane/agent/swarm': {
    method: 'GET',
    path: '/api/control-plane/agent/swarm',
    response: z.looseObject({
      runs: z.array(AnyRecord),
      activeLocks: z.array(AnyRecord),
      blackboardCount: z.number().int().nonnegative(),
    }),
  },
  'POST /api/control-plane/agent/swarm/run': {
    method: 'POST',
    path: '/api/control-plane/agent/swarm/run',
    body: z.object({
      objective: z.string().trim().min(3),
      lanes: z
        .array(
          z.object({
            id: z.string().trim().min(1).optional(),
            title: z.string().trim().min(1),
            targetPaths: z.array(z.string().trim().min(1)).optional(),
            role: z.enum(['architect', 'coder', 'reviewer', 'verifier']).optional(),
          })
        )
        .min(1)
        .max(8)
        .optional(),
      provider: z.enum(['deterministic', 'gemini', 'openai-compatible']).optional(),
      brainTaskId: z.string().trim().min(1).optional(),
    }),
    response: z.looseObject({
      run: AnyRecord,
    }),
  },
  'GET /api/control-plane/agent/swarm/:id': {
    method: 'GET',
    path: '/api/control-plane/agent/swarm/:id',
    params: IdParams,
    response: z.looseObject({
      run: AnyRecord,
      blackboard: z.array(AnyRecord),
      fileLocks: z.array(AnyRecord),
    }),
  },
};

export function getFastifyZodContract(
  method: string,
  routePattern: string
): FastifyZodRouteContract | undefined {
  return FASTIFY_API_ZOD_CONTRACTS[`${method.toUpperCase()} ${routePattern}`];
}
