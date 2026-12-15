/**
 * @craft/ts-types — Tier-0 Centralized TypeScript Domain Contracts
 * Zero internal workspace dependencies. Single source of truth for DTOs,
 * pagination envelopes, canonical registries, telemetry spans, knowledge graph,
 * and localization locales across all TypeScript apps and services.
 */

export type CraftLocale = 'en' | 'id';

/**
 * The continent of a world.
 *
 * The names are the ones the universe of the workspace uses — so a
 * continent the contract names is a continent that exists.
 */
export type ContinentId = 'the-core' | 'the-business' | 'the-frontier';

/**
 * The role of a person of the workspace.
 *
 * The role of the security is here — the rules of the access name it,
 * and the policy of the world of the security lists it. It was left out
 * — so a person whose role is the role of the security could not be
 * represented by the shared type.
 */
export type AuthRole = 'Admin' | 'Director' | 'SecOps' | 'Engineer' | 'Operator';

export type OrmSortDirection = 'asc' | 'desc';

/**
 * The type of a field of a record.
 *
 * The names are the ones the contract of the models uses — so a type
 * that is here is a type a column can have. The two that were here
 * named no column of any model, and the validator of the kernel knew
 * nothing of them.
 */
export type OrmFieldType =
  | 'char'
  | 'text'
  | 'integer'
  | 'currency'
  | 'boolean'
  | 'selection'
  | 'world_ref';

export interface OrmSelectionOption {
  value: string;
  label: string;
}

export interface OrmRecordDto {
  id: string;
  workspace_id?: string;
  created_at: string;
  updated_at: string;
  [key: string]: string | number | boolean | null | undefined;
}

export interface OrmPaginationQuery {
  workspaceId?: string;
  search?: string;
  filters?: Record<string, string | number | boolean>;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDir?: OrmSortDirection;
  limit?: number;
}

export interface OrmPaginatedResponse<T = OrmRecordDto> {
  records: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  sortBy: string;
  sortDir: OrmSortDirection;
}

/* ========================================================================= */
/* CANONICAL REGISTRY SCHEMAS (WORLD, CHARACTER & AVATAR)                    */
/* ========================================================================= */

export type CharacterArchetype =
  | 'commander'
  | 'strategist'
  | 'builder'
  | 'dispatcher'
  | 'courier';

export interface CharacterRegistryEntry {
  id: string;
  slug: string;
  displayName: string;
  role: string;
  archetype: CharacterArchetype;
  biography: string;
  homeWorldSlug: string;
  svgAssetPath: string;
  pngAssetPath: string;
  accentToken: string;
  selectableAsOperatorAvatar: boolean;
  active: boolean;
}

export type AgentGlyphVariant = 'crt-bot' | 'owl-router' | 'wrench-rig' | 'ink-cat';

export interface AvatarRegistryEntry {
  id: string;
  kind: 'operator-portrait' | 'agent-glyph';
  label: string;
  description: string;
  characterSlug?: string;
  assetPath?: string;
  glyphVariant?: AgentGlyphVariant;
  defaultForRole?: AuthRole;
  active: boolean;
}

/* ========================================================================= */
/* WORKSPACE & KERNEL ENTITIES                                               */
/* ========================================================================= */

export interface WorkspaceRecordDto {
  id: string;
  slug: string;
  name: string;
  motto: string;
  createdAt: string;
}

export interface WorkspaceSettingsDto {
  workspaceId: string;
  industryPackSlug: string;
  enabledWorlds: string[];
  enabledSubWorlds?: string[];
  progressiveMode?: 'focused' | 'full-99';
  focusMode: boolean;
  locale: CraftLocale;
  updatedAt: string;
}

export interface AuthUserDto {
  id: string;
  email: string;
  name: string;
  role: AuthRole;
  title: string;
  department: string;
  homeWorldSlug: string;
  avatarUrl: string;
  bio: string;
  isDemoAccount: boolean;
  createdAt: string;
}

export interface AuthSessionSummaryDto {
  tokenPrefix: string;
  deviceLabel: string;
  createdAt: string;
  current: boolean;
}

export interface WorkItemDto {
  id: string;
  workspaceId: string;
  destinationSlug: string;
  title: string;
  kind: 'task' | 'issue' | 'agent-run' | 'note';
  status: 'open' | 'in_progress' | 'done';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  assignee: string;
  createdAt: string;
}

export interface NexusEventDto {
  id: string;
  workspaceId: string;
  fromWorldSlug: string;
  toWorldSlug: string;
  workflowCode: string;
  eventType: string;
  summary: string;
  createdAt: string;
}

export interface NotificationDto {
  id: string;
  workspaceId: string;
  destinationSlug: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

/* ========================================================================= */
/* END-TO-END OPENTELEMETRY & GRAPHYPIE KNOWLEDGE GRAPH TYPES                */
/* ========================================================================= */

export type TelemetryPlane = 'browser-web' | 'ts-api' | 'sqlite-orm' | 'go-control-plane' | 'rs-compute';

export interface TraceparentContext {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  traceFlags: string;
  header: string;
}

export interface OtelSpanRecord {
  spanId: string;
  traceId: string;
  parentSpanId?: string;
  serviceName: string;
  plane: TelemetryPlane | string;
  operationName: string;
  kind: 'client' | 'server' | 'internal' | 'db';
  statusCode: 'OK' | 'ERROR';
  durationMs: number;
  startTimeIso: string;
  recordedAt: string;
  attributes: Record<string, string | number | boolean>;
}

export interface OtelTraceGroup {
  traceId: string;
  rootOperation: string;
  startedAt: string;
  totalDurationMs: number;
  spanCount: number;
  errorCount: number;
  planes: string[];
  spans: OtelSpanRecord[];
}

export interface ObservabilityTracesResponse {
  totalSpans: number;
  errorSpans: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  activePlanes: string[];
  traces: OtelTraceGroup[];
  recentSpans: OtelSpanRecord[];
  /**
   * How many of the spans are not listed.
   *
   * The totals are counted over every span, while the traces and the
   * recent spans are a view of them — so the two could disagree without
   * anybody being told. This says how many are left out.
   */
  unlistedSpans?: number;
}

export type KnowledgeNodeKind =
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

export type KnowledgeEdgeKind =
  | 'imports'
  | 'serves_route'
  | 'uses_model'
  | 'owns_world'
  | 'defines_function'
  | 'references_registry'
  | 'calls_plane';

export interface KnowledgeGraphNode {
  id: string;
  kind: KnowledgeNodeKind;
  label: string;
  group: string;
  language?: 'ts' | 'rs' | 'go' | 'json';
  tier?: number;
  filePath?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface KnowledgeGraphEdge {
  id: string;
  from: string;
  to: string;
  kind: KnowledgeEdgeKind;
}

export interface KnowledgeGraphAnomaly {
  id: string;
  severity: 'error' | 'warn';
  code: string;
  message: string;
  nodeId?: string;
}

export interface KnowledgeGraphSnapshot {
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
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
  cycles: string[][];
  anomalies: KnowledgeGraphAnomaly[];
}
