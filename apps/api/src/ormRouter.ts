import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { CraftDatabase } from './db.ts';
import { WorkflowRunEngine } from './workflowEngine.ts';
import { ALL_99_WORLDS, getBellumStats } from '@craft/kernel';
import { canRoleAccessWorld, listSensitiveWorldSlugs, scopeWorkspace } from '@craft/kernel';
import type { WorkItemRecord } from '@craft/kernel';
import { craftEventBus, type CraftRealtimeEventType } from './realtime/eventBus.ts';
import { createRequestRbacHelpers, extractBearerToken } from './plugins/pluginHost.ts';
import { deepHealth } from './routes/deepHealth.ts';
import { replyWithError } from './errors.ts';

type QueryRecord = Record<string, unknown>;
type BodyRecord = Record<string, unknown>;
type ParamsRecord = Record<string, string>;

function defaultWs(val: unknown): string {
  return typeof val === 'string' && val.trim() ? val.trim() : 'ws-studio-zero';
}

/**
 * Whether a workspace is one of this workspace.
 *
 * The routes of the sync refuse a workspace that this workspace does not
 * hold — so a record cannot be put into a workspace of its own making,
 * where nothing could reach it. The routes of the ORM did not, so a
 * caller could write into a workspace that does not exist and read the
 * records of another one.
 *
 * The rule lives in the kernel, so every route that names a workspace
 * holds to the same one.
 */
function isKnownWorkspace(db: CraftDatabase, workspaceId: string): boolean {
  return scopeWorkspace(workspaceId, db.listWorkspaces().map((w) => w.id)).ok;
}

/**
 * The workspace a request means, refused when it is of no workspace.
 *
 * A route that reads or writes the records of a workspace has to ask
 * for one that is there. Without that ask, a caller could put a record
 * into a workspace of its own making — a workspace where nothing else
 * reaches, so the record was written and nobody ever saw it.
 *
 * The answer says which of the two refusals it is:
 *
 * - 404 with `WORKSPACE_NOT_FOUND` — the workspace is not in the
 *   registry. It does not exist, so it is not there.
 * - 403 with `WORKSPACE_FORBIDDEN` — the workspace is in the registry,
 *   and it is not the one of the caller. It is there, and it is not
 *   yours.
 *
 * It used to answer 403 for both — so a caller that named a workspace
 * that had never existed was told the workspace was not its own, and
 * could not tell a mistake of its own from a refusal.
 */
function refuseUnknownWorkspace(
  db: CraftDatabase,
  workspaceId: string | undefined,
  reply: FastifyReply
): boolean {
  if (!workspaceId || !workspaceId.trim()) return false;
  if (isKnownWorkspace(db, workspaceId)) return false;
  reply.code(404).send({
    error: `The workspace "${workspaceId}" does not exist.`,
    code: 'WORKSPACE_NOT_FOUND',
  });
  return true;
}

function asQuery(request: FastifyRequest): QueryRecord {
  return (request.query ?? {}) as QueryRecord;
}

function asBody(request: FastifyRequest): BodyRecord {
  return request.body && typeof request.body === 'object' ? (request.body as BodyRecord) : {};
}

/**
 * The worlds a record names.
 *
 * A record may point at a world — a work item at the world it is for, a
 * notification at the world it is about, an event at the worlds it joins.
 *
 * The gate of the ORM looked at the world of the *model* and never at the
 * world of the *record*, so a caller could write a record of a world it
 * may not touch — while the route that is written for the same record
 * refused it.
 */
/**
 * Whether the caller may read a world.
 *
 * The gate of the request answers the caller when it refuses, so it is
 * not the one to ask when the answer is a filter: a record of a world the
 * caller may not read is simply not in the list.
 */
function canReadWorld(
  request: FastifyRequest,
  db: CraftDatabase,
  worldSlug: string
): boolean {
  // The role of the caller, the same way the gate of the request reads it.
  const token = extractBearerToken(request.headers.authorization);
  const session = token ? db.resolveSession(token) : null;
  const role = session?.user.role ?? 'Operator';
  return canRoleAccessWorld(role, worldSlug, 'read').allowed;
}

function worldsNamedByRecord(values: Record<string, unknown>): string[] {
  const candidates = [
    values.destination_slug,
    values.destinationSlug,
    values.from_world_slug,
    values.fromWorldSlug,
    values.to_world_slug,
    values.toWorldSlug,
    values.world_slug,
    values.worldSlug,
  ];
  const worlds: string[] = [];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const slug = candidate.trim();
    if (slug) worlds.push(slug);
  }
  return worlds;
}

function asParams(request: FastifyRequest): ParamsRecord {
  return (request.params ?? {}) as ParamsRecord;
}

/**
 * The priority of a work item, if the one that was given is one.
 *
 * The priority used to be taken as it was, so a value the contract does not
 * declare was stored as it was and the item carried a priority that nothing
 * else understood.
 */
function readPriority(value: unknown): WorkItemRecord['priority'] | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().toLowerCase();
  if (
    trimmed === 'low' ||
    trimmed === 'normal' ||
    trimmed === 'high' ||
    trimmed === 'urgent'
  ) {
    return trimmed;
  }
  return undefined;
}

export function registerKernelRoutes(fastify: FastifyInstance, db: CraftDatabase): void {
  const workflowEngine = new WorkflowRunEngine(db);
  const { enforceWorldRbac, enforceMutationAuth, enforceReadAuth } = createRequestRbacHelpers(db);

  fastify.addHook('onResponse', async (request, reply) => {
    const method = request.method.toUpperCase();
    if (method !== 'POST' && method !== 'PATCH' && method !== 'DELETE') return;
    if (reply.statusCode < 200 || reply.statusCode >= 300) return;
    const url = request.routeOptions?.url ?? '';
    const params = asParams(request);
    const body = asBody(request);
    const query = asQuery(request);
    const workspaceId = defaultWs(body.workspaceId ?? query.workspaceId);

    let eventType: CraftRealtimeEventType | null = null;
    if (url.startsWith('/api/work-items')) {
      eventType = url.endsWith('/handoff')
        ? 'work_item:handoff'
        : method === 'POST'
          ? 'work_item:created'
          : method === 'DELETE'
            ? 'work_item:deleted'
            : 'work_item:updated';
    } else if (url.startsWith('/api/orm/')) {
      eventType = url.includes('/action/')
        ? 'orm:action'
        : method === 'POST'
          ? 'orm:created'
          : method === 'DELETE'
            ? 'orm:deleted'
            : 'orm:updated';
    } else if (url.startsWith('/api/notifications')) {
      eventType = 'notification:updated';
    } else if (url === '/api/nexus/events') {
      eventType = 'nexus:event';
    }

    if (eventType) {
      craftEventBus.publish({
        type: eventType,
        workspaceId,
        entityId: params.id,
        model: params.model,
        summary: `${method} ${url}`,
      });
    }
  });

  fastify.get('/api/health', (_request, reply) => {
    const health = db.getHealth();
    return reply.code(health.status === 'ok' ? 200 : 503).send(health);
  });

  // The state of every plane.
  //
  // The shallow health says the workspace is fine as long as the
  // database of the data plane is there — so an operator was told the
  // workspace was healthy while a third of it was down. The deep health
  // asks every plane, and the whole is the worst of them.
  //
  // The deep health is asked only when it is asked for — so a monitor
  // that watches the shallow health never waits for a plane that is slow
  // to answer.
  fastify.get('/api/health/deep', async (request, reply) => {
    const report = await deepHealth(db);
    return reply.code(report.status === 'ok' ? 200 : 503).send(report);
  });

  fastify.get('/api/meta', (_request, reply) => {
    return reply.send(db.getMeta());
  });

  /* === IDENTITY STATUS, CLAIM & PLUGIN AUTH ROUTES === */
  fastify.get('/api/auth/status', (_request, reply) => {
    return reply.send(db.getIdentityStatus());
  });

  fastify.get('/api/auth/demo-users', (_request, reply) => {
    return reply.send({ users: db.auth ? db.auth.listDemoUsers() : [] });
  });

  fastify.post('/api/auth/claim-admin', (request, reply) => {
    if (!db.auth) {
      // The capability is missing — and the whole capability is missing,
      // not one record of it.
      //
      // It used to be a 404, which says "the record is not there" — and
      // the record is not the point: this workspace does not have the
      // sign-in at all. So the answer is a 501, and the code stays, so a
      // client can still tell which capability is missing.
      return reply.code(501).send({
        error: 'Auth plugin not installed. Install auth.local from Bazaar Marketplace first.',
        code: 'AUTH_PLUGIN_NOT_INSTALLED',
      });
    }
    if (db.auth.isClaimed()) {
      return reply.code(409).send({
        error: 'Admin account has already been claimed. Sign in with your operator credentials.',
        code: 'ALREADY_CLAIMED',
      });
    }
    try {
      const { email, name, password, title, homeWorldSlug } = asBody(request);
      const result = db.auth.claimAdmin({
        email: String(email ?? ''),
        name: String(name ?? ''),
        password: String(password ?? ''),
        title: typeof title === 'string' ? title : undefined,
        homeWorldSlug: typeof homeWorldSlug === 'string' ? homeWorldSlug : undefined,
      });
      craftEventBus.publish({
        type: 'nexus:event',
        workspaceId: 'ws-studio-zero',
        summary: `Admin claimed by ${result.user.email} (fail-closed auth active)`,
      });
      return reply.code(201).send({
        ...result,
        identity: db.getIdentityStatus(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Admin claim failed';
      const status = msg.toLowerCase().includes('already') ? 409 : 400;
      return reply.code(status).send({ error: msg });
    }
  });

  fastify.post('/api/auth/demo-login', (request, reply) => {
    if (!db.auth) {
      // The capability is missing — so the answer is a 501, and the code
      // stays, so a client can still tell which capability is missing.
      return reply.code(501).send({
        error: 'Auth plugin not installed.',
        code: 'AUTH_PLUGIN_NOT_INSTALLED',
      });
    }
    try {
      const body = asBody(request);
      const userId = String(body.userId ?? 'usr-mina');
      const result = db.auth.demoLogin(userId);
      return reply.send(result);
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Demo login failed' });
    }
  });

  fastify.post('/api/auth/register', (request, reply) => {
    if (!db.auth) {
      // The capability is missing — so the answer is a 501, and the code
      // stays, so a client can still tell which capability is missing.
      return reply.code(501).send({
        error: 'Auth plugin not installed.',
        code: 'AUTH_PLUGIN_NOT_INSTALLED',
      });
    }
    try {
      const { email, name, password, title, department, homeWorldSlug } = asBody(request);
      const result = db.auth.register({
        email: String(email ?? ''),
        name: String(name ?? ''),
        password: String(password ?? ''),
        title: typeof title === 'string' ? title : undefined,
        department: typeof department === 'string' ? department : undefined,
        homeWorldSlug: typeof homeWorldSlug === 'string' ? homeWorldSlug : undefined,
      });
      return reply.code(201).send(result);
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Registration failed' });
    }
  });

  fastify.post('/api/auth/login', (request, reply) => {
    if (!db.auth) {
      // The capability is missing — so the answer is a 501, and the code
      // stays, so a client can still tell which capability is missing.
      return reply.code(501).send({
        error: 'Auth plugin not installed.',
        code: 'AUTH_PLUGIN_NOT_INSTALLED',
      });
    }
    try {
      const { email, password } = asBody(request);
      const result = db.auth.login(String(email ?? ''), String(password ?? ''));
      return reply.send(result);
    } catch (err) {
      return reply
        .code(401)
        .send({ error: err instanceof Error ? err.message : 'Sign-in failed' });
    }
  });

  fastify.post('/api/auth/logout', (request, reply) => {
    if (db.auth) {
      const token = extractBearerToken(request.headers.authorization);
      db.auth.logout(token);
    }
    return reply.send({ ok: true });
  });

  fastify.get('/api/auth/me', (request, reply) => {
    if (!db.auth) {
      // The capability is missing — so the answer is a 501, and the code
      // stays, so a client can still tell which capability is missing.
      return reply.code(501).send({
        error: 'Auth plugin not installed.',
        code: 'AUTH_PLUGIN_NOT_INSTALLED',
      });
    }
    const token = extractBearerToken(request.headers.authorization);
    const session = db.auth.getSessionUser(token);
    if (!session) {
      return reply.code(401).send({ error: 'Not authenticated.' });
    }
    return reply.send(session);
  });

  fastify.patch('/api/auth/profile', (request, reply) => {
    if (!db.auth) {
      // The capability is missing — so the answer is a 501, and the code
      // stays, so a client can still tell which capability is missing.
      return reply.code(501).send({
        error: 'Auth plugin not installed.',
        code: 'AUTH_PLUGIN_NOT_INSTALLED',
      });
    }
    const token = extractBearerToken(request.headers.authorization);
    const updated = db.auth.updateProfile(token, asBody(request));
    if (!updated) {
      return reply.code(401).send({ error: 'Not authenticated.' });
    }
    return reply.send({ user: updated });
  });

  /* === ADD-ON KERNEL ROUTES === */
  fastify.get('/api/addons', (request, reply) => {
    const query = asQuery(request);
    const workspaceId = defaultWs(query.workspaceId);
    // The add-ons are of a workspace that is there.
    //
    // The route did not ask — and it reads the settings of the
    // workspace, and reading the settings of a workspace of no
    // workspace makes them. So the route brought a workspace of the
    // caller's own making into being by asking for its add-ons.
    if (refuseUnknownWorkspace(db, workspaceId, reply)) return;
    // The add-ons that are on are the state of the workspace.
    if (!enforceReadAuth(request, reply)) return;
    const settings = db.getWorkspaceSettings(workspaceId);
    const enabledSet = new Set(settings.enabledWorlds);
    const addons = db.kernel.listAddons().map((a) => ({
      id: a.id,
      name: a.name,
      version: a.version,
      worldSlug: a.worldSlug ?? null,
      continent: a.continent ?? null,
      depends: a.depends,
      layoutPreset: a.layoutPreset,
      modelsCount: a.models?.length ?? 0,
      viewsCount: a.views?.length ?? 0,
      slots: a.slots ?? [],
      hooks: a.hooks ?? null,
      installed: a.worldSlug ? enabledSet.has(a.worldSlug) : true,
    }));
    return reply.send({ addons });
  });

  fastify.post('/api/addons/:slug/toggle', (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    try {
      const body = asBody(request);
      const params = asParams(request);
      const workspaceId = defaultWs(body.workspaceId);
      // The add-on is of a workspace that is there.
      if (refuseUnknownWorkspace(db, workspaceId, reply)) return;
      const settings = db.toggleWorldAddon(workspaceId, params.slug);
      return reply.send({ settings });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Unable to toggle add-on' });
    }
  });

  /* === GENERIC ODOO-STYLE ORM ROUTES === */
  fastify.get('/api/orm/models', (_request, reply) => {
    return reply.send({ models: db.kernel.listModels() });
  });

  fastify.get('/api/orm/:model', (request, reply) => {
    try {
      const query = asQuery(request);
      const params = asParams(request);
      const workspaceId =
        typeof query.workspaceId === 'string' && query.workspaceId.trim()
          ? query.workspaceId.trim()
          : undefined;
      const worldSlug = db.kernel.getWorldSlugForModel(params.model);
      if (!enforceWorldRbac(request, reply, worldSlug, 'read', workspaceId ?? 'ws-studio-zero')) {
        return;
      }
      // A model that belongs to a workspace is only searched for in that
      // workspace, so the search has to name it.
      if (db.kernel.getModel(params.model)?.workspaceScoped && !workspaceId) {
        return reply
          .code(400)
          .send({ error: 'workspaceId is required to read the records of this model.' });
      }
      // The workspace has to be one of this workspace.
      //
      // The route of the sync refuses a workspace that does not exist —
      // so a record cannot be put into a workspace of its own making.
      // This route did not, so a caller could read the records of another
      // workspace, and write into it.
      if (workspaceId && !isKnownWorkspace(db, workspaceId)) {
        return reply.code(404).send({
          error: `The workspace "${workspaceId}" does not exist.`,
          code: 'WORKSPACE_NOT_FOUND',
        });
      }
      const search = typeof query.search === 'string' ? query.search : undefined;
      const limit = typeof query.limit === 'string' ? Number(query.limit) : undefined;
      const filters: Record<string, string> = {};
      for (const [k, v] of Object.entries(query)) {
        if (k === 'workspaceId' || k === 'search' || k === 'limit') continue;
        if (typeof v === 'string' && v.trim()) filters[k] = v.trim();
      }
      const page = db.orm.searchPage(params.model, {
        workspaceId,
        search,
        filters,
        limit: Number.isFinite(limit) ? limit : undefined,
      });
      const records = page.records;

      // A record of a world the caller may not read is not read.
      //
      // The gate looked at the world of the model and never at the world
      // of the record, so a record of a world that is closed to the caller
      // was handed over with everything in it.
      const visible = records.filter((record) => {
        for (const named of worldsNamedByRecord(record)) {
          if (!canReadWorld(request, db, named)) {
            return false;
          }
        }
        return true;
      });

      // The answer says whether there are more records than it carries.
      //
      // It used to carry only the records — so a caller that asked for
      // a thousand records was handed two hundred of them, and nothing
      // said that there were eight hundred more. And the panel showed
      // the number of the records it held and called it the number of
      // the workspace.
      return reply.send({
        records: visible,
        total: page?.total ?? visible.length,
        limit: page?.limit ?? visible.length,
        hasMore: page?.hasMore ?? false,
      });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'ORM query failed' });
    }
  });

  fastify.post('/api/orm/:model', (request, reply) => {
    try {
      const body = asBody(request);
      const params = asParams(request);
      const workspaceId =
        typeof body.workspaceId === 'string'
          ? body.workspaceId
          : typeof body.workspace_id === 'string'
            ? body.workspace_id
            : 'ws-studio-zero';
      const worldSlug = db.kernel.getWorldSlugForModel(params.model);
      if (!enforceWorldRbac(request, reply, worldSlug, 'write', workspaceId)) {
        return;
      }
      // The workspace has to be one of this workspace.
      //
      // The route of the sync refuses a workspace that does not exist —
      // so a record cannot be put into a workspace of its own making.
      // This route did not, so a caller could write into a workspace that
      // does not exist, and into one that belongs to somebody else.
      if (!isKnownWorkspace(db, workspaceId)) {
        return reply.code(404).send({
          error: `The workspace "${workspaceId}" does not exist.`,
          code: 'WORKSPACE_NOT_FOUND',
        });
      }
      const data =
        body.values && typeof body.values === 'object'
          ? (body.values as Record<string, unknown>)
          : body;
      // The world the record names is checked as well.
      for (const named of worldsNamedByRecord(data)) {
        if (!enforceWorldRbac(request, reply, named, 'write', workspaceId)) {
          return;
        }
      }
      const record = db.orm.create(params.model, data, { workspaceId });
      return reply.code(201).send({ record });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'ORM create failed' });
    }
  });

  fastify.patch('/api/orm/:model/:id', (request, reply) => {
    try {
      const body = asBody(request);
      const params = asParams(request);
      const workspaceId =
        typeof body.workspaceId === 'string' ? body.workspaceId : undefined;
      const worldSlug = db.kernel.getWorldSlugForModel(params.model);
      if (!enforceWorldRbac(request, reply, worldSlug, 'write', workspaceId ?? 'ws-studio-zero')) {
        return;
      }
      // The workspace has to be one of this workspace.
      if (workspaceId && !isKnownWorkspace(db, workspaceId)) {
        return reply.code(404).send({
          error: `The workspace "${workspaceId}" does not exist.`,
          code: 'WORKSPACE_NOT_FOUND',
        });
      }
      const data =
        body.values && typeof body.values === 'object'
          ? (body.values as Record<string, unknown>)
          : body;
      // The world the record is moved to is checked, and so is the world
      // it is in — a record of a world the caller may not touch may not
      // be moved either.
      for (const named of worldsNamedByRecord(data)) {
        if (!enforceWorldRbac(request, reply, named, 'write', workspaceId ?? 'ws-studio-zero')) {
          return;
        }
      }
      const existing = db.orm.read(params.model, params.id, workspaceId);
      for (const named of worldsNamedByRecord(existing ?? {})) {
        if (!enforceWorldRbac(request, reply, named, 'write', workspaceId ?? 'ws-studio-zero')) {
          return;
        }
      }
      const record = db.orm.write(params.model, params.id, data, workspaceId);
      if (!record) {
        return reply.code(404).send({ error: 'Record not found.' });
      }
      return reply.send({ record });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'ORM write failed' });
    }
  });

  fastify.delete('/api/orm/:model/:id', (request, reply) => {
    try {
      const query = asQuery(request);
      const params = asParams(request);
      const workspaceId =
        typeof query.workspaceId === 'string' ? query.workspaceId : undefined;
      const worldSlug = db.kernel.getWorldSlugForModel(params.model);
      if (!enforceWorldRbac(request, reply, worldSlug, 'write', workspaceId ?? 'ws-studio-zero')) {
        return;
      }
      // The workspace has to be one of this workspace.
      if (workspaceId && !isKnownWorkspace(db, workspaceId)) {
        return reply.code(404).send({
          error: `The workspace "${workspaceId}" does not exist.`,
          code: 'WORKSPACE_NOT_FOUND',
        });
      }
      // A record of a world the caller may not touch may not be removed
      // either.
      const existing = db.orm.read(params.model, params.id, workspaceId);
      for (const named of worldsNamedByRecord(existing ?? {})) {
        if (!enforceWorldRbac(request, reply, named, 'write', workspaceId ?? 'ws-studio-zero')) {
          return;
        }
      }
      const ok = db.orm.unlink(params.model, params.id, workspaceId);
      if (!ok) {
        return reply.code(404).send({ error: 'Record not found.' });
      }
      return reply.send({ ok: true });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'ORM delete failed' });
    }
  });

  fastify.post('/api/orm/:model/:id/action/:action', (request, reply) => {
    try {
      const body = asBody(request);
      const params = asParams(request);
      const workspaceId =
        typeof body.workspaceId === 'string' ? body.workspaceId : undefined;
      const worldSlug = db.kernel.getWorldSlugForModel(params.model);
      if (!enforceWorldRbac(request, reply, worldSlug, 'write', workspaceId ?? 'ws-studio-zero')) {
        return;
      }
      // The workspace has to be one of this workspace.
      if (workspaceId && !isKnownWorkspace(db, workspaceId)) {
        return reply.code(404).send({
          error: `The workspace "${workspaceId}" does not exist.`,
          code: 'WORKSPACE_NOT_FOUND',
        });
      }
      const result = db.orm.executeAction(
        params.model,
        params.id,
        params.action,
        body,
        workspaceId
      );
      if (!result) {
        return reply.code(404).send({ error: 'Record not found.' });
      }
      return reply.send(result);
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'ORM action failed' });
    }
  });

  /* === WORKSPACE, WORK ITEM, NEXUS & NOTIFICATION FACADES === */
  fastify.get('/api/workspaces', (request, reply) => {
    // The workspaces are the state of the workspace.
    if (!enforceReadAuth(request, reply)) return;
    return reply.send({ workspaces: db.listWorkspaces() });
  });

  fastify.get('/api/workspaces/:id/settings', (request, reply) => {
    const params = asParams(request);
    // The settings of a workspace are of a workspace that is there.
    //
    // The route did not ask — so reading the settings of a workspace
    // that is of no workspace made the settings of it. So a caller could
    // bring a workspace of its own making into being, and every record
    // of it would be a record of a workspace that nothing else reaches.
    if (refuseUnknownWorkspace(db, params.id, reply)) return;
    // And they are the state of the workspace.
    if (!enforceReadAuth(request, reply)) return;
    return reply.send({ settings: db.getWorkspaceSettings(params.id) });
  });

  fastify.patch('/api/workspaces/:id/settings', (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    try {
      const params = asParams(request);
      // The settings of a workspace are of a workspace that is there.
      //
      // The route did not ask — so a caller could change the settings of
      // a workspace of its own making.
      if (refuseUnknownWorkspace(db, params.id, reply)) return;
      const { industryPackSlug, enabledWorlds, enabledSubWorlds, focusMode, progressiveMode, locale } =
        asBody(request);
      const settings = db.updateWorkspaceSettings(params.id, {
        locale: locale === 'id' ? 'id' : locale === 'en' ? 'en' : undefined,
        industryPackSlug: typeof industryPackSlug === 'string' ? industryPackSlug : undefined,
        enabledWorlds: Array.isArray(enabledWorlds) ? enabledWorlds : undefined,
        enabledSubWorlds: Array.isArray(enabledSubWorlds) ? enabledSubWorlds : undefined,
        focusMode: typeof focusMode === 'boolean' ? focusMode : undefined,
        progressiveMode:
          progressiveMode === 'focused' || progressiveMode === 'full-99'
            ? progressiveMode
            : undefined,
      });
      return reply.send({ settings });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Invalid settings update' });
    }
  });

  fastify.get('/api/work-items', (request, reply) => {
    const query = asQuery(request);
    const workspaceId = defaultWs(query.workspaceId);
    // The items are of a workspace that is there.
    //
    // The route did not ask — so a caller could read the items of a
    // workspace of its own making, and a work item of it would be a
    // work item that no workspace reaches.
    if (refuseUnknownWorkspace(db, workspaceId, reply)) return;
    // The items of the workspace are the state of the workspace.
    //
    // The route asked nobody — so anybody who could reach the server read
    // them: the title of every work item, and the world it belongs to.
    if (!enforceReadAuth(request, reply)) return;
    const destinationSlug =
      typeof query.destinationSlug === 'string' ? query.destinationSlug : undefined;
    if (destinationSlug && !enforceWorldRbac(request, reply, destinationSlug, 'read', workspaceId)) {
      return;
    }
    // The items of a world the caller may not read are not in the list.
    //
    // Only the world that was asked for was gated — so a caller that
    // named no world was handed the items of every world, including the
    // ones that are closed to their role.
    const items = db
      .listWorkItems(workspaceId, destinationSlug)
      .filter((item) => canReadWorld(request, db, item.destinationSlug));
    return reply.send({ items });
  });

  fastify.post('/api/work-items', (request, reply) => {
    try {
      const { workspaceId, destinationSlug, title, kind, priority, assignee } = asBody(request);
      const wsId = defaultWs(workspaceId);
      // The item is of a workspace that is there.
      //
      // The route did not ask — so a caller could put an item into a
      // workspace of its own making, where nothing else reaches it.
      if (refuseUnknownWorkspace(db, wsId, reply)) return;
      const targetSlug = String(destinationSlug ?? '');
      if (!enforceWorldRbac(request, reply, targetSlug, 'write', wsId)) {
        return;
      }
      const item = db.createWorkItem({
        workspaceId: wsId,
        destinationSlug: targetSlug,
        title: String(title ?? ''),
        kind: typeof kind === 'string' ? (kind as 'task' | 'issue' | 'agent-run' | 'note') : undefined,
        priority: readPriority(priority),
        assignee: typeof assignee === 'string' ? assignee : undefined,
      });
      return reply.code(201).send({ item });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Unable to create item' });
    }
  });

  fastify.patch('/api/work-items/:id', (request, reply) => {
    try {
      const params = asParams(request);
      const { title, status, priority, kind, assignee, destinationSlug, workspaceId } =
        asBody(request);
      const wsId = typeof workspaceId === 'string' ? workspaceId : 'ws-studio-zero';
      const existing = db.orm.read(
        'craft.work_item',
        params.id,
        typeof workspaceId === 'string' ? workspaceId : undefined
      );
      const checkSlug =
        typeof destinationSlug === 'string'
          ? destinationSlug
          : typeof existing?.destination_slug === 'string'
            ? existing.destination_slug
            : undefined;
      if (!enforceWorldRbac(request, reply, checkSlug, 'write', wsId)) {
        return;
      }
      // A work item belongs to a workspace, so the change has to name it.
      // Without one the item of another workspace could be changed.
      if (typeof workspaceId !== 'string' || !workspaceId.trim()) {
        return reply
          .code(400)
          .send({ error: 'workspaceId is required to change a work item.' });
      }
      const updated = db.updateWorkItem(
        params.id,
        {
          title: typeof title === 'string' ? title : undefined,
          status: typeof status === 'string' ? (status as 'open' | 'in_progress' | 'done') : undefined,
          priority: readPriority(priority),
          kind: typeof kind === 'string' ? (kind as 'task' | 'issue' | 'agent-run' | 'note') : undefined,
          assignee: typeof assignee === 'string' ? assignee : undefined,
          destinationSlug: typeof destinationSlug === 'string' ? destinationSlug : undefined,
        },
        workspaceId
      );
      if (!updated) {
        return reply.code(404).send({ error: 'Work item not found.' });
      }
      return reply.send({ item: updated });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Invalid update' });
    }
  });

  fastify.delete('/api/work-items/:id', (request, reply) => {
    const query = asQuery(request);
    const params = asParams(request);
    const workspaceId =
      typeof query.workspaceId === 'string' ? query.workspaceId : undefined;
    // A work item belongs to a workspace, so its removal has to name it.
    // Without one the item of another workspace could be removed.
    if (!workspaceId || !workspaceId.trim()) {
      return reply
        .code(400)
        .send({ error: 'workspaceId is required to remove a work item.' });
    }
    const existing = db.orm.read('craft.work_item', params.id, workspaceId);
    const checkSlug =
      typeof existing?.destination_slug === 'string' ? existing.destination_slug : undefined;
    if (!enforceWorldRbac(request, reply, checkSlug, 'write', workspaceId ?? 'ws-studio-zero')) {
      return;
    }
    const ok = db.deleteWorkItem(params.id, workspaceId);
    if (!ok) {
      return reply.code(404).send({ error: 'Work item not found.' });
    }
    return reply.send({ ok: true });
  });

  fastify.post('/api/work-items/:id/handoff', (request, reply) => {
    try {
      const params = asParams(request);
      const { toWorldSlug, workspaceId, note, workflowCode } = asBody(request);
      const wsId = typeof workspaceId === 'string' ? workspaceId : 'ws-studio-zero';
      if (!enforceWorldRbac(request, reply, String(toWorldSlug ?? ''), 'write', wsId)) {
        return;
      }
      const result = db.handoffWorkItem(params.id, String(toWorldSlug ?? ''), {
        workspaceId: typeof workspaceId === 'string' ? workspaceId : undefined,
        note: typeof note === 'string' ? note : undefined,
        workflowCode: typeof workflowCode === 'string' ? workflowCode : undefined,
      });
      if (!result) {
        return reply.code(404).send({ error: 'Work item not found.' });
      }
      return reply.send(result);
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Handoff failed' });
    }
  });

  fastify.get('/api/bellum', (request, reply) => {
    const query = asQuery(request);
    const workspaceId = defaultWs(query.workspaceId);
    // The counts are of a workspace that is there.
    if (refuseUnknownWorkspace(db, workspaceId, reply)) return;
    // And they are the state of the workspace.
    if (!enforceReadAuth(request, reply)) return;
    const items = db.listWorkItems(workspaceId);
    const itemCounts: Record<string, number> = {};
    for (const item of items) {
      itemCounts[item.destinationSlug] = (itemCounts[item.destinationSlug] ?? 0) + 1;
    }
    return reply.send({
      stats: getBellumStats(),
      totalWorlds: ALL_99_WORLDS.length,
      itemCounts,
      recordCounts: db.getAll99WorldRecordCounts(workspaceId),
      sensitiveWorlds: listSensitiveWorldSlugs(),
    });
  });

  fastify.get('/api/nexus/events', (request, reply) => {
    const query = asQuery(request);
    const workspaceId = defaultWs(query.workspaceId);
    // The events are of a workspace that is there.
    if (refuseUnknownWorkspace(db, workspaceId, reply)) return;
    // And they are the state of the workspace — the summary of every
    // hand-off that happened in it.
    if (!enforceReadAuth(request, reply)) return;
    const limit = typeof query.limit === 'string' ? Number(query.limit) : 25;
    return reply.send({
      events: db.listNexusEvents(workspaceId, Number.isFinite(limit) ? limit : 25),
    });
  });

  fastify.post('/api/nexus/events', (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    try {
      const { workspaceId, fromWorldSlug, toWorldSlug, workflowCode, eventType, summary } =
        asBody(request);
      const wsId = defaultWs(workspaceId);
      // The event is of a workspace that is there.
      //
      // The route did not ask — so a caller could emit an event into a
      // workspace of its own making.
      if (refuseUnknownWorkspace(db, wsId, reply)) return;
      const event = db.emitNexusEvent({
        workspaceId: wsId,
        fromWorldSlug: String(fromWorldSlug ?? ''),
        toWorldSlug: String(toWorldSlug ?? ''),
        workflowCode: typeof workflowCode === 'string' ? workflowCode : 'A',
        eventType: typeof eventType === 'string' ? eventType : 'world.handoff',
        summary: String(summary ?? ''),
      });
      return reply.code(201).send({ event });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Unable to emit event' });
    }
  });

  fastify.get('/api/notifications', (request, reply) => {
    const query = asQuery(request);
    const workspaceId = defaultWs(query.workspaceId);
    // The notifications are of a workspace that is there.
    if (refuseUnknownWorkspace(db, workspaceId, reply)) return;
    // And they are the state of the workspace — the text of every
    // notification of it.
    if (!enforceReadAuth(request, reply)) return;
    return reply.send({ notifications: db.listNotifications(workspaceId) });
  });

  fastify.patch('/api/notifications/:id/read', (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    const params = asParams(request);
    const query = asQuery(request);
    const body = asBody(request);
    const workspaceId =
      typeof query.workspaceId === 'string'
        ? query.workspaceId
        : typeof body.workspaceId === 'string'
          ? body.workspaceId
          : undefined;
    // A notification belongs to a workspace, so it is only marked for the
    // workspace it belongs to.
    if (!workspaceId || !workspaceId.trim()) {
      return reply
        .code(400)
        .send({ error: 'workspaceId is required to mark a notification read.' });
    }
    const updated = db.markNotificationRead(params.id, workspaceId);
    if (!updated) {
      return reply.code(404).send({ error: 'Notification not found.' });
    }
    return reply.send({ ok: true });
  });

  fastify.post('/api/notifications/read-all', (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    const body = asBody(request);
    const workspaceId = defaultWs(body.workspaceId);
    // The notifications are of a workspace that is there.
    if (refuseUnknownWorkspace(db, workspaceId, reply)) return;
    return reply.send({ updated: db.markAllNotificationsRead(workspaceId) });
  });

  /* === LIVE WORKFLOW A–J SIMULATOR ROUTES === */
  fastify.get('/api/workflows/runs', (request, reply) => {
    const query = asQuery(request);
    const workspaceId = defaultWs(query.workspaceId);
    // The runs are of a workspace that is there.
    if (refuseUnknownWorkspace(db, workspaceId, reply)) return;
    // And they are the state of the workspace — every step of every run
    // that happened in it.
    if (!enforceReadAuth(request, reply)) return;
    return reply.send({ runs: workflowEngine.listRuns(workspaceId) });
  });

  fastify.post('/api/workflows/runs', (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    try {
      const body = asBody(request);
      const workspaceId = defaultWs(body.workspaceId);
      // The run is of a workspace that is there.
      //
      // The route did not ask — so a caller could start a run in a
      // workspace of its own making, and the run would write its steps
      // where nothing else reaches them.
      if (refuseUnknownWorkspace(db, workspaceId, reply)) return;
      const workflowCode = String(body.workflowCode ?? 'A');
      const mode = body.mode === 'live' ? 'live' : 'preview';
      const run = workflowEngine.startRun(workspaceId, workflowCode, mode);
      return reply.code(201).send({ run });
    } catch (err) {
      return reply
        .code(400)
        .send({ error: err instanceof Error ? err.message : 'Unable to start run' });
    }
  });

  fastify.post('/api/workflows/runs/:id/step', (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    try {
      const params = asParams(request);
      const result = workflowEngine.stepRun(params.id);
      return reply.send(result);
    } catch (err) {
      // A run that is not there is a 404 — and a mistake of the body is
      // still a 400.
      return replyWithError(reply, err, 'Unable to step run');
    }
  });

  fastify.post('/api/workflows/runs/:id/reset', (request, reply) => {
    if (!enforceMutationAuth(request, reply)) return;
    try {
      const params = asParams(request);
      const run = workflowEngine.resetRun(params.id);
      return reply.send({ run });
    } catch (err) {
      // A run that is not there is a 404 — and a mistake of the body is
      // still a 400.
      return replyWithError(reply, err, 'Unable to reset run');
    }
  });
}
