import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { getWorldBySlug } from '@craft/kernel';
import {
  getAnyBellumWorldBySlug,
  getExpansionWorldBySlug,
  isValid99WorldSlug,
} from '@craft/kernel';
import {
  assertSafeIdentifier,
  coerceFieldValue,
  type AddonKernelRegistry,
} from '@craft/kernel';
import type { ModelDefinition, OrmRecord } from '@craft/kernel';

export interface OrmSearchOptions {
  workspaceId?: string;
  filters?: Record<string, string | number | boolean>;
  search?: string;
  limit?: number;
}

export class CraftOrmEngine {
  private db: DatabaseSync;
  private kernel: AddonKernelRegistry;

  constructor(db: DatabaseSync, kernel: AddonKernelRegistry) {
    this.db = db;
    this.kernel = kernel;
  }

  /**
   * Runs what it is given in a transaction.
   *
   * So a caller that has to write more than one thing writes it
   * together — and a thing that could not be written undoes the ones
   * that were.
   */
  public transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  public getModelOrThrow(modelName: string): ModelDefinition {
    const model = this.kernel.getModel(modelName);
    if (!model) {
      throw new Error(`Unknown ORM model: ${modelName}`);
    }
    return model;
  }

  /** Whether the workspace exposes the given model. */
  public hasModel(modelName: string): boolean {
    return this.kernel.getModel(modelName) !== undefined;
  }

  /**
   * Whether the records of a model belong to a workspace.
   *
   * A model that is not of a workspace is the workspace itself — and it
   * belongs to the server, and not to any device of it. So a device
   * cannot change it.
   */
  public isWorkspaceScoped(modelName: string): boolean {
    return this.kernel.getModel(modelName)?.workspaceScoped === true;
  }

  /**
   * The world a model belongs to.
   *
   * The world is the one the add-on that owns the model belongs to — and
   * the registry of the add-ons is where that is written down, so the two
   * planes cannot disagree about the world of a model.
   *
   * The name of the model is only a last resort — so a model that is not
   * registered still finds its world. The name was the only source
   * before, and it held "bellum." for a prefix — while the worlds that
   * are held by the server are named without it, so the world of the
   * model was never one of them.
   */
  public worldOfModel(modelName: string): string | undefined {
    const registered = this.kernel.getWorldSlugForModel(modelName);
    if (registered) return registered;
    if (modelName.startsWith('bellum.')) {
      return modelName.slice('bellum.'.length).replace(/_/g, '-');
    }
    return undefined;
  }

  private deserializeRow(model: ModelDefinition, row: Record<string, unknown>): OrmRecord {
    const out: OrmRecord = {
      id: String(row.id),
      created_at: String(row.created_at ?? ''),
      updated_at: String(row.updated_at ?? ''),
    };
    if (model.workspaceScoped && row.workspace_id !== undefined) {
      out.workspace_id = String(row.workspace_id);
    }
    for (const [col, def] of Object.entries(model.fields)) {
      const raw = row[col];
      if (def.type === 'boolean') {
        out[col] = raw === 1 || raw === true;
      } else if (def.type === 'integer') {
        out[col] = typeof raw === 'number' ? raw : Number(raw ?? 0);
      } else {
        out[col] = raw === null || raw === undefined ? '' : String(raw);
      }
    }
    return out;
  }

  private toSqlVal(val: string | number | boolean): SQLInputValue {
    if (typeof val === 'boolean') return val ? 1 : 0;
    return val;
  }

  /**
   * The workspace a record of a model that belongs to one is read for.
   *
   * A model that belongs to a workspace is only ever read for that
   * workspace. It used to be read for every workspace when the caller named
   * none, so a caller could read and change another tenant's rows.
   */
  private requiredWorkspaceId(
    modelName: string,
    model: { workspaceScoped: boolean },
    workspaceId?: string
  ): string {
    if (!model.workspaceScoped) return workspaceId ?? '';
    const trimmed = typeof workspaceId === 'string' ? workspaceId.trim() : '';
    if (!trimmed) {
      throw new Error(`Model "${modelName}" requires workspaceId.`);
    }
    return trimmed;
  }

  public search(modelName: string, opts: OrmSearchOptions = {}): OrmRecord[] {
    const model = this.getModelOrThrow(modelName);
    const table = assertSafeIdentifier(model.tableName, 'table');
    const where: string[] = [];
    const params: SQLInputValue[] = [];

    if (model.workspaceScoped) {
      // A model that belongs to a workspace is only ever searched for in
      // that workspace.
      where.push('"workspace_id" = ?');
      params.push(this.requiredWorkspaceId(modelName, model, opts.workspaceId));
    }

    // A record that was deleted is not read any more.
    //
    // The delete used to remove the row, so the tombstone the sync
    // protocol declares was written to a row that was already gone — it
    // never held a value, and a device that was offline never learned
    // that the record had been deleted.
    where.push('"sync_deleted_at" IS NULL');

    if (opts.filters) {
      for (const [col, val] of Object.entries(opts.filters)) {
        if (val === undefined || val === '') continue;

        // A column the model does not declare is a mistake in the request,
        // and it used to be dropped, so the answer held every record of the
        // model as if the filter had been applied.
        const definition = model.fields[col];
        if (!definition) {
          throw new Error(
            `Model "${modelName}" has no field "${col}", so it cannot be filtered by.`
          );
        }

        // The value is brought to the type the field declares, because a
        // filter of "true" has to find a boolean that is stored as one.
        const safeCol = assertSafeIdentifier(col, 'column');
        where.push(`"${safeCol}" = ?`);
        params.push(this.toSqlVal(coerceFieldValue(col, definition, val)));
      }
    }

    const q = opts.search?.trim().toLowerCase();
    if (q) {
      const searchableCols = Object.entries(model.fields)
        .filter(([, def]) => def.searchable || def.type === 'char' || def.type === 'text')
        .map(([col]) => assertSafeIdentifier(col, 'column'));
      if (searchableCols.length > 0) {
        where.push(`(${searchableCols.map((c) => `LOWER("${c}") LIKE ?`).join(' OR ')})`);
        for (let i = 0; i < searchableCols.length; i += 1) {
          params.push(`%${q}%`);
        }
      }
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const orderCol = model.orderBy ? assertSafeIdentifier(model.orderBy, 'column') : 'created_at';
    // The limit is a number.
    //
    // A number that is not a number used to pass the clamp — because
    // the clamp of a number that is not a number is a number that is not
    // a number — and it reached the database as the bound of the query.
    const asked = Number(opts.limit);
    const limitVal = Number.isFinite(asked) ? Math.min(Math.max(asked, 1), 500) : 200;
    params.push(limitVal);

    const rows = this.db
      .prepare(`SELECT * FROM "${table}" ${whereSql} ORDER BY "${orderCol}" DESC, rowid DESC LIMIT ?`)
      .all(...params) as Array<Record<string, unknown>>;

    return rows.map((r) => this.deserializeRow(model, r));
  }

  /**
   * How many records the model holds, and how many of them the answer
   * carries.
   *
   * The answer of a search is bounded — so a caller that asked for a
   * thousand records was handed two hundred of them, and nothing said
   * that there were eight hundred more.
   *
   * So the count is told apart — and the caller may say "there are more"
   * to the person, instead of showing a number that is smaller than the
   * truth and calling it the whole.
   */
  public searchPage(
    modelName: string,
    opts: OrmSearchOptions = {}
  ): { records: OrmRecord[]; total: number; limit: number; hasMore: boolean } {
    const records = this.search(modelName, opts);
    const total = this.count(
      modelName,
      opts.workspaceId,
      opts.filters as Record<string, string | number | boolean> | undefined
    );
    const asked = Number(opts.limit);
    const limit = Number.isFinite(asked) ? Math.min(Math.max(asked, 1), 500) : 200;
    return { records, total, limit, hasMore: records.length < total };
  }

  public read(modelName: string, id: string, workspaceId?: string): OrmRecord | null {
    const model = this.getModelOrThrow(modelName);
    const table = assertSafeIdentifier(model.tableName, 'table');
    if (model.workspaceScoped) {
      // The record is only read for the workspace it belongs to.
      const wsId = this.requiredWorkspaceId(modelName, model, workspaceId);
      const row = this.db
        .prepare(
          `SELECT * FROM "${table}"
           WHERE "id" = ? AND "workspace_id" = ? AND "sync_deleted_at" IS NULL`
        )
        .get(id, wsId) as Record<string, unknown> | undefined;
      return row ? this.deserializeRow(model, row) : null;
    }

    const row = this.db
      .prepare(`SELECT * FROM "${table}" WHERE "id" = ? AND "sync_deleted_at" IS NULL`)
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.deserializeRow(model, row) : null;
  }

  public create(
    modelName: string,
    payload: Record<string, unknown>,
    opts?: { id?: string; workspaceId?: string }
  ): OrmRecord {
    const model = this.getModelOrThrow(modelName);
    const table = assertSafeIdentifier(model.tableName, 'table');
    const clean = this.kernel.validatePayload(model, payload, 'create');
    const now = new Date().toISOString();
    const id =
      opts?.id?.trim() ||
      (typeof payload.id === 'string' && payload.id.trim()) ||
      `${model.tableName.slice(0, 4)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    const cols: string[] = ['"id"'];
    const vals: SQLInputValue[] = [id];

    if (model.workspaceScoped) {
      const wsId = opts?.workspaceId ?? (typeof payload.workspace_id === 'string' ? payload.workspace_id : '');
      if (!wsId) throw new Error(`Model "${modelName}" requires workspaceId.`);
      cols.push('"workspace_id"');
      vals.push(wsId);
    }

    for (const [col, val] of Object.entries(clean)) {
      cols.push(`"${assertSafeIdentifier(col, 'column')}"`);
      vals.push(this.toSqlVal(val));
    }
    cols.push('"created_at"', '"updated_at"');
    vals.push(now, now);

    const placeholders = cols.map(() => '?').join(', ');
    this.db.prepare(`INSERT INTO "${table}" (${cols.join(', ')}) VALUES (${placeholders})`).run(...vals);

    // The record that was written is read back for the workspace it
    // belongs to.
    return this.read(modelName, id, opts?.workspaceId)!;
  }

  public write(
    modelName: string,
    id: string,
    payload: Record<string, unknown>,
    workspaceId?: string
  ): OrmRecord | null {
    const model = this.getModelOrThrow(modelName);
    const existing = this.read(modelName, id, workspaceId);
    if (!existing) {
      // A record that was deleted and is written again comes back.
      //
      // The delete is a mark and not a removal, so a write that comes
      // later has to clear the mark — otherwise the record would stay
      // gone forever and the write would be reported as a change to a
      // record that does not exist.
      const revived = this.revive(modelName, id, workspaceId);
      if (!revived) return null;

      // The record is held again, and the write is applied to it.
      const table = this.tableOf(modelName);
      const clean = this.kernel.validatePayload(model, payload, 'write');
      const entries = Object.entries(clean);
      if (entries.length > 0) {
        const sets: string[] = [];
        const params: SQLInputValue[] = [];
        for (const [col, val] of entries) {
          sets.push(`"${assertSafeIdentifier(col, 'column')}" = ?`);
          params.push(this.toSqlVal(val));
        }
        sets.push('"updated_at" = ?');
        params.push(new Date().toISOString());
        params.push(id);
        const scope = model.workspaceScoped ? ' AND "workspace_id" = ?' : '';
        if (model.workspaceScoped) {
          params.push(this.requiredWorkspaceId(modelName, model, workspaceId));
        }
        this.db
          .prepare(`UPDATE "${table}" SET ${sets.join(', ')} WHERE "id" = ?${scope}`)
          .run(...params);
      }
      return this.read(modelName, id, workspaceId);
    }

    const clean = this.kernel.validatePayload(model, payload, 'write');
    const entries = Object.entries(clean);
    if (entries.length === 0) return existing;

    const table = assertSafeIdentifier(model.tableName, 'table');
    const sets: string[] = [];
    const params: SQLInputValue[] = [];

    for (const [col, val] of entries) {
      sets.push(`"${assertSafeIdentifier(col, 'column')}" = ?`);
      params.push(this.toSqlVal(val));
    }
    sets.push('"updated_at" = ?');
    params.push(new Date().toISOString());
    params.push(id);

    const wsClause = model.workspaceScoped && workspaceId ? ' AND "workspace_id" = ?' : '';
    if (wsClause) params.push(workspaceId!);

    this.db.prepare(`UPDATE "${table}" SET ${sets.join(', ')} WHERE "id" = ?${wsClause}`).run(...params);
    return this.read(modelName, id, workspaceId);
  }

  /**
   * Removes a record.
   *
   * The record is not removed: it is marked as deleted, and the mark stays
   * so a device that was offline learns that the record is gone.
   *
   * The row used to be removed, so the tombstone the sync protocol
   * declares was written to a row that was already gone — it never held a
   * value, and a device that was offline never learned that the record had
   * been deleted.
   */
  /**
   * Brings a record that was deleted back.
   *
   * The delete is a mark and not a removal, so a write that comes after it
   * clears the mark and the record is held again.
   */
  private revive(
    modelName: string,
    id: string,
    workspaceId?: string
  ): OrmRecord | null {
    const model = this.getModelOrThrow(modelName);
    const table = assertSafeIdentifier(model.tableName, 'table');
    const scope = model.workspaceScoped ? ' AND "workspace_id" = ?' : '';
    const params: SQLInputValue[] = [id];
    if (model.workspaceScoped) {
      params.push(this.requiredWorkspaceId(modelName, model, workspaceId));
    }
    const row = this.db
      .prepare(`SELECT "sync_deleted_at" FROM "${table}" WHERE "id" = ?${scope}`)
      .get(...params) as { sync_deleted_at: string | null } | undefined;
    if (!row?.sync_deleted_at) return null;

    this.db
      .prepare(
        `UPDATE "${table}" SET "sync_deleted_at" = NULL, "updated_at" = ? WHERE "id" = ?${scope}`
      )
      .run(new Date().toISOString(), ...params);
    return this.read(modelName, id, workspaceId);
  }

  /**
   * The table of a model, as the statements of the engine name it.
   */
  private tableOf(modelName: string): string {
    return assertSafeIdentifier(this.getModelOrThrow(modelName).tableName, 'table');
  }

  public unlink(modelName: string, id: string, workspaceId?: string): boolean {
    const model = this.getModelOrThrow(modelName);
    const table = assertSafeIdentifier(model.tableName, 'table');
    const deletedAt = new Date().toISOString();

    if (model.workspaceScoped) {
      // The record is only removed from the workspace it belongs to.
      const wsId = this.requiredWorkspaceId(modelName, model, workspaceId);
      const result = this.db
        .prepare(
          `UPDATE "${table}"
           SET "sync_deleted_at" = ?, "updated_at" = ?
           WHERE "id" = ? AND "workspace_id" = ? AND "sync_deleted_at" IS NULL`
        )
        .run(deletedAt, deletedAt, id, wsId);
      return Number(result.changes) > 0;
    }

    const result = this.db
      .prepare(
        `UPDATE "${table}"
         SET "sync_deleted_at" = ?, "updated_at" = ?
         WHERE "id" = ? AND "sync_deleted_at" IS NULL`
      )
      .run(deletedAt, deletedAt, id);
    return Number(result.changes) > 0;
  }

  /**
   * Whether a record was deleted.
   *
   * A record that was deleted is still in the table — the mark is what
   * says so — so this is the only way to tell.
   */
  public isDeleted(modelName: string, id: string, workspaceId?: string): boolean {
    const model = this.getModelOrThrow(modelName);
    const table = assertSafeIdentifier(model.tableName, 'table');
    const scope = model.workspaceScoped
      ? ' AND "workspace_id" = ?'
      : '';
    const params: SQLInputValue[] = [id];
    if (model.workspaceScoped) {
      params.push(this.requiredWorkspaceId(modelName, model, workspaceId));
    }
    const row = this.db
      .prepare(
        `SELECT "sync_deleted_at" FROM "${table}" WHERE "id" = ?${scope}`
      )
      .get(...params) as { sync_deleted_at: string | null } | undefined;
    return Boolean(row?.sync_deleted_at);
  }

  public count(
    modelName: string,
    workspaceId?: string,
    filters?: Record<string, string | number | boolean>
  ): number {
    const model = this.getModelOrThrow(modelName);
    const table = assertSafeIdentifier(model.tableName, 'table');
    const where: string[] = [];
    const params: SQLInputValue[] = [];

    if (model.workspaceScoped) {
      // The count is of the workspace the caller named, and of no other.
      const wsId = this.requiredWorkspaceId(modelName, model, workspaceId);
      where.push('"workspace_id" = ?');
      params.push(wsId);
    }

    // A record that was deleted is not counted.
    where.push('"sync_deleted_at" IS NULL');

    // And the filters of the caller are the filters of the count.
    //
    // The count used to be of every record of the model — so a count of
    // the records that meet a condition was made by reading every
    // record and counting the ones that met it. And the reading is
    // bounded — so the count stopped at the bound, and reported a number
    // that was smaller than the truth.
    for (const [column, value] of Object.entries(filters ?? {})) {
      if (value === undefined || value === '') continue;
      const safe = assertSafeIdentifier(column, 'column');
      where.push(`"${safe}" = ?`);
      params.push(this.toSqlVal(value));
    }

    const row = this.db
      .prepare(`SELECT COUNT(*) as c FROM "${table}" WHERE ${where.join(' AND ')}`)
      .get(...params) as { c: number };
    return row.c;
  }

  /** Executes declarative Add-On model actions (with atomic cross-world Nexus side effects) */
  /**
   * Carries out an action on a record, and the event that records it.
   *
   * The two are written together.
   *
   * They used to be written one after the other — so an event that could
   * not be written left the record changed and the caller told the action
   * had failed. So the caller tried it again, and the record moved twice:
   * a stage that was advanced went two stages on, and a stage that was
   * closed was closed again.
   *
   * So the action and the event are written in a transaction, and the
   * action is undone with the event when the event cannot be written.
   */
  public executeAction(
    modelName: string,
    id: string,
    action: string,
    params: Record<string, unknown> = {},
    workspaceId?: string
  ): { record: OrmRecord; nexusEvent?: OrmRecord; notification?: OrmRecord } | null {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = this.executeActionInner(modelName, id, action, params, workspaceId);
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      // The action is undone with the event — so a record that was never
      // changed is never reported as changed.
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private executeActionInner(
    modelName: string,
    id: string,
    action: string,
    params: Record<string, unknown> = {},
    workspaceId?: string
  ): { record: OrmRecord; nexusEvent?: OrmRecord; notification?: OrmRecord } | null {
    const existing = this.read(modelName, id, workspaceId);
    if (!existing) return null;
    const wsId = workspaceId ?? existing.workspace_id ?? 'ws-studio-zero';

    if (modelName === 'craft.work_item' && action === 'cycle_status') {
      const next =
        existing.status === 'open'
          ? 'in_progress'
          : existing.status === 'in_progress'
            ? 'done'
            : 'open';
      const updated = this.write(modelName, id, { status: next }, wsId)!;
      return { record: updated };
    }

    if (modelName === 'craft.work_item' && (action === 'handoff' || action === 'dispatch_freight')) {
      const targetWorld =
        action === 'dispatch_freight' ? 'supply-yard' : String(params.toWorldSlug ?? '').trim();
      if (!isValid99WorldSlug(targetWorld)) {
        throw new Error(`Invalid handoff destination world: ${targetWorld}`);
      }
      const fromSlug = String(existing.destination_slug);
      const fromMeta = getAnyBellumWorldBySlug(fromSlug) ?? getWorldBySlug(fromSlug);
      const toMeta = getAnyBellumWorldBySlug(targetWorld) ?? getWorldBySlug(targetWorld);
      const note = typeof params.note === 'string' && params.note.trim() ? ` — ${params.note.trim()}` : '';
      const workflowCode =
        typeof params.workflowCode === 'string' && params.workflowCode.trim()
          ? params.workflowCode.trim().toUpperCase().slice(0, 4)
          : action === 'dispatch_freight'
            ? 'B'
            : 'A';

      const updated = this.write(
        modelName,
        id,
        { destination_slug: targetWorld, status: 'in_progress' },
        wsId
      )!;
      const nexusEvent = this.create(
        'craft.nexus_event',
        {
          from_world_slug: fromSlug,
          to_world_slug: targetWorld,
          workflow_code: workflowCode,
          event_type: action === 'dispatch_freight' ? 'freight.dispatched' : 'work_item.handoff',
          summary: `Handed off "${existing.title}" from ${fromMeta?.name ?? fromSlug} → ${toMeta?.name ?? targetWorld}${note}`,
        },
        { workspaceId: wsId }
      );
      const notification = this.create(
        'craft.notification',
        {
          destination_slug: targetWorld,
          title: `Handoff received in ${toMeta?.name ?? targetWorld}`,
          body: `"${existing.title}" arrived from ${fromMeta?.name ?? fromSlug}${note}.`,
          is_read: false,
        },
        { workspaceId: wsId }
      );
      return { record: updated, nexusEvent, notification };
    }

    if (modelName === 'harbor.sku' && action === 'restock') {
      const delta = typeof params.amount === 'number' && Number.isInteger(params.amount) ? params.amount : 25;
      const nextStock = Math.max(0, Number(existing.stock ?? 0) + delta);
      const nextStatus = nextStock < 20 ? 'Low Stock' : 'Live';
      const updated = this.write(modelName, id, { stock: nextStock, status: nextStatus }, wsId)!;
      const nexusEvent = this.create(
        'craft.nexus_event',
        {
          from_world_slug: 'commerce-harbor',
          to_world_slug: 'supply-yard',
          workflow_code: 'B',
          event_type: 'inventory.restocked',
          summary: `Restocked ${existing.sku} (${existing.name}) by +${delta} → ${nextStock} units`,
        },
        { workspaceId: wsId }
      );
      return { record: updated, nexusEvent };
    }

    if (modelName === 'harbor.channel' && action === 'toggle_online') {
      const nextOnline = !existing.online;
      const updated = this.write(modelName, id, { online: nextOnline }, wsId)!;
      const nexusEvent = this.create(
        'craft.nexus_event',
        {
          from_world_slug: 'commerce-harbor',
          to_world_slug: 'observatory',
          workflow_code: 'B',
          event_type: nextOnline ? 'channel.resumed' : 'channel.paused',
          summary: `Storefront "${existing.name}" switched ${nextOnline ? 'ONLINE' : 'PAUSED'}`,
        },
        { workspaceId: wsId }
      );
      return { record: updated, nexusEvent };
    }

    if (modelName === 'crew.approval' && action === 'toggle_approve') {
      const nextApproved = !existing.approved;
      const updated = this.write(modelName, id, { approved: nextApproved }, wsId)!;
      const nexusEvent = this.create(
        'craft.nexus_event',
        {
          from_world_slug: 'crew-district',
          to_world_slug: 'guardian-citadel',
          workflow_code: 'F',
          event_type: nextApproved ? 'approval.granted' : 'approval.revoked',
          summary: `${existing.agent}: "${existing.request}" ${nextApproved ? 'APPROVED' : 'REVOKED'}`,
        },
        { workspaceId: wsId }
      );
      return { record: updated, nexusEvent };
    }

    if (modelName === 'signal.route' && action === 'toggle_route') {
      const nextEnabled = !existing.enabled;
      const updated = this.write(modelName, id, { enabled: nextEnabled }, wsId)!;
      return { record: updated };
    }

    if (modelName === 'craft.notification' && action === 'mark_read') {
      const updated = this.write(modelName, id, { is_read: true }, wsId)!;
      return { record: updated };
    }

    // Generic declarative Add-On actions so every one of the 27 Worlds works live in SQLite
    const model = this.getModelOrThrow(modelName);
    const ownerAddon = this.kernel
      .listAddons()
      .find((a) => a.models?.some((m) => m.name === modelName));
    const fromWorld = ownerAddon?.worldSlug ?? 'headquarters';
    const expMeta = getExpansionWorldBySlug(fromWorld);
    const toWorld =
      expMeta?.neighborSlugs[0] ??
      expMeta?.parentWorldSlug ??
      getWorldBySlug(fromWorld)?.neighborRelationships[0] ??
      'mission-yard';
    const recLabel = String(existing[model.recName] ?? existing.id);

    if (action === 'advance_stage') {
      const entry = Object.entries(model.fields).find(
        ([k, def]) =>
          def.type === 'selection' &&
          (def.options?.length ?? 0) > 1 &&
          (k === 'stage' || k === 'status' || k === 'phase' || k === 'pipeline')
      ) ?? Object.entries(model.fields).find(([, def]) => def.type === 'selection' && (def.options?.length ?? 0) > 1);
      if (entry) {
        const [fieldKey, def] = entry;
        const opts = def.options ?? [];
        const currentIdx = opts.findIndex((o) => o.value === String(existing[fieldKey] ?? ''));
        const nextVal = opts[(currentIdx + 1) % opts.length].value;
        const updated = this.write(modelName, id, { [fieldKey]: nextVal }, wsId)!;
        const nexusEvent = this.create(
          'craft.nexus_event',
          {
            from_world_slug: fromWorld,
            to_world_slug: toWorld,
            workflow_code: 'A',
            event_type: `${modelName}.stage_advanced`,
            summary: `${recLabel} moved to ${nextVal}`,
          },
          { workspaceId: wsId }
        );
        return { record: updated, nexusEvent };
      }
    }

    if (action === 'toggle_flag') {
      const entry = Object.entries(model.fields).find(([, def]) => def.type === 'boolean');
      if (entry) {
        const [fieldKey] = entry;
        const nextBool = !existing[fieldKey];
        const updated = this.write(modelName, id, { [fieldKey]: nextBool }, wsId)!;
        const nexusEvent = this.create(
          'craft.nexus_event',
          {
            from_world_slug: fromWorld,
            to_world_slug: toWorld,
            workflow_code: 'F',
            event_type: `${modelName}.toggled`,
            summary: `${recLabel} switched ${nextBool ? 'ACTIVE' : 'PAUSED'}`,
          },
          { workspaceId: wsId }
        );
        return { record: updated, nexusEvent };
      }
    }

    if (action === 'bump_metric') {
      const entry = Object.entries(model.fields).find(([, def]) => def.type === 'integer');
      if (entry) {
        const [fieldKey] = entry;
        // The step is the one the caller asked for.
        //
        // It was the one of the field — so a caller that asked for a
        // bump of five got a bump of one, or a bump of twenty-five when
        // the field was a stock. And the Rust engine answered the value
        // the caller asked for — so the same action moved the record by
        // two different amounts depending on which plane answered it.
        const asked = Number(params.by);
        const step = Number.isFinite(asked) && Number.isInteger(asked) ? asked : 1;
        const nextVal = Number(existing[fieldKey] ?? 0) + step;
        const patch: Record<string, unknown> = { [fieldKey]: nextVal };
        if (model.fields.status && String(existing.status) === 'Low Stock' && nextVal >= 20) {
          patch.status = 'Stocked';
        }
        const updated = this.write(modelName, id, patch, wsId)!;
        const nexusEvent = this.create(
          'craft.nexus_event',
          {
            from_world_slug: fromWorld,
            to_world_slug: toWorld,
            workflow_code: 'I',
            event_type: `${modelName}.metric_updated`,
            summary: `${recLabel} ${model.fields[fieldKey]?.label ?? fieldKey} updated to ${nextVal}`,
          },
          { workspaceId: wsId }
        );
        return { record: updated, nexusEvent };
      }
    }

    if (action === 'mark_resolved') {
      const entry = Object.entries(model.fields).find(
        ([k, def]) =>
          def.type === 'selection' &&
          (def.options?.length ?? 0) > 0 &&
          (k === 'status' || k === 'state' || k === 'stage')
      );
      if (entry) {
        const [fieldKey, def] = entry;
        const opts = def.options ?? [];
        const finalVal = opts[opts.length - 1].value;
        const updated = this.write(modelName, id, { [fieldKey]: finalVal }, wsId)!;
        const nexusEvent = this.create(
          'craft.nexus_event',
          {
            from_world_slug: fromWorld,
            to_world_slug: toWorld,
            workflow_code: 'C',
            event_type: `${modelName}.completed`,
            summary: `${recLabel} marked ${finalVal}`,
          },
          { workspaceId: wsId }
        );
        return { record: updated, nexusEvent };
      }
    }

    throw new Error(`Action "${action}" is not supported on model "${modelName}".`);
  }

  /** Idempotently seeds every registered Add-On when its target model table is empty */
  public seedAll(): void {
    const batchesByModel = new Map<
      string,
      Array<{ workspaceId: string; records: ReadonlyArray<Record<string, string | number | boolean>> }>
    >();

    for (const addon of this.kernel.listAddons()) {
      for (const batch of addon.seeds ?? []) {
        const list = batchesByModel.get(batch.model) ?? [];
        list.push({ workspaceId: batch.workspaceId, records: batch.records });
        batchesByModel.set(batch.model, list);
      }
    }

    for (const [modelName, batches] of batchesByModel.entries()) {
      const model = this.kernel.getModel(modelName);

      // The seed is counted **per batch**, in the workspace it is seeded
      // into.
      //
      // It used to be counted once for the model, in the first batch's
      // workspace, so a model whose first batch was already there was
      // seeded again in the second one — and the insert of a record that
      // was already there stopped the server from starting at all.
      for (const batch of batches) {
        const alreadySeeded = model?.workspaceScoped
          ? Boolean(batch.workspaceId) &&
            this.count(modelName, batch.workspaceId) > 0
          : this.count(modelName) > 0;
        if (alreadySeeded) continue;

        for (const rec of batch.records) {
          // A seed that is already there is not an error.
          //
          // The seed of a workspace runs on every start, so a record that
          // a person changed must survive it. The insert ignored the
          // record that was already there, and the server stopped.
          this.seedRecord(modelName, rec, {
            id: typeof rec.id === 'string' ? rec.id : undefined,
            workspaceId: batch.workspaceId || undefined,
          });
        }
      }
    }
  }

  /**
   * Writes one record of a seed.
   *
   * A record that is already there is left alone, so a seed that runs on
   * every start never overwrites what a person changed, and never stops
   * the server from starting.
   */
  private seedRecord(
    modelName: string,
    record: Record<string, string | number | boolean>,
    opts: { id?: string; workspaceId?: string }
  ): void {
    const model = this.getModelOrThrow(modelName);
    const table = assertSafeIdentifier(model.tableName, 'table');
    const id = opts.id ?? String(record.id ?? '');
    const workspaceId = opts.workspaceId;

    // The record is looked for first.
    const existing = this.read(modelName, id, workspaceId);
    if (existing) return;

    try {
      this.create(modelName, record, { id: opts.id, workspaceId });
    } catch {
      // A seed that cannot be written is skipped, so it never stops the
      // server from starting. The tables it needs are created before the
      // seeds are written, so this only happens when a record of the seed
      // does not fit the model.
      void table;
    }
  }
}
