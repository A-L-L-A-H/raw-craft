import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildOpenApi31Document, getContractParitySummary } from '@craft/contracts';
import { defaultComputeBridge } from '@craft/compute-bridge';
import type { CraftDatabase } from '../db.ts';
import { createRequestRbacHelpers } from '../plugins/pluginHost.ts';
import { craftEventBus } from '../realtime/eventBus.ts';
import { probeGoControlPlane } from './controlPlaneProxy.ts';
import { probeCoreServer } from './coreServerProxy.ts';

/**
 * The root of the monorepo.
 *
 * The root used to be the working directory of the process — and in a
 * container the working directory is the folder of the data plane, so
 * the topology looked for the folders of the monorepo one folder too low
 * and reported every plane of it as missing. So the root is resolved
 * from the place of this module: it is in `apps/api/src/routes/`, and the
 * root is four folders above it.
 */
const MONOREPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..');

function renderApiDocsHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>CRAFT OpenAPI 3.1 Explorer</title>
  <style>
    :root { --bg:#faf8f2; --surface:#ffffff; --ink:#17191e; --muted:#61656e; --line:#dedad0; --accent:#ff6a24; --acid:#d9f04a; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:system-ui,-apple-system,sans-serif; background:var(--bg); color:var(--ink); }
    header { position:sticky; top:0; z-index:10; display:flex; align-items:center; justify-content:space-between; gap:24px; padding:14px 24px; background:var(--surface); border-bottom:2px solid var(--ink); }
    header h1 { margin:0; font-size:18px; letter-spacing:-0.02em; }
    .meta { font-family:ui-monospace,monospace; font-size:12px; color:var(--muted); }
    main { max-width:1180px; margin:0 auto; padding:24px; }
    .toolbar { display:flex; gap:12px; margin-bottom:20px; flex-wrap:wrap; }
    input[type="search"] { flex:1; min-width:240px; padding:10px 12px; border:2px solid var(--ink); background:var(--surface); font-size:14px; }
    select { padding:10px 12px; border:2px solid var(--ink); background:var(--surface); font-size:14px; }
    .route { display:grid; grid-template-columns:84px 1fr auto; gap:12px; align-items:center; padding:12px 14px; margin-bottom:8px; background:var(--surface); border:1px solid var(--line); }
    .method { font-family:ui-monospace,monospace; font-size:12px; font-weight:700; text-align:center; padding:4px 8px; border:1px solid var(--ink); }
    .GET { background:#eef7ee; } .POST { background:var(--acid); } .PATCH,.PUT { background:#fff3e0; } .DELETE { background:#fdecea; }
    .path { font-family:ui-monospace,monospace; font-size:13px; font-weight:600; }
    .summary { font-size:13px; color:var(--muted); margin-top:2px; }
    .tag { font-family:ui-monospace,monospace; font-size:11px; color:var(--muted); }
    a.raw { color:var(--ink); text-decoration:none; padding:8px 12px; border:2px solid var(--ink); background:var(--accent); color:#fff; font-weight:600; font-size:13px; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>CRAFT OpenAPI 3.1 Contract Explorer</h1>
      <div id="spec-meta" class="meta">Loading OpenAPI 3.1.0 specification...</div>
    </div>
    <a class="raw" href="/api/openapi.json" target="_blank" rel="noreferrer">Download openapi.json</a>
  </header>
  <main>
    <div class="toolbar">
      <input id="search" type="search" placeholder="Filter routes by path, method, or description..." />
      <select id="tagFilter"><option value="all">All Tags</option></select>
    </div>
    <div id="routes"></div>
  </main>
  <script>
    let allOps = [];
    function render() {
      const q = document.getElementById('search').value.trim().toLowerCase();
      const tag = document.getElementById('tagFilter').value;
      const list = allOps.filter(op =>
        (tag === 'all' || op.tag === tag) &&
        (!q || op.path.toLowerCase().includes(q) || op.method.toLowerCase().includes(q) || op.summary.toLowerCase().includes(q))
      );
      const container = document.getElementById('routes');
      container.textContent = '';
      for (const op of list) {
        const row = document.createElement('div');
        row.className = 'route';
        const methodEl = document.createElement('span');
        methodEl.className = 'method ' + op.method;
        methodEl.textContent = op.method;
        const info = document.createElement('div');
        const pathEl = document.createElement('div');
        pathEl.className = 'path';
        pathEl.textContent = op.path;
        const sumEl = document.createElement('div');
        sumEl.className = 'summary';
        sumEl.textContent = op.summary;
        info.append(pathEl, sumEl);
        const tagEl = document.createElement('span');
        tagEl.className = 'tag';
        tagEl.textContent = op.tag;
        row.append(methodEl, info, tagEl);
        container.appendChild(row);
      }
    }
    fetch('/api/openapi.json').then(r => r.json()).then(spec => {
      const ops = [];
      for (const [p, methods] of Object.entries(spec.paths || {})) {
        for (const [m, def] of Object.entries(methods)) {
          ops.push({ method: m.toUpperCase(), path: p, summary: def.summary || '', tag: (def.tags && def.tags[0]) || 'General' });
        }
      }
      allOps = ops;
      document.getElementById('spec-meta').textContent = 'OpenAPI ' + spec.openapi + ' · v' + spec.info.version + ' · ' + ops.length + ' contracted routes';
      const sel = document.getElementById('tagFilter');
      for (const t of (spec.tags || [])) {
        const opt = document.createElement('option');
        opt.value = t.name; opt.textContent = t.name; sel.appendChild(opt);
      }
      document.getElementById('search').addEventListener('input', render);
      sel.addEventListener('change', render);
      render();
    });
  </script>
</body>
</html>`;
}

export async function registerDataPlaneRoutes(
  fastify: FastifyInstance,
  db: CraftDatabase
): Promise<void> {
  const { enforceReadAuth, enforceStreamReadAuth } = createRequestRbacHelpers(db);

  fastify.get('/api/data-plane/health', async () => {
    const health = db.getHealth();
    return {
      ...health,
      plane: 'data-plane',
      runtime: 'fastify',
      isolatedWorkspace: 'apps/api',
    };
  });

  fastify.get('/api/planes/topology', async () => {
    const rootDir = MONOREPO_ROOT;
    const parity = getContractParitySummary();
    const [computeHealth, goControlPlane, rustCoreServer] = await Promise.all([
      defaultComputeBridge.checkHealth(),
      probeGoControlPlane(),
      probeCoreServer(),
    ]);

    return {
      rootSrcRemoved: !fs.existsSync(path.join(rootDir, 'src')),
      pureRustCoreServer: !fs.existsSync(path.join(rootDir, 'apps', 'server', 'gateway-ts')),
      contracts: {
        schemaVersion: parity.schemaVersion,
        masterChecksum: parity.masterChecksum,
        totalContractedRoutes: parity.totalContractedRoutesCount,
        registeredApps: parity.registeredAppsCount,
        registeredPackages: parity.registeredPackagesCount,
        registeredCrates: parity.registeredCratesCount,
      },
      planes: {
        web: {
          workspace: 'apps/web',
          preferredStack: 'Next.js App Router (React 19 + Tailwind v4)',
          previewParity: 'Vite SPA middleware inside Fastify dev gateway',
          nextConfigPresent: fs.existsSync(path.join(rootDir, 'apps', 'web', 'next.config.ts')),
          appRouterPresent: fs.existsSync(path.join(rootDir, 'apps', 'web', 'app', 'layout.tsx')),
        },
        apiDataPlane: {
          workspace: 'apps/api',
          preferredStack: 'Fastify 5 + Native SQLite WAL ORM',
          status: 'active',
          port: Number(process.env.PORT ?? 3000),
        },
        controlPlane: {
          workspace: 'apps/control-plane',
          preferredStack: 'Go 1.23 (OIDC PKCE + HMAC Webhooks + OTel + HLC Sync)',
          goModulePresent: fs.existsSync(path.join(rootDir, 'apps', 'control-plane', 'go.mod')),
          mode: goControlPlane.mode,
          reachable: goControlPlane.reachable,
          configuredUrl: goControlPlane.configuredUrl,
          latencyMs: goControlPlane.latencyMs,
        },
        coreServer: {
          workspace: 'apps/server',
          preferredStack: 'Rust (Loco.rs + SeaORM + Compute Sidecar)',
          cargoManifestPresent: fs.existsSync(path.join(rootDir, 'apps', 'server', 'Cargo.toml')),
          computeMode: computeHealth.activeEngine,
          rustReachable: computeHealth.rustReachable,
          rustUrl: computeHealth.rustUrl,
          contractChecksum: computeHealth.contractChecksum,
          // The core server is a plane of its own, and it is asked whether
          // it is there.
          //
          // It was not asked — so the topology said that the core server
          // was there as long as the file of it was on the disk, and a
          // core server that was down looked like a core server that was
          // up.
          coreServerReachable: rustCoreServer.reachable,
          coreServerUrl: rustCoreServer.configuredUrl,
          coreServerLatencyMs: rustCoreServer.latencyMs,
          coreServerUrlError: rustCoreServer.urlError,
        },
      },
    };
  });

  // Live OpenAPI 3.1.0 specification generated directly from @craft/contracts
  fastify.get('/api/openapi.json', async () => {
    return buildOpenApi31Document();
  });

  // Interactive OpenAPI 3.1 API Explorer UI
  fastify.get('/api/docs', async (_request, reply) => {
    reply.header('Content-Type', 'text/html; charset=utf-8');
    return renderApiDocsHtml();
  });

  // Single-roundtrip initial workspace bootstrap payload (replaces 8 waterfall boot requests)
  fastify.get('/api/bootstrap', async (request, reply) => {
    const query = (request.query ?? {}) as { workspaceId?: string };
    const workspaceId =
      typeof query.workspaceId === 'string' && query.workspaceId.trim()
        ? query.workspaceId.trim()
        : 'ws-studio-zero';

    // The bootstrap is of a workspace that is there.
    //
    // It was not — so the bootstrap made the settings of a workspace of no
    // workspace, and the record of it was written. So a caller could
    // bring a workspace of its own making into being by asking for the
    // bootstrap of it, and every record of it would be a record of a
    // workspace that nothing else reaches.
    if (!db.listWorkspaces().some((workspace) => workspace.id === workspaceId)) {
      // The workspace is not in the registry — so it does not exist, and
      // the answer says so with a 404.
      //
      // It used to be a 403, which says "it is not yours" — and a caller
      // that named a workspace that had never existed could not tell a
      // mistake of its own from a refusal.
      return reply.code(404).send({
        error: `The workspace "${workspaceId}" does not exist.`,
        code: 'WORKSPACE_NOT_FOUND',
      });
    }

    // The bootstrap carries the state of the workspace — the work items,
    // the notifications and the events of it — so a caller that names no
    // one is nobody.
    if (!enforceReadAuth(request, reply)) return;

    return {
      workspaceId,
      health: db.getHealth(),
      meta: db.getMeta(),
      identity: db.getIdentityStatus(),
      installedPlugins: db.listInstalledPlugins(),
      workspaces: db.listWorkspaces(),
      settings: db.getWorkspaceSettings(workspaceId),
      workItems: db.listWorkItems(workspaceId),
      notifications: db.listNotifications(workspaceId),
      nexusEvents: db.listNexusEvents(workspaceId, 24),
      demoUsers: db.auth ? db.auth.listDemoUsers() : [],
      generatedAt: new Date().toISOString(),
    };
  });

  // Live SSE EventBus for real-time ORM, WorkItem, Notification, and Sync invalidation deltas
  fastify.get('/api/events/stream', async (request, reply) => {
    // The stream carries the events of the workspace.
    //
    // The route asked nobody — so anybody who could reach the server
    // listened to it, and was told what happened in the workspace and in
    // the worlds of it.
    //
    // The token of the caller travels in the address of the stream,
    // because the browser cannot send a header of its own.
    if (!enforceStreamReadAuth(request, reply)) return;
    const query = (request.query ?? {}) as { workspaceId?: string };
    const workspaceFilter =
      typeof query.workspaceId === 'string' && query.workspaceId.trim()
        ? query.workspaceId.trim()
        : undefined;

    reply.hijack();
    const rawRes = reply.raw;
    rawRes.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const writeEvent = (eventName: string, data: unknown) => {
      if (rawRes.writableEnded) return;
      rawRes.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    writeEvent('connected', {
      status: 'connected',
      workspaceId: workspaceFilter ?? 'all',
      subscribers: craftEventBus.getSubscriberCount() + 1,
      // The events that are sent are the events of the workspace the
      // subscriber asked for.
      //
      // Every event was sent before, so a subscriber of one workspace saw
      // the events of another — and with them the summary of what happened
      // in it.
      recentEvents: craftEventBus.getRecent(10, workspaceFilter),
      timestamp: new Date().toISOString(),
    });

    const unsubscribe = craftEventBus.subscribe((event) => {
      if (workspaceFilter && event.workspaceId !== workspaceFilter && event.workspaceId !== 'all') {
        return;
      }
      writeEvent('craft', event);
    });

    const heartbeat = setInterval(() => {
      writeEvent('heartbeat', { timestamp: new Date().toISOString() });
    }, 25_000);

    request.raw.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
      if (!rawRes.writableEnded) {
        rawRes.end();
      }
    });
  });
}
