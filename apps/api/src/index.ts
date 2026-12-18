import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import type { AddonKernelRegistry } from '@craft/kernel';
import { CraftDatabase } from './db.ts';
import { registerKernelRoutes } from './ormRouter.ts';
import { registerControlPlaneRoutes } from './bridge/controlPlaneRouter.ts';
import { registerRawBodyCapture } from './bridge/rawBody.ts';
import { registerDataPlaneRoutes } from './routes/dataPlane.ts';
import { registerGoControlPlaneProxy } from './routes/controlPlaneProxy.ts';
import { registerCoreServerProxy } from './routes/coreServerProxy.ts';
import { registerZodContractValidation } from './routes/zodValidationHook.ts';
import { registerHttpHardening } from './plugins/httpHardening.ts';
import { registerObservabilityRoutes } from './observability/observabilityRoutes.ts';
import { registerFastifyTelemetryHooks } from './observability/telemetry.ts';
import { CraftServerPluginHost } from './plugins/pluginHost.ts';
import { CraftWasmBackendHost } from './plugins/wasmRuntimeHost.ts';
import {
  hydrateMarketplaceRuntime,
  registerMarketplaceRoutes,
} from './plugins/marketplaceRoutes.ts';

/**
 * The root of the monorepo.
 *
 * The root used to be the working directory of the process — and in a
 * container the working directory is the folder of the data plane, so the
 * interface was looked for one folder too low and was never served. So
 * the root is resolved from the place of this module: it is in
 * `apps/api/src/`, and the root is three folders above it.
 */
const MONOREPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..');

export { CraftDatabase } from './db.ts';
export { registerKernelRoutes } from './ormRouter.ts';
export { registerControlPlaneRoutes } from './bridge/controlPlaneRouter.ts';
export {
  SqliteControlPlaneStore,
  createSqliteControlPlaneEngine,
} from './bridge/controlPlaneStore.ts';
export { HybridEdgeSyncBridge } from './bridge/edgeSyncBridge.ts';
export { registerZodContractValidation } from './routes/zodValidationHook.ts';
export { registerHttpHardening } from './plugins/httpHardening.ts';
export { CraftServerPluginHost } from './plugins/pluginHost.ts';
export { craftEventBus } from './realtime/eventBus.ts';
export {
  isGoControlPlaneOwnedPath,
  probeGoControlPlane,
  registerGoControlPlaneProxy,
  tryProxyToGoControlPlane,
  validateSafeControlPlaneUrl,
} from './routes/controlPlaneProxy.ts';

export interface CraftFastifyServerOptions {
  port?: number;
  host?: string;
  dbPath?: string;
  serveWeb?: boolean;
  isProduction?: boolean;
  /**
   * Mount the local auth plugin (`auth.local`) on cold start instead of booting
   * in zero-bloat solo-local mode.
   */
  installAuth?: boolean;
  /**
   * Seed and mount additional marketplace add-ons (e.g. `addon.signal_tower`,
   * `addon.observatory`) so their API surface is available without an HTTP
   * install round-trip.
   */
  installPlugins?: readonly string[];
  /**
   * Override the add-on kernel registry. Defaults to the minimal (zero-bloat)
   * kernel; pass `createCraftKernel()` to boot the complete 99-world catalogue.
   */
  kernel?: AddonKernelRegistry;
}

export async function createCraftFastifyApp(
  options: CraftFastifyServerOptions = {}
): Promise<{ app: FastifyInstance; db: CraftDatabase }> {
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  // Whether the data plane serves the interface as well as the API.
  //
  // It used to always serve it — so a deployment that runs the interface
  // as a service of its own started a second server of the interface
  // inside the data plane, and that one looked for the configuration of
  // the builder of the interface in the folder the process was started
  // in. So the data plane refused to start:
  //
  //   "failed to load config from /workspace/apps/api/vite.config.ts"
  //   "[UNRESOLVED_ENTRY] Cannot resolve entry module vite.config.ts"
  //
  // So the environment says whether the interface is served here — and
  // a deployment that has the interface as a service of its own turns it
  // off.
  const serveWeb =
    options.serveWeb ?? process.env.CRAFT_SERVE_WEB !== 'false';

  const app = Fastify({
    logger: false,
    bodyLimit: 2 * 1024 * 1024,
  });

  // 0. Production HTTP perimeter hardening (Helmet, CORS, Compression, Rate Limit, Correlation Request-ID)
  await registerHttpHardening(app, { isProduction });

  // 0b. Request tracing and the observability surface
  registerFastifyTelemetryHooks(app);

  // Gracefully accept empty JSON payloads while still strictly rejecting malformed JSON
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const raw = typeof body === 'string' ? body : body.toString('utf8');
    if (!raw.trim()) {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(raw));
    } catch (err) {
      const parseErr = err instanceof Error ? err : new Error('Invalid JSON payload.');
      (parseErr as Error & { statusCode?: number }).statusCode = 400;
      done(parseErr, undefined);
    }
  });

  const db = new CraftDatabase(options.dbPath, options.kernel, {
    installAuth: options.installAuth,
    installPlugins: options.installPlugins,
  });

  // The observability surface asks the database who the caller is, so it
  // is registered once the database is there.
  registerObservabilityRoutes(app, db);

  // 1. Native Fastify 5 Zod contract validation across all contracted /api/* routes
  registerZodContractValidation(app);

  // 2. Optional live proxy to external Go Control Plane (CRAFT_CONTROL_PLANE_GO_URL) before local handlers
  registerGoControlPlaneProxy(app);

  // 2b. Optional live proxy to the Rust Core Server (CRAFT_CORE_SERVER_URL).
  // The core server lives under a prefix of its own, so its routes are told
  // apart from the routes of this server.
  registerCoreServerProxy(app);

  // 3. Native Fastify 5 Data Plane routes (/api/data-plane/health, /api/planes/topology, /api/openapi.json, /api/docs, /api/bootstrap, /api/events/stream)
  await registerDataPlaneRoutes(app, db);

  // 4. Native Fastify 5 SQLite ORM Data Plane, Embedded Control Plane Bridge & Server Plugins
  registerKernelRoutes(app, db);
  registerControlPlaneRoutes(app, db);

  const pluginHost = new CraftServerPluginHost(app, db);
  const wasmHost = new CraftWasmBackendHost();
  await hydrateMarketplaceRuntime(db, pluginHost, wasmHost);
  registerMarketplaceRoutes(app, db, pluginHost, wasmHost);

  app.get('/api/plugins', (_request, reply) => {
    return reply.send({
      plugins: pluginHost.listMountedPlugins(),
      wasmModules: wasmHost.listModules().map((m) => ({
        pluginId: m.pluginId,
        sha256: m.sha256,
        sizeBytes: m.sizeBytes,
        abiVersion: m.abiVersion,
        capabilities: m.capabilities,
      })),
    });
  });

  // 5. Web surface hosting (apps/web via Vite SPA)
  const distDir = path.join(MONOREPO_ROOT, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));

  if (serveWeb && isProduction && hasBuiltDist) {
    await app.register(fastifyStatic, {
      root: distDir,
      wildcard: false,
    });

    app.setNotFoundHandler((request, reply) => {
      const pathname = request.url.split('?')[0] ?? '';
      if (pathname.startsWith('/api/')) {
        return reply.code(404).send({ error: 'Not Found', path: request.url });
      }
      if (request.method === 'GET' || request.method === 'HEAD') {
        return reply.sendFile('index.html');
      }
      return reply.code(404).send({ error: 'Not Found', path: request.url });
    });
  } else if (serveWeb) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: path.join(MONOREPO_ROOT, 'vite.config.ts'),
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });

    app.addHook('onClose', async () => {
      await vite.close();
    });

    // The database is closed when the server stops.
  //
  // It used to be left open — so every restart of the server left a
  // handle of the database behind, and the handles of a server that
  // restarts often fill the machine. And the writes that were not
  // written to the file yet were not written at all — so the last
  // changes of the workspace could be lost when the server stopped.
  app.addHook('onClose', async () => {
    db.close();
  });

  app.setNotFoundHandler(async (request, reply) => {
      const pathname = request.url.split('?')[0] ?? '';
      if (pathname.startsWith('/api/')) {
        return reply.code(404).send({ error: 'Not Found', path: request.url });
      }

      reply.hijack();
      await new Promise<void>((resolve, reject) => {
        vite.middlewares(request.raw, reply.raw, (err?: unknown) => {
          if (err) {
            reject(err);
            return;
          }
          if (!reply.raw.writableEnded) {
            reply.raw.statusCode = 404;
            reply.raw.end('Not Found');
          }
          resolve();
        });
      });
    });
  } else {
    app.setNotFoundHandler((request, reply) => {
      return reply.code(404).send({ error: 'Not Found', path: request.url });
    });
  }

  return { app, db };
}

export async function startCraftFastifyServer(
  options: CraftFastifyServerOptions = {}
): Promise<FastifyInstance> {
  const port = options.port ?? Number(process.env.PORT ?? 3000);
  const host = options.host ?? '0.0.0.0';
  const { app } = await createCraftFastifyApp(options);
  await app.listen({ port, host });
  console.log(
    `[craft:api] Fastify 5 Data Plane listening on http://${host}:${port} (100% pure Fastify · apps/web + apps/api + Go/Rust plane bridges)`
  );
  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startCraftFastifyServer().catch((err) => {
    console.error('[craft:api] Failed to start CRAFT Fastify Data Plane:', err);
    process.exit(1);
  });
}
