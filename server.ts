import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { CraftDatabase } from './src/server/db.ts';

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json());

  const db = new CraftDatabase();

  // Core CRAFT API endpoints
  app.get('/api/health', (_req, res) => {
    const health = db.getHealth();
    res.status(health.status === 'ok' ? 200 : 503).json(health);
  });

  app.get('/api/meta', (_req, res) => {
    res.json(db.getMeta());
  });

  app.get('/api/workspaces', (_req, res) => {
    res.json({ workspaces: db.listWorkspaces() });
  });

  app.get('/api/work-items', (req, res) => {
    const workspaceId = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
    const destinationSlug =
      typeof req.query.destinationSlug === 'string' ? req.query.destinationSlug : undefined;
    res.json({ items: db.listWorkItems({ workspaceId, destinationSlug }) });
  });

  app.post('/api/work-items', (req, res) => {
    try {
      const { workspaceId, destinationSlug, title, kind, priority, assignee } = req.body ?? {};
      if (typeof title !== 'string' || !title.trim()) {
        res.status(400).json({ error: 'A non-empty title is required.' });
        return;
      }
      if (typeof workspaceId !== 'string' || !workspaceId.trim()) {
        res.status(400).json({ error: 'A workspaceId is required.' });
        return;
      }
      if (typeof destinationSlug !== 'string' || !destinationSlug.trim()) {
        res.status(400).json({ error: 'A destinationSlug is required.' });
        return;
      }

      const item = db.createWorkItem({
        workspaceId,
        destinationSlug,
        title,
        kind,
        priority,
        assignee,
      });
      res.status(201).json({ item });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create work item';
      res.status(400).json({ error: message });
    }
  });

  app.patch('/api/work-items/:id', (req, res) => {
    try {
      const { status } = req.body ?? {};
      const updated = db.updateWorkItemStatus(req.params.id, status);
      if (!updated) {
        res.status(404).json({ error: 'Work item not found.' });
        return;
      }
      res.json({ item: updated });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid status update';
      res.status(400).json({ error: message });
    }
  });

  app.get('/api/notifications', (req, res) => {
    const workspaceId = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
    res.json({ notifications: db.listNotifications(workspaceId) });
  });

  app.patch('/api/notifications/:id/read', (req, res) => {
    const ok = db.markNotificationRead(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', (req, res) => {
    const workspaceId = typeof req.body?.workspaceId === 'string' ? req.body.workspaceId : undefined;
    const count = db.markAllNotificationsRead(workspaceId);
    res.json({ updated: count });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CRAFT server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CRAFT server:', err);
  process.exit(1);
});
