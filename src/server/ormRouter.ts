import { Router, type Request, type Response } from 'express';
import type { CraftDatabase } from './db.ts';
import { WorkflowRunEngine } from './workflowEngine.ts';
import { CraftAiService, GEMINI_SIGNAL_MODEL } from './aiService.ts';
import { ALL_99_WORLDS, getBellumStats } from '../app/world/bellumRegistry.ts';
import {
  canRoleAccessWorld,
  listSensitiveWorldSlugs,
  type AuthRole,
} from '../kernel/rbac.ts';

function defaultWs(val: unknown): string {
  return typeof val === 'string' && val.trim() ? val.trim() : 'ws-studio-zero';
}

function extractBearer(authHeader: string | undefined): string | undefined {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  const token = authHeader.slice(7).trim();
  return token || undefined;
}

export function createKernelRouter(db: CraftDatabase): Router {
  const router = Router();
  const workflowEngine = new WorkflowRunEngine(db);
  const aiService = new CraftAiService(db);

  function resolveRequestRole(req: Request): AuthRole {
    const token = extractBearer(req.headers.authorization);
    const session = db.auth.getSessionUser(token);
    return session?.user.role ?? 'Operator';
  }

  function enforceWorldRbac(
    req: Request,
    res: Response,
    worldSlug: string | undefined,
    mode: 'read' | 'write',
    workspaceId = 'ws-studio-zero'
  ): boolean {
    if (!worldSlug) return true;
    const role = resolveRequestRole(req);
    const check = canRoleAccessWorld(role, worldSlug, mode);
    if (check.allowed) {
      return true;
    }
    const reasonText = check.reason ?? check.policy.rationale;
    try {
      db.emitNexusEvent({
        workspaceId,
        fromWorldSlug: 'guardian-citadel',
        toWorldSlug: worldSlug,
        workflowCode: 'I',
        eventType: 'rbac.access_denied',
        summary: `RBAC blocked ${role} (${mode}) on ${worldSlug}: ${reasonText}`,
      });
    } catch {
      // ignore audit logging failure
    }
    res.status(403).json({
      error: reasonText,
      code: 'RBAC_FORBIDDEN',
      role,
      mode,
      worldSlug,
      policy: check.policy,
    });
    return false;
  }

  router.get('/api/health', (_req, res) => {
    const health = db.getHealth();
    res.status(health.status === 'ok' ? 200 : 503).json(health);
  });

  router.get('/api/meta', (_req, res) => {
    res.json(db.getMeta());
  });

  /* === DEMO & SESSION AUTH ROUTES === */
  router.get('/api/auth/demo-users', (_req, res) => {
    res.json({ users: db.auth.listDemoUsers() });
  });

  router.post('/api/auth/demo-login', (req, res) => {
    try {
      const userId = String(req.body?.userId ?? 'usr-mina');
      const result = db.auth.demoLogin(userId);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Demo login failed' });
    }
  });

  router.post('/api/auth/register', (req, res) => {
    try {
      const { email, name, password, title, department, homeWorldSlug } = req.body ?? {};
      const result = db.auth.register({
        email: String(email ?? ''),
        name: String(name ?? ''),
        password: String(password ?? ''),
        title: typeof title === 'string' ? title : undefined,
        department: typeof department === 'string' ? department : undefined,
        homeWorldSlug: typeof homeWorldSlug === 'string' ? homeWorldSlug : undefined,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed' });
    }
  });

  router.post('/api/auth/login', (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      const result = db.auth.login(String(email ?? ''), String(password ?? ''));
      res.json(result);
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Sign-in failed' });
    }
  });

  router.post('/api/auth/logout', (req, res) => {
    const token = extractBearer(req.headers.authorization);
    db.auth.logout(token);
    res.json({ ok: true });
  });

  router.get('/api/auth/me', (req, res) => {
    const token = extractBearer(req.headers.authorization);
    const session = db.auth.getSessionUser(token);
    if (!session) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.json(session);
  });

  router.patch('/api/auth/profile', (req, res) => {
    const token = extractBearer(req.headers.authorization);
    const updated = db.auth.updateProfile(token, req.body ?? {});
    if (!updated) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.json({ user: updated });
  });

  /* === ADD-ON KERNEL ROUTES === */
  router.get('/api/addons', (req, res) => {
    const workspaceId = defaultWs(req.query.workspaceId);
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
      installed: a.worldSlug ? enabledSet.has(a.worldSlug) : true,
    }));
    res.json({ addons });
  });

  router.post('/api/addons/:slug/toggle', (req, res) => {
    try {
      const workspaceId = defaultWs(req.body?.workspaceId);
      const settings = db.toggleWorldAddon(workspaceId, req.params.slug);
      res.json({ settings });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to toggle add-on' });
    }
  });

  /* === GENERIC ODOO-STYLE ORM ROUTES === */
  router.get('/api/orm/models', (_req, res) => {
    res.json({ models: db.kernel.listModels() });
  });

  router.get('/api/orm/:model', (req, res) => {
    try {
      const workspaceId =
        typeof req.query.workspaceId === 'string' && req.query.workspaceId.trim()
          ? req.query.workspaceId.trim()
          : undefined;
      const worldSlug = db.kernel.getWorldSlugForModel(req.params.model);
      if (!enforceWorldRbac(req, res, worldSlug, 'read', workspaceId ?? 'ws-studio-zero')) {
        return;
      }
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
      const filters: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.query)) {
        if (k === 'workspaceId' || k === 'search' || k === 'limit') continue;
        if (typeof v === 'string' && v.trim()) filters[k] = v.trim();
      }
      const records = db.orm.search(req.params.model, {
        workspaceId,
        search,
        filters,
        limit: Number.isFinite(limit) ? limit : undefined,
      });
      res.json({ records });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'ORM query failed' });
    }
  });

  router.post('/api/orm/:model', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const workspaceId =
        typeof body.workspaceId === 'string'
          ? body.workspaceId
          : typeof body.workspace_id === 'string'
            ? body.workspace_id
            : 'ws-studio-zero';
      const worldSlug = db.kernel.getWorldSlugForModel(req.params.model);
      if (!enforceWorldRbac(req, res, worldSlug, 'write', workspaceId)) {
        return;
      }
      const data =
        body.values && typeof body.values === 'object'
          ? (body.values as Record<string, unknown>)
          : body;
      const record = db.orm.create(req.params.model, data, { workspaceId });
      res.status(201).json({ record });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'ORM create failed' });
    }
  });

  router.patch('/api/orm/:model/:id', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const workspaceId =
        typeof body.workspaceId === 'string' ? body.workspaceId : undefined;
      const worldSlug = db.kernel.getWorldSlugForModel(req.params.model);
      if (!enforceWorldRbac(req, res, worldSlug, 'write', workspaceId ?? 'ws-studio-zero')) {
        return;
      }
      const data =
        body.values && typeof body.values === 'object'
          ? (body.values as Record<string, unknown>)
          : body;
      const record = db.orm.write(req.params.model, req.params.id, data, workspaceId);
      if (!record) {
        res.status(404).json({ error: 'Record not found.' });
        return;
      }
      res.json({ record });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'ORM write failed' });
    }
  });

  router.delete('/api/orm/:model/:id', (req, res) => {
    try {
      const workspaceId =
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
      const worldSlug = db.kernel.getWorldSlugForModel(req.params.model);
      if (!enforceWorldRbac(req, res, worldSlug, 'write', workspaceId ?? 'ws-studio-zero')) {
        return;
      }
      const ok = db.orm.unlink(req.params.model, req.params.id, workspaceId);
      if (!ok) {
        res.status(404).json({ error: 'Record not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'ORM delete failed' });
    }
  });

  router.post('/api/orm/:model/:id/action/:action', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const workspaceId =
        typeof body.workspaceId === 'string' ? body.workspaceId : undefined;
      const worldSlug = db.kernel.getWorldSlugForModel(req.params.model);
      if (!enforceWorldRbac(req, res, worldSlug, 'write', workspaceId ?? 'ws-studio-zero')) {
        return;
      }
      const result = db.orm.executeAction(
        req.params.model,
        req.params.id,
        req.params.action,
        body,
        workspaceId
      );
      if (!result) {
        res.status(404).json({ error: 'Record not found.' });
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'ORM action failed' });
    }
  });

  /* === WORKSPACE, WORK ITEM, NEXUS & NOTIFICATION FACADES === */
  router.get('/api/workspaces', (_req, res) => {
    res.json({ workspaces: db.listWorkspaces() });
  });

  router.get('/api/workspaces/:id/settings', (req, res) => {
    res.json({ settings: db.getWorkspaceSettings(req.params.id) });
  });

  router.patch('/api/workspaces/:id/settings', (req, res) => {
    try {
      const { industryPackSlug, enabledWorlds, enabledSubWorlds, focusMode, progressiveMode } =
        req.body ?? {};
      const settings = db.updateWorkspaceSettings(req.params.id, {
        industryPackSlug: typeof industryPackSlug === 'string' ? industryPackSlug : undefined,
        enabledWorlds: Array.isArray(enabledWorlds) ? enabledWorlds : undefined,
        enabledSubWorlds: Array.isArray(enabledSubWorlds) ? enabledSubWorlds : undefined,
        focusMode: typeof focusMode === 'boolean' ? focusMode : undefined,
        progressiveMode:
          progressiveMode === 'focused' || progressiveMode === 'full-99'
            ? progressiveMode
            : undefined,
      });
      res.json({ settings });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid settings update' });
    }
  });

  router.get('/api/work-items', (req, res) => {
    const workspaceId = defaultWs(req.query.workspaceId);
    const destinationSlug =
      typeof req.query.destinationSlug === 'string' ? req.query.destinationSlug : undefined;
    if (destinationSlug && !enforceWorldRbac(req, res, destinationSlug, 'read', workspaceId)) {
      return;
    }
    res.json({ items: db.listWorkItems(workspaceId, destinationSlug) });
  });

  router.post('/api/work-items', (req, res) => {
    try {
      const { workspaceId, destinationSlug, title, kind, priority, assignee } = req.body ?? {};
      const wsId = defaultWs(workspaceId);
      const targetSlug = String(destinationSlug ?? '');
      if (!enforceWorldRbac(req, res, targetSlug, 'write', wsId)) {
        return;
      }
      const item = db.createWorkItem({
        workspaceId: wsId,
        destinationSlug: targetSlug,
        title: String(title ?? ''),
        kind,
        priority,
        assignee,
      });
      res.status(201).json({ item });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create item' });
    }
  });

  router.patch('/api/work-items/:id', (req, res) => {
    try {
      const { title, status, priority, kind, assignee, destinationSlug, workspaceId } = req.body ?? {};
      const wsId = typeof workspaceId === 'string' ? workspaceId : 'ws-studio-zero';
      const existing = db.orm.read('craft.work_item', req.params.id, workspaceId);
      const checkSlug =
        typeof destinationSlug === 'string'
          ? destinationSlug
          : typeof existing?.destination_slug === 'string'
            ? existing.destination_slug
            : undefined;
      if (!enforceWorldRbac(req, res, checkSlug, 'write', wsId)) {
        return;
      }
      const updated = db.updateWorkItem(
        req.params.id,
        { title, status, priority, kind, assignee, destinationSlug },
        typeof workspaceId === 'string' ? workspaceId : undefined
      );
      if (!updated) {
        res.status(404).json({ error: 'Work item not found.' });
        return;
      }
      res.json({ item: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid update' });
    }
  });

  router.delete('/api/work-items/:id', (req, res) => {
    const workspaceId =
      typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
    const existing = db.orm.read('craft.work_item', req.params.id, workspaceId);
    const checkSlug =
      typeof existing?.destination_slug === 'string' ? existing.destination_slug : undefined;
    if (!enforceWorldRbac(req, res, checkSlug, 'write', workspaceId ?? 'ws-studio-zero')) {
      return;
    }
    const ok = db.deleteWorkItem(req.params.id, workspaceId);
    if (!ok) {
      res.status(404).json({ error: 'Work item not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/api/work-items/:id/handoff', (req, res) => {
    try {
      const { toWorldSlug, workspaceId, note, workflowCode } = req.body ?? {};
      const wsId = typeof workspaceId === 'string' ? workspaceId : 'ws-studio-zero';
      if (!enforceWorldRbac(req, res, String(toWorldSlug ?? ''), 'write', wsId)) {
        return;
      }
      const result = db.handoffWorkItem(req.params.id, String(toWorldSlug ?? ''), {
        workspaceId: typeof workspaceId === 'string' ? workspaceId : undefined,
        note: typeof note === 'string' ? note : undefined,
        workflowCode: typeof workflowCode === 'string' ? workflowCode : undefined,
      });
      if (!result) {
        res.status(404).json({ error: 'Work item not found.' });
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Handoff failed' });
    }
  });

  router.get('/api/bellum', (req, res) => {
    const workspaceId = defaultWs(req.query.workspaceId);
    const items = db.listWorkItems(workspaceId);
    const itemCounts: Record<string, number> = {};
    for (const item of items) {
      itemCounts[item.destinationSlug] = (itemCounts[item.destinationSlug] ?? 0) + 1;
    }
    res.json({
      stats: getBellumStats(),
      totalWorlds: ALL_99_WORLDS.length,
      itemCounts,
      recordCounts: db.getAll99WorldRecordCounts(workspaceId),
      sensitiveWorlds: listSensitiveWorldSlugs(),
    });
  });

  router.get('/api/nexus/events', (req, res) => {
    const workspaceId = defaultWs(req.query.workspaceId);
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 25;
    res.json({ events: db.listNexusEvents(workspaceId, Number.isFinite(limit) ? limit : 25) });
  });

  router.post('/api/nexus/events', (req, res) => {
    try {
      const { workspaceId, fromWorldSlug, toWorldSlug, workflowCode, eventType, summary } =
        req.body ?? {};
      const event = db.emitNexusEvent({
        workspaceId: defaultWs(workspaceId),
        fromWorldSlug: String(fromWorldSlug ?? ''),
        toWorldSlug: String(toWorldSlug ?? ''),
        workflowCode: typeof workflowCode === 'string' ? workflowCode : 'A',
        eventType: typeof eventType === 'string' ? eventType : 'world.handoff',
        summary: String(summary ?? ''),
      });
      res.status(201).json({ event });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to emit event' });
    }
  });

  router.get('/api/notifications', (req, res) => {
    const workspaceId = defaultWs(req.query.workspaceId);
    res.json({ notifications: db.listNotifications(workspaceId) });
  });

  router.patch('/api/notifications/:id/read', (req, res) => {
    const updated = db.markNotificationRead(req.params.id);
    if (!updated) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/api/notifications/read-all', (req, res) => {
    const workspaceId = defaultWs(req.body?.workspaceId);
    res.json({ updated: db.markAllNotificationsRead(workspaceId) });
  });

  /* === LIVE WORKFLOW A–J SIMULATOR ROUTES === */
  router.get('/api/workflows/runs', (req, res) => {
    const workspaceId = defaultWs(req.query.workspaceId);
    res.json({ runs: workflowEngine.listRuns(workspaceId) });
  });

  router.post('/api/workflows/runs', (req, res) => {
    try {
      const workspaceId = defaultWs(req.body?.workspaceId);
      const workflowCode = String(req.body?.workflowCode ?? 'A');
      const mode = req.body?.mode === 'live' ? 'live' : 'preview';
      const run = workflowEngine.startRun(workspaceId, workflowCode, mode);
      res.status(201).json({ run });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to start run' });
    }
  });

  router.post('/api/workflows/runs/:id/step', (req, res) => {
    try {
      const result = workflowEngine.stepRun(req.params.id);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to step run' });
    }
  });

  router.post('/api/workflows/runs/:id/reset', (req, res) => {
    try {
      const run = workflowEngine.resetRun(req.params.id);
      res.json({ run });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to reset run' });
    }
  });

  /* === SIGNAL TOWER AI HUB & CREW DISTRICT AGENT OPS ROUTES === */
  router.get('/api/ai/status', (_req, res) => {
    res.json({
      configured: aiService.isConfigured(),
      model: GEMINI_SIGNAL_MODEL,
    });
  });

  router.get('/api/ai/sessions', (req, res) => {
    const workspaceId = defaultWs(req.query.workspaceId);
    res.json({ sessions: aiService.listSessions(workspaceId) });
  });

  router.post('/api/ai/stream', async (req, res) => {
    const workspaceId = defaultWs(req.body?.workspaceId);
    const worldSlug = typeof req.body?.worldSlug === 'string' ? req.body.worldSlug : 'signal-tower';
    const prompt = String(req.body?.prompt ?? '');
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : undefined;

    if (!prompt.trim()) {
      res.status(400).json({ error: 'Prompt cannot be empty.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (event: string, data: Record<string, unknown>) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const result = await aiService.streamSignalTowerPrompt(
        { workspaceId, worldSlug, prompt, sessionId },
        (chunkText) => writeEvent('chunk', { text: chunkText })
      );
      writeEvent('done', { sessionId: result.sessionId, model: result.model });
      res.end();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini streaming failed.';
      writeEvent('error', { error: message });
      res.end();
    }
  });

  router.get('/api/ai/proposals', (req, res) => {
    const workspaceId = defaultWs(req.query.workspaceId);
    res.json({ proposals: aiService.listProposals(workspaceId) });
  });

  router.post('/api/ai/agent-plan', async (req, res) => {
    try {
      const workspaceId = defaultWs(req.body?.workspaceId);
      const agentPersona =
        typeof req.body?.agentPersona === 'string' && req.body.agentPersona.trim()
          ? req.body.agentPersona.trim().slice(0, 60)
          : 'CRAFT Dispatch Bot';
      const missionPrompt = String(req.body?.missionPrompt ?? '');
      const result = await aiService.planCrewAgentMission({
        workspaceId,
        agentPersona,
        missionPrompt,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Agent mission planning failed.',
      });
    }
  });

  router.post('/api/ai/proposals/:id/approve', (req, res) => {
    try {
      const propRow = db
        .getRawDb()
        .prepare(`SELECT workspace_id, tool_args_json FROM agent_proposals WHERE id = ?`)
        .get(req.params.id) as { workspace_id: string; tool_args_json: string } | undefined;
      if (propRow) {
        const parsedArgs = JSON.parse(propRow.tool_args_json) as Record<string, unknown>;
        const targetSlug =
          typeof parsedArgs.destinationSlug === 'string'
            ? parsedArgs.destinationSlug
            : typeof parsedArgs.toWorldSlug === 'string'
              ? parsedArgs.toWorldSlug
              : typeof parsedArgs.worldSlug === 'string'
                ? parsedArgs.worldSlug
                : undefined;
        if (!enforceWorldRbac(req, res, targetSlug, 'write', propRow.workspace_id)) {
          return;
        }
      }
      const proposal = aiService.approveProposal(req.params.id);
      res.json({ proposal });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Proposal execution failed.',
      });
    }
  });

  router.post('/api/ai/proposals/:id/reject', (req, res) => {
    try {
      const proposal = aiService.rejectProposal(req.params.id);
      res.json({ proposal });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Proposal rejection failed.',
      });
    }
  });

  return router;
}
