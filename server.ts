import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { CraftDatabase } from './src/server/db.ts';
import { createKernelRouter } from './src/server/ormRouter.ts';
import { createControlPlaneRouter } from './apps/server/gateway-ts/src/index.ts';

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const db = new CraftDatabase();
  app.use(createKernelRouter(db));
  app.use(createControlPlaneRouter(db).router);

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
    console.log(`CRAFT kernel listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CRAFT server:', err);
  process.exit(1);
});
