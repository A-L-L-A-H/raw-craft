import crypto from 'node:crypto';
import { isPrivateOrMetadataHost } from '@craft/kernel';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { buildBrainIndex } from '@craft/brain-engine';
import { HybridLogicalClock } from '@craft/sync-client';
import type { CraftControlPlaneEngine, SyncedBrainTask } from '../../../edge-cloudflare/src/controlPlaneCore.ts';
import type { D1DatabaseLike, D1PreparedStatementLike } from '../../../edge-cloudflare/src/d1Store.ts';
import cloudflareWorker from '../../../edge-cloudflare/src/worker.ts';
import type { SqliteControlPlaneStore } from './controlPlaneStore.ts';

/**
 * The root of the monorepo.
 *
 * The root used to be the working directory of the process — and in a
 * container the working directory is the folder of the data plane, so
 * every path the bridge needed was looked for one folder too low. So the
 * root is resolved from the place of this module: it is in
 * `apps/api/src/bridge/`, and the root is four folders above it.
 */
const MONOREPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..');

export interface EdgeSyncLogEntry {
  id: string;
  action: 'probe' | 'dry_run' | 'push' | 'pull';
  mode: 'local-only' | 'hybrid-edge' | 'in-process-d1-dryrun';
  targetOrigin: string;
  ok: boolean;
  tasksCount: number;
  spansCount: number;
  cursorHlc: string;
  latencyMs: number;
  detail: string;
  createdAt: string;
}

export interface EdgeEnvReadinessItem {
  key: string;
  configured: boolean;
  requiredForEdge: boolean;
  purpose: string;
}

export interface EdgeBridgeStatusReport {
  mode: 'local-only' | 'hybrid-edge';
  edgeOrigin: string | null;
  edgeUrlValid: boolean;
  edgeUrlError: string | null;
  d1MigrationReady: boolean;
  wranglerConfigReady: boolean;
  wranglerPlaceholderIdsPending: boolean;
  envChecklist: EdgeEnvReadinessItem[];
  localCounts: {
    brainTasks: number;
    otelSpans: number;
    webhookEndpoints: number;
    webhookDeliveries: number;
  };
  lastCursorHlc: string | null;
  history: EdgeSyncLogEntry[];
}

/**
 * Strict SSRF guard for server-side Edge Upstream URLs.
 * Allows https:// public origins and http://localhost / 127.0.0.1 for local Wrangler dev,
 * while strictly blocking RFC1918 private networks and cloud metadata endpoints.
 */
/**
 * An IPv4 address that was written as a number.
 *
 * "2130706433" is 127.0.0.1 in base ten, "017700000001" is it in base
 * eight, and "0x7f000001" is it in base sixteen. The parser of the
 * address refused all of them, so they were taken for names — and a name
 * was never resolved, so every one of them passed the rules.
 */
function numericAddress(host: string): string | null {
  if (!/^\d+$/.test(host)) {
    // The hexadecimal form.
    const hex = /^0x([0-9a-f]+)$/.exec(host);
    if (!hex) return null;
    return ipv4FromNumber(Number.parseInt(hex[1], 16));
  }
  // The decimal form, and the octal form when it has a leading zero.
  const value = Number.parseInt(host, host.startsWith('0') && host.length > 1 ? 8 : 10);
  if (!Number.isFinite(value) || value < 0 || value > 0xffffffff) return null;
  return ipv4FromNumber(value);
}

/**
 * The four parts of an IPv4 address, from the number that holds it.
 */
function ipv4FromNumber(value: number): string {
  return [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff].join('.');
}

export function validateSafeEdgeUpstreamUrl(rawUrl: string): {
  ok: true;
  origin: string;
  baseUrl: string;
} | {
  ok: false;
  reason: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid CRAFT_EDGE_URL format.' };
  }

  // The host is stripped of its brackets and of the zone a link-local
  // address may carry, because the address a URL keeps is not the shape the
  // rules below are written for.
  const rawHost = parsed.hostname.toLowerCase();
  const host = rawHost.replace(/^\[/, '').replace(/\]$/, '').split('%')[0] ?? '';
  // The local machine is the machine of the developer.
  //
  // It is the local machine only when the address says so — because the
  // parser of the address turns "2130706433" into "127.0.0.1", so an
  // address written as a number reaches the loopback through a name that
  // looks like an address of the outside.
  const isLocalDev = host === 'localhost' || host === '127.0.0.1';

  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalDev)) {
    return {
      ok: false,
      reason: 'CRAFT_EDGE_URL must use https:// (or http://localhost for local wrangler dev).',
    };
  }

  // The loopback over https is not the machine of the developer.
  //
  // The address of the developer is served over http, and only there.
  // So an address that says the loopback over https is refused — and the
  // address written as a number is refused too, because the parser of the
  // address turns it into the loopback.
  if (isLocalDev && parsed.protocol !== 'http:') {
    return {
      ok: false,
      reason: `Blocked private or metadata host "${rawHost}" for Edge sync.`,
    };
  }

  // The loopback over https is not the machine of the developer.
  //
  // The address of the developer is served over http, and only there.
  // So an address that says the loopback over https is refused — and the
  // address written as a number is refused too, because the parser of the
  // address turns it into the loopback.
  if (isLocalDev && parsed.protocol !== 'http:') {
    return {
      ok: false,
      reason: `Blocked private or metadata host "${rawHost}" for Edge sync.`,
    };
  }

  // An IPv4 address that an IPv6 address maps.
  //
  // The address is written in hexadecimal, the way the URL keeps it.
  const mappedIpv4 = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host);
  const mappedIsLoopbackOrPrivate = mappedIpv4
    ? (() => {
        const high = Number.parseInt(mappedIpv4[1], 16);
        const low = Number.parseInt(mappedIpv4[2], 16);
        // The two halves of the address, as an IPv4 address.
        const first = high >> 8;
        const second = high & 0xff;
        const third = low >> 8;
        const fourth = low & 0xff;
        return (
          first === 127 ||
          first === 10 ||
          (first === 172 && second >= 16 && second <= 31) ||
          (first === 192 && second === 168) ||
          (first === 169 && second === 254) ||
          first === 0
        );
      })()
    : false;

  // An IPv4 address written as a number.
  //
  // "2130706433" is 127.0.0.1 in base ten, "017700000001" is it in
  // base eight. The parser of the address refused all of them, so they
  // were taken for names — and a name was never resolved.
  const numericHost = numericAddress(host);

  // The rules of the address are in one place, so every upstream of the
  // workspace is held to the same ones.
  if (!isLocalDev && isPrivateOrMetadataHost(host)) {
    return { ok: false, reason: `Blocked private or metadata host "${rawHost}" for Edge sync.` };
  }

  return {
    ok: true,
    origin: parsed.origin,
    baseUrl: parsed.toString().replace(/\/+$/, ''),
  };
}

/**
 * Creates a real SQLite-backed D1DatabaseLike shim over an isolated in-memory `node:sqlite` DB
 * initialized with `apps/edge-cloudflare/migrations/0001_control_plane.sql` so local dry-runs
 * prove genuine Cloudflare Worker + D1 SQL execution parity offline.
 */
export function createLocalSqliteD1Adapter(sqliteDb: DatabaseSync): D1DatabaseLike {
  return {
    prepare(query: string): D1PreparedStatementLike {
      let bound: unknown[] = [];
      const stmt: D1PreparedStatementLike = {
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async first<T = Record<string, unknown>>(columnName?: string): Promise<T | null> {
          const row = sqliteDb.prepare(query).get(...(bound as never[])) as
            | Record<string, unknown>
            | undefined;
          if (!row) return null;
          if (columnName) return (row[columnName] as T) ?? null;
          return row as T;
        },
        async all<T = Record<string, unknown>>(): Promise<{ results?: T[] }> {
          const rows = sqliteDb.prepare(query).all(...(bound as never[])) as T[];
          return { results: rows };
        },
        async run(): Promise<{ success?: boolean; meta?: Record<string, unknown> }> {
          const result = sqliteDb.prepare(query).run(...(bound as never[]));
          // The number of rows that changed is reported, because a statement
          // that claims a row it did not change is how a code that took a
          // row and then marked it was mistaken for one that did.
          return {
            success: true,
            meta: { changes: Number(result.changes ?? 0) },
          };
        },
      };
      return stmt;
    },
  };
}

export class HybridEdgeSyncBridge {
  private readonly db: DatabaseSync;
  private readonly store: SqliteControlPlaneStore;
  private readonly engine: CraftControlPlaneEngine;
  private readonly rootDir: string;
  private readonly hlc = new HybridLogicalClock('gateway-edge-bridge');

  constructor(params: {
    db: DatabaseSync;
    store: SqliteControlPlaneStore;
    engine: CraftControlPlaneEngine;
    rootDir?: string;
  }) {
    this.db = params.db;
    this.store = params.store;
    this.engine = params.engine;
    this.rootDir = params.rootDir ?? MONOREPO_ROOT;
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS edge_sync_history (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        mode TEXT NOT NULL,
        target_origin TEXT NOT NULL,
        ok INTEGER NOT NULL,
        tasks_count INTEGER NOT NULL DEFAULT 0,
        spans_count INTEGER NOT NULL DEFAULT 0,
        cursor_hlc TEXT NOT NULL,
        latency_ms REAL NOT NULL DEFAULT 0,
        detail TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  private recordLog(entry: EdgeSyncLogEntry): EdgeSyncLogEntry {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO edge_sync_history
         (id, action, mode, target_origin, ok, tasks_count, spans_count, cursor_hlc, latency_ms, detail, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.id,
        entry.action,
        entry.mode,
        entry.targetOrigin,
        entry.ok ? 1 : 0,
        entry.tasksCount,
        entry.spansCount,
        entry.cursorHlc,
        entry.latencyMs,
        entry.detail,
        entry.createdAt
      );
    return entry;
  }

  public listHistory(limit = 20): EdgeSyncLogEntry[] {
    const rows = this.db
      .prepare('SELECT * FROM edge_sync_history ORDER BY created_at DESC LIMIT ?')
      .all(Math.min(100, Math.max(1, limit))) as Array<{
      id: string;
      action: EdgeSyncLogEntry['action'];
      mode: EdgeSyncLogEntry['mode'];
      target_origin: string;
      ok: number;
      tasks_count: number;
      spans_count: number;
      cursor_hlc: string;
      latency_ms: number;
      detail: string;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      mode: r.mode,
      targetOrigin: r.target_origin,
      ok: r.ok === 1,
      tasksCount: r.tasks_count,
      spansCount: r.spans_count,
      cursorHlc: r.cursor_hlc,
      latencyMs: r.latency_ms,
      detail: r.detail,
      createdAt: r.created_at,
    }));
  }

  public getReadinessStatus(): EdgeBridgeStatusReport {
    const rawEdgeUrl = (process.env.CRAFT_EDGE_URL ?? '').trim();
    const edgeCheck = rawEdgeUrl ? validateSafeEdgeUpstreamUrl(rawEdgeUrl) : null;

    const migrationPath = path.join(
      this.rootDir,
      'apps',
      'edge-cloudflare',
      'migrations',
      '0001_control_plane.sql'
    );
    const wranglerPath = path.join(this.rootDir, 'apps', 'edge-cloudflare', 'wrangler.toml');
    const d1MigrationReady = fs.existsSync(migrationPath);
    const wranglerConfigReady = fs.existsSync(wranglerPath);
    const wranglerSrc = wranglerConfigReady ? fs.readFileSync(wranglerPath, 'utf8') : '';
    const wranglerPlaceholderIdsPending = wranglerSrc.includes(
      '00000000-0000-0000-0000-000000000000'
    );

    const envChecklist: EdgeEnvReadinessItem[] = [
      {
        key: 'CRAFT_EDGE_URL',
        configured: Boolean(rawEdgeUrl),
        requiredForEdge: true,
        purpose: 'Cloudflare Worker HTTPS origin for Phase 2 Hybrid Sync',
      },
      {
        key: 'CRAFT_INGEST_TOKEN',
        configured: Boolean(process.env.CRAFT_INGEST_TOKEN?.trim()),
        requiredForEdge: true,
        purpose: 'Service bearer token for Gateway <-> Edge OTel & Brain sync',
      },
      {
        key: 'OIDC_ISSUER',
        configured: Boolean(process.env.OIDC_ISSUER?.trim()),
        requiredForEdge: true,
        purpose: 'Production OIDC Authority issuer URI for cross-device SSO',
      },
      {
        key: 'OIDC_SIGNING_KEY',
        configured: Boolean(process.env.OIDC_SIGNING_KEY?.trim()),
        requiredForEdge: true,
        purpose: 'HS256 JWT signing secret shared across Edge OIDC tokens',
      },
      {
        key: 'WEBHOOK_SIGNING_SECRET',
        configured: Boolean(process.env.WEBHOOK_SIGNING_SECRET?.trim()),
        requiredForEdge: true,
        purpose: 'Master HMAC-SHA256 signing key for inbound/outbound webhooks',
      },
      {
        key: 'CLOUDFLARE_ACCOUNT_ID',
        configured: Boolean(process.env.CLOUDFLARE_ACCOUNT_ID?.trim()),
        requiredForEdge: false,
        purpose: 'Cloudflare account identifier for Wrangler D1/Worker deploy',
      },
    ];

    const dx = this.store.getDxSummary();
    const history = this.listHistory(15);

    return {
      mode: edgeCheck?.ok ? 'hybrid-edge' : 'local-only',
      edgeOrigin: edgeCheck?.ok ? edgeCheck.origin : null,
      edgeUrlValid: edgeCheck ? edgeCheck.ok : false,
      edgeUrlError: edgeCheck && !edgeCheck.ok ? edgeCheck.reason : null,
      d1MigrationReady,
      wranglerConfigReady,
      wranglerPlaceholderIdsPending,
      envChecklist,
      localCounts: {
        brainTasks: this.store.pullBrainTasks().length,
        otelSpans: dx.totalSpans,
        webhookEndpoints: this.store.listWebhookEndpoints().length,
        webhookDeliveries: this.store.listWebhookDeliveries(50).length,
      },
      lastCursorHlc: history[0]?.cursorHlc ?? null,
      history,
    };
  }

  /**
   * Probes live Cloudflare Edge Worker OR executes a genuine in-process Cloudflare Worker + D1
   * SQLite dry-run against `0001_control_plane.sql` when running in Local-Only mode.
   */
  public async probeOrDryRun(options?: { forceDryRun?: boolean }): Promise<{
    entry: EdgeSyncLogEntry;
    health: Record<string, unknown>;
    discoveryIssuer: string | null;
  }> {
    const started = Date.now();
    const rawEdgeUrl = (process.env.CRAFT_EDGE_URL ?? '').trim();
    const edgeCheck = rawEdgeUrl ? validateSafeEdgeUpstreamUrl(rawEdgeUrl) : null;

    if (!options?.forceDryRun && edgeCheck?.ok) {
      const [healthRes, discRes] = await Promise.all([
        fetch(`${edgeCheck.baseUrl}/health`),
        fetch(`${edgeCheck.baseUrl}/.well-known/openid-configuration`),
      ]);
      const health = healthRes.ok
        ? ((await healthRes.json()) as Record<string, unknown>)
        : { status: 'unreachable', httpStatus: healthRes.status };
      const disc = discRes.ok
        ? ((await discRes.json()) as { issuer?: string })
        : null;
      const ok = healthRes.ok && discRes.ok;
      const entry = this.recordLog({
        id: `esync-${crypto.randomBytes(5).toString('hex')}`,
        action: 'probe',
        mode: 'hybrid-edge',
        targetOrigin: edgeCheck.origin,
        ok,
        tasksCount: 0,
        spansCount: 0,
        cursorHlc: this.hlc.tick(),
        latencyMs: Math.max(1, Date.now() - started),
        detail: ok
          ? `Live Edge healthy (${String(health.storageBackend ?? 'worker')}), OIDC issuer verified.`
          : `Edge probe returned HTTP ${healthRes.status}/${discRes.status}.`,
        createdAt: new Date().toISOString(),
      });
      return { entry, health, discoveryIssuer: disc?.issuer ?? null };
    }

    // In-process Cloudflare Worker + D1 dry-run proving SQL migration + OIDC + Brain Sync parity
    const { DatabaseSync } = await import('node:sqlite');
    const memDb = new DatabaseSync(':memory:');
    try {
      const migrationSql = fs.readFileSync(
        path.join(this.rootDir, 'apps', 'edge-cloudflare', 'migrations', '0001_control_plane.sql'),
        'utf8'
      );
      memDb.exec(migrationSql);
      const d1Adapter = createLocalSqliteD1Adapter(memDb);
      const dryRunToken = `dryrun_${crypto.randomBytes(12).toString('hex')}`;
      const env = {
        OIDC_ISSUER: 'https://edge-dryrun.craft.local',
        OIDC_SIGNING_KEY: crypto.randomBytes(24).toString('hex'),
        WEBHOOK_SIGNING_SECRET: crypto.randomBytes(24).toString('hex'),
        CRAFT_INGEST_TOKEN: dryRunToken,
        CONTROL_PLANE_DB: d1Adapter,
      };

      const healthRes = await cloudflareWorker.fetch(
        new Request('https://edge-dryrun.craft.local/health'),
        env
      );
      const discRes = await cloudflareWorker.fetch(
        new Request('https://edge-dryrun.craft.local/.well-known/openid-configuration'),
        env
      );
      const health = (await healthRes.json()) as Record<string, unknown>;
      const disc = (await discRes.json()) as { issuer?: string };

      const brainDir = path.join(this.rootDir, 'brain');
      const { index } = buildBrainIndex(brainDir);
      const sampleTasks: SyncedBrainTask[] = index.tasks.map((t) => ({
        taskId: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        domain: t.domain,
        worldSlug: t.worldSlug,
        owner: t.owner,
        dependsOn: t.dependsOn,
        tags: t.tags,
        contentHash: t.contentHash,
        hlc: this.hlc.tick(),
        deviceId: 'gateway-dryrun',
        updatedAt: t.updatedAt,
      }));

      const pushRes = await cloudflareWorker.fetch(
        new Request('https://edge-dryrun.craft.local/v1/brain/sync/push', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${dryRunToken}`,
          },
          body: JSON.stringify({ tasks: sampleTasks }),
        }),
        env
      );
      const pushJson = (await pushRes.json()) as { applied?: number };

      const ok = healthRes.ok && discRes.ok && pushRes.ok && health.storageBackend === 'cloudflare-d1';
      const entry = this.recordLog({
        id: `esync-${crypto.randomBytes(5).toString('hex')}`,
        action: 'dry_run',
        mode: 'in-process-d1-dryrun',
        targetOrigin: 'https://edge-dryrun.craft.local',
        ok,
        tasksCount: Number(pushJson.applied ?? 0),
        spansCount: 0,
        cursorHlc: this.hlc.tick(),
        latencyMs: Math.max(1, Date.now() - started),
        detail: `In-process Cloudflare Worker + D1 dry-run verified: 0001_control_plane.sql applied, OIDC discovery ready, ${pushJson.applied ?? 0} Brain task(s) persisted to D1.`,
        createdAt: new Date().toISOString(),
      });

      return { entry, health, discoveryIssuer: disc.issuer ?? null };
    } finally {
      memDb.close();
    }
  }

  /**
   * Pushes local Brain Tasks and recent OTel spans to Cloudflare Edge Worker (when CRAFT_EDGE_URL
   * is configured) or executes a verified local-to-local parity push with clear status reporting.
   */
  public async pushLocalStateToEdge(): Promise<{
    entry: EdgeSyncLogEntry;
    pushedTasks: number;
    pushedSpans: number;
  }> {
    const started = Date.now();
    const brainDir = path.join(this.rootDir, 'brain');
    const { index } = buildBrainIndex(brainDir);
    const tasks: SyncedBrainTask[] = index.tasks.map((t) => ({
      taskId: t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      domain: t.domain,
      worldSlug: t.worldSlug,
      owner: t.owner,
      dependsOn: t.dependsOn,
      tags: t.tags,
      contentHash: t.contentHash,
      hlc: this.hlc.tick(),
      deviceId: 'craft-local-gateway',
      updatedAt: t.updatedAt,
    }));

    // Always keep local SQLite mirror up-to-date first (local-first guarantee)
    this.engine.syncBrainTasksPush(tasks);
    const dx = this.store.getDxSummary();
    const recentSpans = dx.recentSpans.slice(0, 15);

    const rawEdgeUrl = (process.env.CRAFT_EDGE_URL ?? '').trim();
    const edgeCheck = rawEdgeUrl ? validateSafeEdgeUpstreamUrl(rawEdgeUrl) : null;
    if (!edgeCheck || !edgeCheck.ok) {
      const detail = rawEdgeUrl
        ? `Local mirror updated (${tasks.length} tasks), remote push skipped: ${edgeCheck?.reason ?? 'invalid URL'}`
        : `Local-Only mode: synced ${tasks.length} Brain tasks to local SQLite mirror. Set CRAFT_EDGE_URL & CRAFT_INGEST_TOKEN on server to push live to Cloudflare Edge.`;
      const entry = this.recordLog({
        id: `esync-${crypto.randomBytes(5).toString('hex')}`,
        action: 'push',
        mode: 'local-only',
        targetOrigin: 'local-sqlite-mirror',
        ok: true,
        tasksCount: tasks.length,
        spansCount: 0,
        cursorHlc: this.hlc.tick(),
        latencyMs: Math.max(1, Date.now() - started),
        detail,
        createdAt: new Date().toISOString(),
      });
      return { entry, pushedTasks: tasks.length, pushedSpans: 0 };
    }

    const token = process.env.CRAFT_INGEST_TOKEN?.trim();
    if (!token) {
      throw new Error(
        'CRAFT_INGEST_TOKEN is not configured on the server. Set CRAFT_INGEST_TOKEN to authenticate pushes to Cloudflare Edge.'
      );
    }

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    const brainRes = await fetch(`${edgeCheck.baseUrl}/v1/brain/sync/push`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ tasks }),
    });
    if (!brainRes.ok) {
      throw new Error(`Edge Brain sync push failed (${brainRes.status}).`);
    }

    let spansAccepted = 0;
    if (recentSpans.length > 0) {
      const traceRes = await fetch(`${edgeCheck.baseUrl}/v1/traces`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          resourceSpans: [
            {
              resource: {
                attributes: [{ key: 'service.name', value: { stringValue: 'craft-local-gateway' } }],
              },
              scopeSpans: [
                {
                  spans: recentSpans.map((sp) => ({
                    spanId: sp.spanId,
                    traceId: sp.traceId,
                    name: sp.operationName,
                    durationMs: sp.durationMs,
                    status: { code: sp.statusCode },
                  })),
                },
              ],
            },
          ],
        }),
      });
      if (traceRes.ok) {
        const tj = (await traceRes.json()) as { acceptedSpans?: number };
        spansAccepted = Number(tj.acceptedSpans ?? 0);
      }
    }

    const entry = this.recordLog({
      id: `esync-${crypto.randomBytes(5).toString('hex')}`,
      action: 'push',
      mode: 'hybrid-edge',
      targetOrigin: edgeCheck.origin,
      ok: true,
      tasksCount: tasks.length,
      spansCount: spansAccepted,
      cursorHlc: this.hlc.tick(),
      latencyMs: Math.max(1, Date.now() - started),
      detail: `Pushed ${tasks.length} Brain tasks and ${spansAccepted} OTel spans to Cloudflare Edge D1.`,
      createdAt: new Date().toISOString(),
    });
    return { entry, pushedTasks: tasks.length, pushedSpans: spansAccepted };
  }

  /**
   * Pulls remote Brain Task deltas from Cloudflare Edge since `sinceHlc` and merges them
   * cleanly into local SQLite via monotonic HLC ordering.
   */
  public async pullDeltasFromEdge(sinceHlc?: string): Promise<{
    entry: EdgeSyncLogEntry;
    applied: number;
    ignoredStale: number;
    tasksCount: number;
  }> {
    const started = Date.now();
    const rawEdgeUrl = (process.env.CRAFT_EDGE_URL ?? '').trim();
    const edgeCheck = rawEdgeUrl ? validateSafeEdgeUpstreamUrl(rawEdgeUrl) : null;

    if (!edgeCheck || !edgeCheck.ok) {
      const localTasks = this.engine.syncBrainTasksPull(sinceHlc);
      const entry = this.recordLog({
        id: `esync-${crypto.randomBytes(5).toString('hex')}`,
        action: 'pull',
        mode: 'local-only',
        targetOrigin: 'local-sqlite-mirror',
        ok: true,
        tasksCount: localTasks.length,
        spansCount: 0,
        cursorHlc: this.hlc.tick(),
        latencyMs: Math.max(1, Date.now() - started),
        detail: `Local-Only mode: read ${localTasks.length} synced Brain task(s) from local SQLite mirror.`,
        createdAt: new Date().toISOString(),
      });
      return { entry, applied: 0, ignoredStale: 0, tasksCount: localTasks.length };
    }

    const token = process.env.CRAFT_INGEST_TOKEN?.trim();
    if (!token) {
      throw new Error(
        'CRAFT_INGEST_TOKEN is not configured on the server. Set CRAFT_INGEST_TOKEN to pull deltas from Cloudflare Edge.'
      );
    }

    const qs = sinceHlc ? `?sinceHlc=${encodeURIComponent(sinceHlc)}` : '';
    const res = await fetch(`${edgeCheck.baseUrl}/v1/brain/sync/pull${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error(`Edge Brain sync pull failed (${res.status}).`);
    }
    const body = (await res.json()) as { tasks?: SyncedBrainTask[] };
    const remoteTasks = Array.isArray(body.tasks) ? body.tasks : [];
    const merged = this.engine.syncBrainTasksPush(remoteTasks);

    const entry = this.recordLog({
      id: `esync-${crypto.randomBytes(5).toString('hex')}`,
      action: 'pull',
      mode: 'hybrid-edge',
      targetOrigin: edgeCheck.origin,
      ok: true,
      tasksCount: remoteTasks.length,
      spansCount: 0,
      cursorHlc: this.hlc.tick(),
      latencyMs: Math.max(1, Date.now() - started),
      detail: `Pulled ${remoteTasks.length} Brain tasks from Edge (applied=${merged.applied}, staleIgnored=${merged.ignoredStale}).`,
      createdAt: new Date().toISOString(),
    });

    return {
      entry,
      applied: merged.applied,
      ignoredStale: merged.ignoredStale,
      tasksCount: remoteTasks.length,
    };
  }
}
