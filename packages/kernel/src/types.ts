import type { ContinentId, WorldSlug } from './universeRegistry.ts';

/* ========================================================================= */
/* ODOO-STYLE DECLARATIVE FIELD DEFINITIONS (NO MANUAL SQL MIGRATIONS!)      */
/* ========================================================================= */
export type FieldType =
  | 'char'
  | 'text'
  | 'integer'
  | 'currency'
  | 'boolean'
  | 'selection'
  | 'world_ref';

export interface SelectionOption {
  value: string;
  label: string;
}

export interface FieldDefinition {
  type: FieldType;
  label: string;
  required?: boolean;
  default?: string | number | boolean;
  options?: readonly SelectionOption[];
  placeholder?: string;
  readonly?: boolean;
  searchable?: boolean;
  align?: 'left' | 'right';
}

export const fields = {
  char: (
    label: string,
    opts?: Omit<FieldDefinition, 'type' | 'label'>
  ): FieldDefinition => ({ type: 'char', label, searchable: true, ...opts }),

  text: (
    label: string,
    opts?: Omit<FieldDefinition, 'type' | 'label'>
  ): FieldDefinition => ({ type: 'text', label, searchable: true, ...opts }),

  integer: (
    label: string,
    opts?: Omit<FieldDefinition, 'type' | 'label'>
  ): FieldDefinition => ({ type: 'integer', label, align: 'right', default: 0, ...opts }),

  currency: (
    label: string,
    opts?: Omit<FieldDefinition, 'type' | 'label'>
  ): FieldDefinition => ({ type: 'currency', label, align: 'right', default: '$0', ...opts }),

  boolean: (
    label: string,
    opts?: Omit<FieldDefinition, 'type' | 'label'>
  ): FieldDefinition => ({ type: 'boolean', label, default: false, ...opts }),

  selection: (
    label: string,
    options: readonly SelectionOption[],
    opts?: Omit<FieldDefinition, 'type' | 'label' | 'options'>
  ): FieldDefinition => ({
    type: 'selection',
    label,
    options,
    default: options[0]?.value ?? '',
    ...opts,
  }),

  worldRef: (
    label: string,
    opts?: Omit<FieldDefinition, 'type' | 'label'>
  ): FieldDefinition => ({ type: 'world_ref', label, default: 'mission-yard', ...opts }),
} as const;

/* ========================================================================= */
/* MODEL, VIEW, CLM & ADD-ON PLUGIN CONTRACTS                                */
/* ========================================================================= */
export type LayoutPreset = 'main-rail' | 'balanced-split' | 'full-ledger';

export interface ModelActionDefinition {
  name: string;
  label: string;
  variant?: 'primary' | 'ink' | 'paper' | 'acid';
  emitsNexusEvent?: boolean;
}

export interface ModelDefinition {
  /** Dot-namespaced model ID, e.g. 'harbor.sku', 'craft.work_item' */
  name: string;
  /** Safe SQLite table name, auto-derived if omitted */
  tableName: string;
  label: string;
  pluralLabel: string;
  workspaceScoped: boolean;
  /** Primary display field for summaries & toasts */
  recName: string;
  fields: Record<string, FieldDefinition>;
  actions?: readonly ModelActionDefinition[];
  /** Optional default sort column */
  orderBy?: string;
}

/** Odoo-style _inherit extension allowing any Add-On to extend an existing Model */
export interface ModelExtensionDefinition {
  inherit: string;
  fields?: Record<string, FieldDefinition>;
  actions?: readonly ModelActionDefinition[];
}

export type ModelViewType = 'list' | 'cards' | 'kanban' | 'widget';

export type CoreWidgetKey =
  | 'workshop-studio'
  | 'circuit-schematic'
  | 'portal-diagnostics'
  | 'archive-plates'
  | 'hq-policies'
  | 'world-domain-atlas';

export type PluginWidgetKey = CoreWidgetKey | (string & {});

export type PluginSlotPlacement = 'primary-tab' | 'context-rail';

export interface PluginSlotSpec {
  id: string;
  /** Target World slug; defaults to parent AddonDefinition.worldSlug when omitted */
  worldSlug?: string;
  placement: PluginSlotPlacement;
  label: string;
  /** Renderer key looked up dynamically in the frontend UI Slot Registry */
  rendererKey: string;
  order?: number;
  defaultActive?: boolean;
  badgeText?: string;
  requiredRole?: AuthUserRecord['role'];
}

export interface PluginHooksMetadata {
  routePrefix?: string;
  subscribedEvents?: readonly string[];
  ormActions?: readonly string[];
}

export interface PluginManifestSummary {
  id: string;
  name: string;
  version: string;
  worldSlug?: string;
  depends: readonly string[];
  slots: readonly PluginSlotSpec[];
  hooks?: PluginHooksMetadata;
}

export interface ViewSpec {
  id: string;
  title: string;
  subtitle?: string;
  type: ModelViewType;
  model?: string;
  /** Columns / fields rendered in order */
  columns?: readonly string[];
  /** Optional selection field used for filter tabs or kanban columns */
  groupByField?: string;
  /** Inline row/card action names mapped to ModelActionDefinition */
  rowActions?: readonly string[];
  /** Whether users can create/edit/delete records via ModelFormDialog */
  allowCreate?: boolean;
  allowEdit?: boolean;
  allowDelete?: boolean;
  /** Optional specialized widget key (e.g. 'workshop-studio', 'archive-plates', or plugin key) */
  widgetKey?: PluginWidgetKey;
  /** Optional wing ID linking view to Pilot Hero Layer 07 hotspots */
  wingId?: string;
}

export interface AddonSeedBatch {
  model: string;
  workspaceId: string;
  records: ReadonlyArray<Record<string, string | number | boolean>>;
}

export interface AddonDefinition {
  id: string;
  name: string;
  version: string;
  worldSlug?: string;
  continent?: ContinentId;
  depends: readonly string[];
  layoutPreset: LayoutPreset;
  /** Show unified World Operations Queue tab/section for this World */
  showWorldQueue?: boolean;
  models?: readonly ModelDefinition[];
  extensions?: readonly ModelExtensionDefinition[];
  views?: readonly ViewSpec[];
  slots?: readonly PluginSlotSpec[];
  hooks?: PluginHooksMetadata;
  seeds?: readonly AddonSeedBatch[];
}

/* ========================================================================= */
/* UNIVERSAL RECORD & API CONTRACT TYPES (SHARED BY CLIENT, EXPRESS & RUST)  */
/* ========================================================================= */
export interface OrmRecord {
  id: string;
  workspace_id?: string;
  created_at: string;
  updated_at: string;
  [key: string]: string | number | boolean | null | undefined;
}

export interface WorkspaceRecord {
  id: string;
  slug: string;
  name: string;
  motto: string;
  createdAt: string;
}

export interface WorkspaceSettingsRecord {
  workspaceId: string;
  industryPackSlug: string;
  enabledWorlds: string[];
  enabledSubWorlds?: string[];
  progressiveMode?: 'focused' | 'full-99';
  focusMode: boolean;
  locale?: 'en' | 'id';
  updatedAt: string;
}

export interface NexusEventRecord {
  id: string;
  workspaceId: string;
  fromWorldSlug: string;
  toWorldSlug: string;
  workflowCode: string;
  eventType: string;
  summary: string;
  createdAt: string;
}

export interface WorkItemRecord {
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

export interface NotificationRecord {
  id: string;
  workspaceId: string;
  destinationSlug: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  database: {
    engine: 'sqlite';
    connected: boolean;
    modelsSynced: number;
    addonsLoaded: number;
    path: string;
  };
  runtime: {
    activeServer: string;
    rustScaffoldPath: string;
    kernelMode: 'odoo-style-orm-auto-sync';
    uptimeSeconds: number;
  };
  timestamp: string;
}

export interface MetaInfo {
  product: string;
  tagline: string;
  vision: string;
  version: string;
  architecture: string;
  continentsCount: number;
  worldsCount: number;
  nexusCapabilitiesCount: number;
  destinationsCount: number;
  addonsCount: number;
  modelsCount: number;
  desktopReady: string;
  databaseEngine: string;
  workspacesCount: number;
  workItemsCount: number;
  unreadNotificationsCount: number;
  nexusEventsCount: number;
}

export interface AuthUserRecord {
  id: string;
  email: string;
  name: string;
  /**
   * The role of the operator.
   *
   * The role of the security operations team is one of them: the contract
   * of the access rules declares it, and the routes that only the security
   * operations team may call — the audit chain, the webhooks of the edge —
   * check for it. It was missing from the list, so a caller whose role
   * came from the identity provider was a caller the types did not know.
   */
  role: 'Admin' | 'Director' | 'SecOps' | 'Engineer' | 'Operator';
  title: string;
  department: string;
  homeWorldSlug: WorldSlug;
  avatarUrl: string;
  bio: string;
  isDemoAccount: boolean;
  createdAt: string;
}

export interface AuthSessionSummary {
  tokenPrefix: string;
  deviceLabel: string;
  createdAt: string;
  current: boolean;
}

/**
 * Canonical Kernel API Route Contract.
 * Verified automatically by contract parity tests against BOTH
 * the Express preview adapter AND the Rust/Loco.rs canonical backend.
 */
export const KERNEL_API_ROUTES = [
  { method: 'GET', path: '/api/health', handler: 'health' },
  { method: 'GET', path: '/api/meta', handler: 'meta' },
  { method: 'GET', path: '/api/auth/demo-users', handler: 'auth_demo_users' },
  { method: 'POST', path: '/api/auth/demo-login', handler: 'auth_demo_login' },
  { method: 'POST', path: '/api/auth/register', handler: 'auth_register' },
  { method: 'POST', path: '/api/auth/login', handler: 'auth_login' },
  { method: 'POST', path: '/api/auth/logout', handler: 'auth_logout' },
  { method: 'GET', path: '/api/auth/me', handler: 'auth_me' },
  { method: 'PATCH', path: '/api/auth/profile', handler: 'auth_profile' },
  { method: 'GET', path: '/api/addons', handler: 'addons_list' },
  { method: 'POST', path: '/api/addons/:slug/toggle', handler: 'addons_toggle' },
  { method: 'GET', path: '/api/orm/models', handler: 'orm_models' },
  { method: 'GET', path: '/api/orm/:model', handler: 'orm_search' },
  { method: 'POST', path: '/api/orm/:model', handler: 'orm_create' },
  { method: 'PATCH', path: '/api/orm/:model/:id', handler: 'orm_write' },
  { method: 'DELETE', path: '/api/orm/:model/:id', handler: 'orm_unlink' },
  { method: 'POST', path: '/api/orm/:model/:id/action/:action', handler: 'orm_action' },
  { method: 'GET', path: '/api/workspaces', handler: 'workspaces_list' },
  { method: 'GET', path: '/api/workspaces/:id/settings', handler: 'settings_get' },
  { method: 'PATCH', path: '/api/workspaces/:id/settings', handler: 'settings_patch' },
  { method: 'GET', path: '/api/nexus/events', handler: 'nexus_list' },
  { method: 'POST', path: '/api/nexus/events', handler: 'nexus_emit' },
  { method: 'GET', path: '/api/work-items', handler: 'work_items_list' },
  { method: 'POST', path: '/api/work-items', handler: 'work_items_create' },
  { method: 'PATCH', path: '/api/work-items/:id', handler: 'work_items_patch' },
  { method: 'DELETE', path: '/api/work-items/:id', handler: 'work_items_delete' },
  { method: 'POST', path: '/api/work-items/:id/handoff', handler: 'work_items_handoff' },
  { method: 'GET', path: '/api/notifications', handler: 'notifications_list' },
  { method: 'PATCH', path: '/api/notifications/:id/read', handler: 'notifications_read' },
  { method: 'POST', path: '/api/notifications/read-all', handler: 'notifications_read_all' },
] as const;
