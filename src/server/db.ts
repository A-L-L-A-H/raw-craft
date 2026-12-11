import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface WorkspaceRecord {
  id: string;
  slug: string;
  name: string;
  motto: string;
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
    migrationsApplied: number;
    path: string;
  };
  runtime: {
    activeServer: string;
    rustScaffoldPath: string;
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
  destinationsCount: number;
  desktopReady: string;
  databaseEngine: string;
  workspacesCount: number;
  workItemsCount: number;
  unreadNotificationsCount: number;
}

export class CraftDatabase {
  private db: DatabaseSync;
  private dbPath: string;
  private startedAt: number;

  constructor(dbPath?: string) {
    this.startedAt = Date.now();
    this.dbPath = dbPath ?? process.env.CRAFT_DB_PATH ?? path.resolve(process.cwd(), 'data', 'craft.sqlite');

    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.runMigrations();
    this.seedDefaults();
  }

  private runMigrations(): void {
    const migrationFile = path.resolve(process.cwd(), 'migrations', '001_init.sql');
    const sql = fs.readFileSync(migrationFile, 'utf8');
    this.db.exec(sql);

    const existing = this.db
      .prepare('SELECT version FROM schema_migrations WHERE version = ?')
      .get('001_init') as { version: string } | undefined;

    if (!existing) {
      this.db
        .prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run('001_init', new Date().toISOString());
    }
  }

  private seedDefaults(): void {
    const row = this.db.prepare('SELECT COUNT(*) as count FROM workspaces').get() as { count: number };
    if (row.count > 0) {
      return;
    }

    const now = new Date().toISOString();

    const insertWorkspace = this.db.prepare(
      'INSERT INTO workspaces (id, slug, name, motto, created_at) VALUES (?, ?, ?, ?, ?)'
    );
    insertWorkspace.run('ws-studio-zero', 'studio-zero', 'Studio Zero', 'Riot in the visuals. Order in the system.', now);
    insertWorkspace.run('ws-foundry-nine', 'foundry-nine', 'Foundry Nine', 'Ship fast, break silos, keep receipts.', now);

    const insertItem = this.db.prepare(
      'INSERT INTO work_items (id, workspace_id, destination_slug, title, kind, status, priority, assignee, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const starterItems: Array<[string, string, string, string, string, string, string, string, string]> = [
      ['wi-101', 'ws-studio-zero', 'mission-yard', 'Lock Cycle 04 world routing contract', 'task', 'in_progress', 'high', 'Mina K.', now],
      ['wi-102', 'ws-studio-zero', 'garage', 'Verify SQLite migration runner on cold start', 'issue', 'done', 'normal', 'Kade R.', now],
      ['wi-103', 'ws-studio-zero', 'crew-district', 'Approve Patchbot PR triage schedule', 'agent-run', 'open', 'high', 'Patchbot-04', now],
      ['wi-104', 'ws-studio-zero', 'signal-tower', 'Configure fallback route for primary coding model', 'task', 'open', 'normal', 'Sora T.', now],
      ['wi-105', 'ws-studio-zero', 'archive', 'Publish CRAFT Design System zine spec v1', 'note', 'in_progress', 'low', 'Rina V.', now],
      ['wi-106', 'ws-foundry-nine', 'mission-yard', 'Prepare release cut for Foundry CLI', 'task', 'open', 'urgent', 'Devon L.', now],
    ];
    for (const item of starterItems) {
      insertItem.run(item[0], item[1], item[2], item[3], item[4], item[5], item[6], item[7], item[8]);
    }

    const insertNotif = this.db.prepare(
      'INSERT INTO notifications (id, workspace_id, destination_slug, title, body, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    insertNotif.run(
      'nt-01',
      'ws-studio-zero',
      'crew-district',
      'Patchbot-04 requested approval',
      'Ready to archive 3 merged release branches in craft-core.',
      0,
      now
    );
    insertNotif.run(
      'nt-02',
      'ws-studio-zero',
      'garage',
      'Build #412 passed checks',
      'All workspace schema migrations and API contract checks succeeded.',
      0,
      now
    );
    insertNotif.run(
      'nt-03',
      'ws-studio-zero',
      'signal-tower',
      'Routing rule updated',
      'Fallback lane verified for low-latency coding workspace completions.',
      1,
      now
    );
  }

  public getHealth(): HealthStatus {
    let connected = false;
    let migrationsApplied = 0;

    try {
      const ping = this.db.prepare('SELECT 1 as ok').get() as { ok: number } | undefined;
      connected = ping?.ok === 1;
      const mig = this.db.prepare('SELECT COUNT(*) as count FROM schema_migrations').get() as { count: number };
      migrationsApplied = mig.count;
    } catch {
      connected = false;
    }

    return {
      status: connected ? 'ok' : 'degraded',
      service: 'craft-api',
      database: {
        engine: 'sqlite',
        connected,
        migrationsApplied,
        path: this.dbPath === ':memory:' ? ':memory:' : path.relative(process.cwd(), this.dbPath),
      },
      runtime: {
        activeServer: 'express-sqlite-monolith',
        rustScaffoldPath: 'apps/server',
        uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      },
      timestamp: new Date().toISOString(),
    };
  }

  public getMeta(): MetaInfo {
    const workspacesCount = (
      this.db.prepare('SELECT COUNT(*) as count FROM workspaces').get() as { count: number }
    ).count;
    const workItemsCount = (
      this.db.prepare('SELECT COUNT(*) as count FROM work_items').get() as { count: number }
    ).count;
    const unreadNotificationsCount = (
      this.db.prepare('SELECT COUNT(*) as count FROM notifications WHERE is_read = 0').get() as { count: number }
    ).count;

    return {
      product: 'CRAFT',
      tagline: 'MAKE WORK MOVE.',
      vision: 'One workspace. Humans and agents. One delivery system.',
      version: '0.1.0-world',
      architecture: 'Modular Monolith (SQLite Dev · PostgreSQL Ready)',
      destinationsCount: 9,
      desktopReady: 'Tauri 2 Compatible',
      databaseEngine: 'SQLite',
      workspacesCount,
      workItemsCount,
      unreadNotificationsCount,
    };
  }

  public listWorkspaces(): WorkspaceRecord[] {
    const rows = this.db
      .prepare('SELECT id, slug, name, motto, created_at FROM workspaces ORDER BY created_at ASC')
      .all() as Array<{ id: string; slug: string; name: string; motto: string; created_at: string }>;

    return rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      motto: r.motto,
      createdAt: r.created_at,
    }));
  }

  public listWorkItems(filters?: { workspaceId?: string; destinationSlug?: string }): WorkItemRecord[] {
    const clauses: string[] = [];
    const params: string[] = [];

    if (filters?.workspaceId) {
      clauses.push('workspace_id = ?');
      params.push(filters.workspaceId);
    }
    if (filters?.destinationSlug) {
      clauses.push('destination_slug = ?');
      params.push(filters.destinationSlug);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `SELECT id, workspace_id, destination_slug, title, kind, status, priority, assignee, created_at
         FROM work_items ${where} ORDER BY created_at DESC`
      )
      .all(...params) as Array<{
      id: string;
      workspace_id: string;
      destination_slug: string;
      title: string;
      kind: WorkItemRecord['kind'];
      status: WorkItemRecord['status'];
      priority: WorkItemRecord['priority'];
      assignee: string;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      destinationSlug: r.destination_slug,
      title: r.title,
      kind: r.kind,
      status: r.status,
      priority: r.priority,
      assignee: r.assignee,
      createdAt: r.created_at,
    }));
  }

  public createWorkItem(input: {
    workspaceId: string;
    destinationSlug: string;
    title: string;
    kind?: WorkItemRecord['kind'];
    priority?: WorkItemRecord['priority'];
    assignee?: string;
  }): WorkItemRecord {
    const cleanTitle = input.title.trim();
    if (!cleanTitle) {
      throw new Error('Title is required');
    }

    const id = `wi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const kind = input.kind ?? 'task';
    const priority = input.priority ?? 'normal';
    const assignee = (input.assignee?.trim() || 'Studio Crew');

    this.db
      .prepare(
        `INSERT INTO work_items (id, workspace_id, destination_slug, title, kind, status, priority, assignee, created_at)
         VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?)`
      )
      .run(id, input.workspaceId, input.destinationSlug, cleanTitle, kind, priority, assignee, now);

    return {
      id,
      workspaceId: input.workspaceId,
      destinationSlug: input.destinationSlug,
      title: cleanTitle,
      kind,
      status: 'open',
      priority,
      assignee,
      createdAt: now,
    };
  }

  public updateWorkItemStatus(id: string, status: WorkItemRecord['status']): WorkItemRecord | null {
    const valid: WorkItemRecord['status'][] = ['open', 'in_progress', 'done'];
    if (!valid.includes(status)) {
      throw new Error('Invalid status');
    }

    const res = this.db.prepare('UPDATE work_items SET status = ? WHERE id = ?').run(status, id);
    if (res.changes === 0) {
      return null;
    }

    const row = this.db
      .prepare(
        'SELECT id, workspace_id, destination_slug, title, kind, status, priority, assignee, created_at FROM work_items WHERE id = ?'
      )
      .get(id) as
      | {
          id: string;
          workspace_id: string;
          destination_slug: string;
          title: string;
          kind: WorkItemRecord['kind'];
          status: WorkItemRecord['status'];
          priority: WorkItemRecord['priority'];
          assignee: string;
          created_at: string;
        }
      | undefined;

    if (!row) return null;

    return {
      id: row.id,
      workspaceId: row.workspace_id,
      destinationSlug: row.destination_slug,
      title: row.title,
      kind: row.kind,
      status: row.status,
      priority: row.priority,
      assignee: row.assignee,
      createdAt: row.created_at,
    };
  }

  public listNotifications(workspaceId?: string): NotificationRecord[] {
    const rows = workspaceId
      ? (this.db
          .prepare(
            'SELECT id, workspace_id, destination_slug, title, body, is_read, created_at FROM notifications WHERE workspace_id = ? ORDER BY created_at DESC'
          )
          .all(workspaceId) as Array<{
          id: string;
          workspace_id: string;
          destination_slug: string;
          title: string;
          body: string;
          is_read: number;
          created_at: string;
        }>)
      : (this.db
          .prepare(
            'SELECT id, workspace_id, destination_slug, title, body, is_read, created_at FROM notifications ORDER BY created_at DESC'
          )
          .all() as Array<{
          id: string;
          workspace_id: string;
          destination_slug: string;
          title: string;
          body: string;
          is_read: number;
          created_at: string;
        }>);

    return rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      destinationSlug: r.destination_slug,
      title: r.title,
      body: r.body,
      isRead: r.is_read === 1,
      createdAt: r.created_at,
    }));
  }

  public markNotificationRead(id: string): boolean {
    const res = this.db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  public markAllNotificationsRead(workspaceId?: string): number {
    const res = workspaceId
      ? this.db.prepare('UPDATE notifications SET is_read = 1 WHERE workspace_id = ?').run(workspaceId)
      : this.db.prepare('UPDATE notifications SET is_read = 1').run();
    return Number(res.changes);
  }

  public close(): void {
    this.db.close();
  }
}
