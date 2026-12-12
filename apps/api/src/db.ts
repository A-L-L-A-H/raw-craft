import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  getExpansionWorldBySlug,
  isValid99WorldSlug,
} from '@craft/kernel';
import {
  getIndustryPackBySlug,
  isValidWorldSlug,
  NEXUS_CAPABILITIES,
  UNIVERSE_WORLDS,
} from '@craft/kernel';
import { craftKernel } from '@craft/addons';
import type { AddonKernelRegistry } from '@craft/kernel';
import type {
  HealthStatus,
  MetaInfo,
  NexusEventRecord,
  NotificationRecord,
  OrmRecord,
  WorkItemRecord,
  WorkspaceRecord,
  WorkspaceSettingsRecord,
} from '@craft/kernel';
import { CraftAuthService } from './authService.ts';
import { CraftOrmEngine } from './orm/ormEngine.ts';
import { syncDeclarativeModels, type SyncReport } from './orm/schemaSync.ts';

export type {
  HealthStatus,
  MetaInfo,
  NexusEventRecord,
  NotificationRecord,
  WorkItemRecord,
  WorkspaceRecord,
  WorkspaceSettingsRecord,
};

export class CraftDatabase {
  public readonly orm: CraftOrmEngine;
  public readonly auth: CraftAuthService;
  public readonly kernel: AddonKernelRegistry;
  private db: DatabaseSync;
  private dbPath: string;
  private startedAt: number;
  private syncReport: SyncReport;

  constructor(dbPath?: string, kernel: AddonKernelRegistry = craftKernel) {
    this.startedAt = Date.now();
    this.kernel = kernel;
    this.dbPath =
      dbPath ?? process.env.CRAFT_DB_PATH ?? path.resolve(process.cwd(), 'data', 'craft.sqlite');

    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec('PRAGMA temp_store = MEMORY;');
    this.db.exec('PRAGMA cache_size = -16000;');
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
      this.db.exec('PRAGMA synchronous = NORMAL;');
    }
    this.syncReport = syncDeclarativeModels(this.db, this.kernel);
    this.orm = new CraftOrmEngine(this.db, this.kernel);
    this.orm.seedAll();
    this.auth = new CraftAuthService(this.db);
  }

  public get raw(): DatabaseSync {
    return this.db;
  }

  public getRawDb(): DatabaseSync {
    return this.db;
  }

  public getSyncReport(): SyncReport {
    return this.syncReport;
  }

  public getHealth(): HealthStatus {
    let connected = false;
    try {
      const check = this.db.prepare('SELECT 1 as ok').get() as { ok: number };
      connected = check?.ok === 1;
    } catch {
      connected = false;
    }

    return {
      status: connected ? 'ok' : 'degraded',
      service: 'craft-universe-kernel',
      database: {
        engine: 'sqlite',
        connected,
        modelsSynced: this.syncReport.modelsSynced,
        addonsLoaded: this.kernel.listAddons().length,
        path: this.dbPath === ':memory:' ? ':memory:' : path.basename(this.dbPath),
      },
      runtime: {
        activeServer: 'fastify-node-sqlite (Loco.rs canonical parity)',
        rustScaffoldPath: 'apps/server',
        kernelMode: 'odoo-style-orm-auto-sync',
        uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      },
      timestamp: new Date().toISOString(),
    };
  }

  public getMeta(): MetaInfo {
    const unread = this.orm.search('craft.notification', { filters: { is_read: false } }).length;
    return {
      product: 'CRAFT',
      tagline: 'One Workspace. Every Tool. All Built Around You.',
      vision: 'All-in-One Modular Business & Company Operating System',
      version: '0.2.5',
      architecture: 'Add-On Kernel · Odoo-Style Auto-Sync ORM · Rust Loco.rs Parity · 27-World Spatial OS',
      continentsCount: 3,
      worldsCount: UNIVERSE_WORLDS.length,
      nexusCapabilitiesCount: NEXUS_CAPABILITIES.length,
      destinationsCount: UNIVERSE_WORLDS.length,
      addonsCount: this.kernel.listAddons().length,
      modelsCount: this.kernel.listModels().length,
      desktopReady: 'Tauri-compatible static frontend + portable SQLite kernel',
      databaseEngine: 'SQLite (Odoo-Style Declarative Auto-Sync)',
      workspacesCount: this.orm.count('craft.workspace'),
      workItemsCount: this.orm.count('craft.work_item'),
      unreadNotificationsCount: unread,
      nexusEventsCount: this.orm.count('craft.nexus_event'),
    };
  }

  public listWorkspaces(): WorkspaceRecord[] {
    return this.orm.search('craft.workspace').map((r) => ({
      id: r.id,
      slug: String(r.slug),
      name: String(r.name),
      motto: String(r.motto),
      createdAt: r.created_at,
    }));
  }

  public getWorkspaceSettings(workspaceId: string): WorkspaceSettingsRecord {
    const rec = this.orm.read('craft.workspace_setting', workspaceId, workspaceId);
    if (!rec) {
      const pack = getIndustryPackBySlug('software-and-technology');
      const enabled = pack ? [...pack.requiredWorlds] : UNIVERSE_WORLDS.slice(0, 9).map((w) => w.slug);
      const created = this.orm.create(
        'craft.workspace_setting',
        {
          industry_pack_slug: pack?.slug ?? 'software-and-technology',
          enabled_worlds_json: JSON.stringify(enabled),
          focus_mode: false,
        },
        { id: workspaceId, workspaceId }
      );
      return toSettings(created);
    }
    return toSettings(rec);
  }

  public updateWorkspaceSettings(
    workspaceId: string,
    input: {
      industryPackSlug?: string;
      enabledWorlds?: string[];
      enabledSubWorlds?: string[];
      progressiveMode?: 'focused' | 'full-99';
      focusMode?: boolean;
    }
  ): WorkspaceSettingsRecord {
    const current = this.getWorkspaceSettings(workspaceId);
    let nextPack = current.industryPackSlug;
    let nextWorlds = current.enabledWorlds;
    let nextSubWorlds = current.enabledSubWorlds ?? [];

    if (input.industryPackSlug !== undefined) {
      const pack = getIndustryPackBySlug(input.industryPackSlug);
      if (!pack) throw new Error(`Unknown industry pack: ${input.industryPackSlug}`);
      nextPack = pack.slug;
      if (input.enabledWorlds === undefined) {
        nextWorlds = [...pack.requiredWorlds];
      }
    }

    if (input.enabledWorlds !== undefined) {
      const valid = Array.from(new Set(input.enabledWorlds.filter((s) => isValidWorldSlug(s))));
      nextWorlds = valid.length > 0 ? valid : ['headquarters', 'mission-yard'];
    }

    if (input.enabledSubWorlds !== undefined) {
      nextSubWorlds = Array.from(
        new Set(input.enabledSubWorlds.filter((s) => Boolean(getExpansionWorldBySlug(s))))
      );
    }

    const nextMode =
      input.progressiveMode === 'focused' || input.progressiveMode === 'full-99'
        ? input.progressiveMode
        : (current.progressiveMode ?? 'full-99');

    const updated = this.orm.write(
      'craft.workspace_setting',
      workspaceId,
      {
        industry_pack_slug: nextPack,
        enabled_worlds_json: JSON.stringify(nextWorlds),
        enabled_sub_worlds_json: JSON.stringify(nextSubWorlds),
        progressive_mode: nextMode,
        focus_mode: input.focusMode !== undefined ? input.focusMode : current.focusMode,
      },
      workspaceId
    )!;
    return toSettings(updated);
  }

  public toggleWorldAddon(workspaceId: string, worldSlug: string): WorkspaceSettingsRecord {
    if (!isValid99WorldSlug(worldSlug)) {
      throw new Error(`Invalid world slug: ${worldSlug}`);
    }
    const current = this.getWorkspaceSettings(workspaceId);
    if (isValidWorldSlug(worldSlug)) {
      const has = current.enabledWorlds.includes(worldSlug);
      const nextWorlds = has
        ? current.enabledWorlds.filter((s) => s !== worldSlug)
        : [...current.enabledWorlds, worldSlug];
      return this.updateWorkspaceSettings(workspaceId, { enabledWorlds: nextWorlds });
    }
    const existingSubs = current.enabledSubWorlds ?? [];
    const hasSub = existingSubs.includes(worldSlug);
    const nextSubs = hasSub
      ? existingSubs.filter((s) => s !== worldSlug)
      : [...existingSubs, worldSlug];
    return this.updateWorkspaceSettings(workspaceId, { enabledSubWorlds: nextSubs });
  }

  public getAll99WorldRecordCounts(workspaceId: string): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const addon of this.kernel.listAddons()) {
      if (!addon.worldSlug || !addon.models?.length) continue;
      let total = 0;
      for (const m of addon.models) {
        total += this.orm.count(m.name, m.workspaceScoped ? workspaceId : undefined);
      }
      counts[addon.worldSlug] = total;
    }
    return counts;
  }

  public listNexusEvents(workspaceId: string, limit = 25): NexusEventRecord[] {
    return this.orm.search('craft.nexus_event', { workspaceId, limit }).map(toNexusEvent);
  }

  public emitNexusEvent(input: {
    workspaceId: string;
    fromWorldSlug: string;
    toWorldSlug: string;
    workflowCode?: string;
    eventType?: string;
    summary: string;
  }): NexusEventRecord {
    const rec = this.orm.create(
      'craft.nexus_event',
      {
        from_world_slug: input.fromWorldSlug,
        to_world_slug: input.toWorldSlug,
        workflow_code: input.workflowCode?.trim().toUpperCase().slice(0, 4) || 'A',
        event_type: input.eventType?.trim() || 'handoff.dispatched',
        summary: input.summary,
      },
      { workspaceId: input.workspaceId }
    );
    return toNexusEvent(rec);
  }

  public listWorkItems(workspaceId: string, destinationSlug?: string): WorkItemRecord[] {
    const filters: Record<string, string> = {};
    if (destinationSlug) filters.destination_slug = destinationSlug;
    return this.orm.search('craft.work_item', { workspaceId, filters }).map(toWorkItem);
  }

  public createWorkItem(input: {
    workspaceId: string;
    destinationSlug: string;
    title: string;
    kind?: WorkItemRecord['kind'];
    priority?: WorkItemRecord['priority'];
    assignee?: string;
  }): WorkItemRecord {
    const rec = this.orm.create(
      'craft.work_item',
      {
        destination_slug: input.destinationSlug,
        title: input.title,
        kind: input.kind ?? 'task',
        status: 'open',
        priority: input.priority ?? 'normal',
        assignee: input.assignee ?? 'Mina K.',
      },
      { workspaceId: input.workspaceId }
    );
    return toWorkItem(rec);
  }

  public updateWorkItem(
    id: string,
    patch: Partial<{
      title: string;
      status: WorkItemRecord['status'];
      priority: WorkItemRecord['priority'];
      kind: WorkItemRecord['kind'];
      assignee: string;
      destinationSlug: string;
    }>,
    workspaceId?: string
  ): WorkItemRecord | null {
    const payload: Record<string, unknown> = {};
    if (patch.title !== undefined) payload.title = patch.title;
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.priority !== undefined) payload.priority = patch.priority;
    if (patch.kind !== undefined) payload.kind = patch.kind;
    if (patch.assignee !== undefined) payload.assignee = patch.assignee;
    if (patch.destinationSlug !== undefined) payload.destination_slug = patch.destinationSlug;
    const updated = this.orm.write('craft.work_item', id, payload, workspaceId);
    return updated ? toWorkItem(updated) : null;
  }

  public updateWorkItemStatus(id: string, status: WorkItemRecord['status']): WorkItemRecord | null {
    return this.updateWorkItem(id, { status });
  }

  public deleteWorkItem(id: string, workspaceId?: string): boolean {
    return this.orm.unlink('craft.work_item', id, workspaceId);
  }

  public handoffWorkItem(
    id: string,
    toWorldSlug: string,
    opts?: { workspaceId?: string; note?: string; workflowCode?: string }
  ): { item: WorkItemRecord; nexusEvent: NexusEventRecord; notification: NotificationRecord } | null {
    const res = this.orm.executeAction(
      'craft.work_item',
      id,
      'handoff',
      { toWorldSlug, note: opts?.note, workflowCode: opts?.workflowCode },
      opts?.workspaceId
    );
    if (!res || !res.nexusEvent || !res.notification) return null;
    return {
      item: toWorkItem(res.record),
      nexusEvent: toNexusEvent(res.nexusEvent),
      notification: toNotification(res.notification),
    };
  }

  public listNotifications(workspaceId: string): NotificationRecord[] {
    return this.orm.search('craft.notification', { workspaceId }).map(toNotification);
  }

  public markNotificationRead(id: string): NotificationRecord | null {
    const res = this.orm.executeAction('craft.notification', id, 'mark_read');
    return res ? toNotification(res.record) : null;
  }

  public markAllNotificationsRead(workspaceId: string): number {
    const unread = this.orm.search('craft.notification', {
      workspaceId,
      filters: { is_read: false },
    });
    for (const n of unread) {
      this.orm.write('craft.notification', n.id, { is_read: true }, workspaceId);
    }
    return unread.length;
  }

  public close(): void {
    this.db.close();
  }
}

function toSettings(r: OrmRecord): WorkspaceSettingsRecord {
  let parsed: string[] = [];
  let parsedSubs: string[] = [];
  try {
    const raw = JSON.parse(String(r.enabled_worlds_json ?? '[]'));
    if (Array.isArray(raw)) parsed = raw.map(String);
  } catch {
    parsed = [];
  }
  try {
    const rawSub = JSON.parse(String(r.enabled_sub_worlds_json ?? '[]'));
    if (Array.isArray(rawSub)) parsedSubs = rawSub.map(String);
  } catch {
    parsedSubs = [];
  }
  const modeRaw = String(r.progressive_mode ?? 'full-99');
  return {
    workspaceId: String(r.workspace_id ?? r.id),
    industryPackSlug: String(r.industry_pack_slug),
    enabledWorlds: parsed,
    enabledSubWorlds: parsedSubs,
    progressiveMode: modeRaw === 'focused' ? 'focused' : 'full-99',
    focusMode: Boolean(r.focus_mode),
    updatedAt: r.updated_at,
  };
}

function toNexusEvent(r: OrmRecord): NexusEventRecord {
  return {
    id: r.id,
    workspaceId: String(r.workspace_id ?? ''),
    fromWorldSlug: String(r.from_world_slug),
    toWorldSlug: String(r.to_world_slug),
    workflowCode: String(r.workflow_code),
    eventType: String(r.event_type),
    summary: String(r.summary),
    createdAt: r.created_at,
  };
}

function toWorkItem(r: OrmRecord): WorkItemRecord {
  return {
    id: r.id,
    workspaceId: String(r.workspace_id ?? ''),
    destinationSlug: String(r.destination_slug),
    title: String(r.title),
    kind: String(r.kind) as WorkItemRecord['kind'],
    status: String(r.status) as WorkItemRecord['status'],
    priority: String(r.priority) as WorkItemRecord['priority'],
    assignee: String(r.assignee),
    createdAt: r.created_at,
  };
}

function toNotification(r: OrmRecord): NotificationRecord {
  return {
    id: r.id,
    workspaceId: String(r.workspace_id ?? ''),
    destinationSlug: String(r.destination_slug),
    title: String(r.title),
    body: String(r.body),
    isRead: Boolean(r.is_read),
    createdAt: r.created_at,
  };
}
