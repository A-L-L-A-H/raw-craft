import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { CraftOrmEngine } from '../orm/ormEngine.ts';
import {
  CraftControlPlaneEngine,
  type ControlPlaneStore,
  type OidcAuthCodeRecord,
  type OidcTokenClaims,
  type OtelLogRecord,
  type OtelMetricRecord,
  type OtelSpanRecord,
  type SyncedBrainTask,
  type WebhookDeliveryRecord,
  type WebhookEndpointRecord,
} from '../../../edge-cloudflare/src/controlPlaneCore.ts';
import {
  clockWithinDrift,
  compareHlc,
  HybridLogicalClock,
  parseHlc,
  type SyncMutation,
} from '@craft/sync-client';
import { defaultComputeBridge } from '@craft/compute-bridge';
import { migrateSchema } from '../dbMigrations.ts';

/**
 * One entry of the chain of the audit.
 *
 * The names are the names of the contract — so the client and the panel
 * read the same names the contract says.
 */
export interface AuditEntryRecord {
  id: string;
  seq: number;
  workspaceId: string;
  actorId: string;
  action: string;
  target: string;
  payload: string;
  prevHash: string;
  entryHash: string;
  createdAt: string;
}

/**
 * SQLite-backed implementation of Cloudflare Edge Control Plane Store + Local-First Sync Outbox +
 * SHA-256 Hash-Chained Audit Ledger so the entire platform runs live locally on port 3000
 * with 100% contract parity to Cloudflare D1 Workers.
 */
export class SqliteControlPlaneStore implements ControlPlaneStore {
  private readonly db: DatabaseSync;
  private readonly orm: CraftOrmEngine | null;
  private readonly hlc = new HybridLogicalClock('gateway-ts');
  /**
   * The lock of the chain of the audit.
   *
   * The head of the chain is read, then the hash is computed, then the
   * entry is written. Without the lock, two entries that arrive together
   * read the same head, so the chain forks and a reader cannot prove the
   * order of the entries.
   */
  private auditChainLock: Promise<void> = Promise.resolve();

  constructor(db: DatabaseSync, orm?: CraftOrmEngine) {
    this.db = db;
    this.orm = orm ?? null;
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cp_oidc_codes (
        code TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        consumed_at TEXT
      );
      CREATE TABLE IF NOT EXISTS cp_oidc_revoked (
        jti TEXT PRIMARY KEY,
        revoked_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cp_webhook_endpoints (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        url TEXT NOT NULL,
        events_json TEXT NOT NULL,
        secret TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cp_webhook_deliveries (
        id TEXT PRIMARY KEY,
        endpoint_id TEXT,
        workspace_id TEXT NOT NULL DEFAULT '',
        direction TEXT NOT NULL,
        source TEXT NOT NULL,
        event_type TEXT NOT NULL,
        signature_valid INTEGER NOT NULL DEFAULT 1,
        status_code INTEGER NOT NULL DEFAULT 200,
        delivered INTEGER NOT NULL DEFAULT 0,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cp_otel_spans (
        span_id TEXT PRIMARY KEY,
        trace_id TEXT NOT NULL,
        service_name TEXT NOT NULL,
        operation_name TEXT NOT NULL,
        status_code TEXT NOT NULL,
        duration_ms REAL NOT NULL,
        attributes_json TEXT NOT NULL,
        recorded_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cp_otel_metrics (
        id TEXT PRIMARY KEY,
        service_name TEXT NOT NULL,
        metric_name TEXT NOT NULL,
        metric_value REAL NOT NULL,
        unit TEXT NOT NULL,
        attributes_json TEXT NOT NULL,
        recorded_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cp_otel_logs (
        id TEXT PRIMARY KEY,
        service_name TEXT NOT NULL,
        severity TEXT NOT NULL,
        body TEXT NOT NULL,
        trace_id TEXT NOT NULL,
        attributes_json TEXT NOT NULL,
        recorded_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cp_brain_tasks (
        task_id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        status TEXT NOT NULL,
        priority TEXT NOT NULL,
        domain TEXT NOT NULL,
        world_slug TEXT NOT NULL,
        owner TEXT NOT NULL,
        depends_on_json TEXT NOT NULL,
        tags_json TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        hlc TEXT NOT NULL,
        device_id TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS local_first_sync_log (
        mutation_id TEXT NOT NULL,
        workspace_id TEXT NOT NULL,
        model TEXT NOT NULL,
        record_id TEXT NOT NULL,
        op TEXT NOT NULL,
        values_json TEXT,
        hlc TEXT NOT NULL,
        rev INTEGER NOT NULL DEFAULT 1,
        device_id TEXT NOT NULL,
        outcome TEXT NOT NULL,
        -- The sequence of the changes of the server.
        --
        -- The cursor of a pull used to be the clock of the client that made
        -- the change, and a device that was offline can have a clock that is
        -- older than the one the cursor holds. Its change was then behind the
        -- cursor for ever, and no device ever received it.
        --
        -- The sequence is the order the server gave the changes in, so it
        -- only ever grows.
        seq INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        PRIMARY KEY (workspace_id, mutation_id)
      );
      CREATE TABLE IF NOT EXISTS local_first_sync_sequence (
        seq INTEGER PRIMARY KEY AUTOINCREMENT
      );
      CREATE TABLE IF NOT EXISTS local_first_sync_batches (
        batch_key TEXT PRIMARY KEY,
        batch_id TEXT NOT NULL,
        workspace_id TEXT NOT NULL,
        response_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS audit_hash_chain (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        workspace_id TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        previous_hash TEXT NOT NULL,
        entry_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      -- The indexes of the tables this store reads by.
      --
      -- Without them the questions the store asks were answered by
      -- looking at every row — and the work of a push of changes grew
      -- with the square of the size of the push.
      --
      -- The migrations make them too — so a database that was made
      -- before this file changed gets them.
      CREATE INDEX IF NOT EXISTS idx_sync_log_record
        ON local_first_sync_log (workspace_id, model, record_id);
      CREATE INDEX IF NOT EXISTS idx_sync_log_workspace_hlc
        ON local_first_sync_log (workspace_id, hlc);
      CREATE INDEX IF NOT EXISTS idx_audit_chain_workspace
        ON audit_hash_chain (workspace_id, seq);
      CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_workspace
        ON cp_webhook_deliveries (workspace_id, created_at);
    `);

    // The columns that a database of an older version does not have are
    // added by the migrations — so every change to the shape of the
    // database is numbered and recorded, and not made here.
    //
    // The migrations run after the tables are created, so a database that
    // is made now has the columns already, and a database that was made
    // before a column existed gets it here.
    migrateSchema(this.db);
  }

  saveAuthCode(rec: OidcAuthCodeRecord): void {
    this.db
      .prepare('INSERT OR REPLACE INTO cp_oidc_codes (code, payload_json, consumed_at) VALUES (?, ?, ?)')
      .run(rec.code, JSON.stringify(rec), rec.consumedAt ?? null);
  }

  consumeAuthCode(code: string): OidcAuthCodeRecord | null {
    const row = this.db
      .prepare('SELECT payload_json, consumed_at FROM cp_oidc_codes WHERE code = ?')
      .get(code) as { payload_json: string; consumed_at: string | null } | undefined;
    if (!row || row.consumed_at) return null;
    this.db
      .prepare('UPDATE cp_oidc_codes SET consumed_at = ? WHERE code = ?')
      .run(new Date().toISOString(), code);
    return JSON.parse(row.payload_json) as OidcAuthCodeRecord;
  }

  saveToken(_jti: string, _tokenType: 'access' | 'refresh', _claims: OidcTokenClaims): void {}

  isTokenRevoked(jti: string): boolean {
    const row = this.db.prepare('SELECT jti FROM cp_oidc_revoked WHERE jti = ?').get(jti);
    return Boolean(row);
  }

  revokeToken(jti: string): void {
    this.db
      .prepare('INSERT OR REPLACE INTO cp_oidc_revoked (jti, revoked_at) VALUES (?, ?)')
      .run(jti, new Date().toISOString());
  }

  saveWebhookEndpoint(ep: WebhookEndpointRecord): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO cp_webhook_endpoints
         (id, workspace_id, url, events_json, secret, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        ep.id,
        ep.workspaceId,
        ep.url,
        JSON.stringify(ep.events),
        ep.secret,
        ep.active ? 1 : 0,
        ep.createdAt
      );
  }

  listWebhookEndpoints(workspaceId?: string): WebhookEndpointRecord[] {
    const rows = (
      workspaceId
        ? this.db
            .prepare('SELECT * FROM cp_webhook_endpoints WHERE workspace_id = ? ORDER BY created_at DESC')
            .all(workspaceId)
        : this.db.prepare('SELECT * FROM cp_webhook_endpoints ORDER BY created_at DESC').all()
    ) as Array<{
      id: string;
      workspace_id: string;
      url: string;
      events_json: string;
      secret: string;
      active: number;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      url: r.url,
      events: JSON.parse(r.events_json) as string[],
      secret: r.secret,
      active: r.active === 1,
      createdAt: r.created_at,
    }));
  }

  saveWebhookDelivery(del: WebhookDeliveryRecord): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO cp_webhook_deliveries
         (id, endpoint_id, workspace_id, direction, source, event_type, signature_valid, status_code, delivered, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        del.id,
        del.endpointId ?? null,
        del.workspaceId ?? '',
        del.direction,
        del.source,
        del.eventType,
        del.signatureValid ? 1 : 0,
        del.statusCode,
        del.delivered ? 1 : 0,
        del.payloadJson,
        del.createdAt
      );
  }

  listWebhookDeliveries(limit = 50, workspaceId?: string): WebhookDeliveryRecord[] {
    // The deliveries are of one workspace.
    //
    // They were of every workspace — so a caller of one workspace read
    // the whole body of the deliveries of every other workspace.
    const rows = (
      workspaceId
        ? this.db
            .prepare(
              'SELECT * FROM cp_webhook_deliveries WHERE workspace_id = ? ORDER BY created_at DESC LIMIT ?'
            )
            .all(workspaceId, limit)
        : this.db
            .prepare('SELECT * FROM cp_webhook_deliveries ORDER BY created_at DESC LIMIT ?')
            .all(limit)
    ) as Array<{
      id: string;
      endpoint_id: string | null;
      workspace_id: string;
      direction: 'outbound' | 'inbound';
      source: string;
      event_type: string;
      signature_valid: number;
      status_code: number;
      delivered: number;
      payload_json: string;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      endpointId: r.endpoint_id,
      workspaceId: r.workspace_id,
      direction: r.direction,
      source: r.source,
      eventType: r.event_type,
      signatureValid: r.signature_valid === 1,
      statusCode: r.status_code,
      delivered: r.delivered === 1,
      payloadJson: r.payload_json,
      createdAt: r.created_at,
    }));
  }

  saveOtelSpans(spans: OtelSpanRecord[]): void {
    const stmt = this.db.prepare(
      `INSERT OR REPLACE INTO cp_otel_spans
       (span_id, trace_id, service_name, operation_name, status_code, duration_ms, attributes_json, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const s of spans) {
      stmt.run(
        s.spanId,
        s.traceId,
        s.serviceName,
        s.operationName,
        s.statusCode,
        s.durationMs,
        JSON.stringify(s.attributes),
        s.recordedAt
      );
    }
  }

  listOtelSpans(limit = 500): OtelSpanRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM cp_otel_spans ORDER BY recorded_at DESC LIMIT ?')
      .all(limit) as Array<{
      span_id: string;
      trace_id: string;
      service_name: string;
      operation_name: string;
      status_code: 'OK' | 'ERROR';
      duration_ms: number;
      attributes_json: string;
      recorded_at: string;
    }>;
    return rows.map((r) => ({
      spanId: r.span_id,
      traceId: r.trace_id,
      serviceName: r.service_name,
      operationName: r.operation_name,
      statusCode: r.status_code,
      durationMs: r.duration_ms,
      attributes: JSON.parse(r.attributes_json) as Record<string, unknown>,
      recordedAt: r.recorded_at,
    }));
  }

  saveOtelMetrics(metrics: OtelMetricRecord[]): void {
    const stmt = this.db.prepare(
      `INSERT OR REPLACE INTO cp_otel_metrics
       (id, service_name, metric_name, metric_value, unit, attributes_json, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const m of metrics) {
      stmt.run(
        m.id,
        m.serviceName,
        m.metricName,
        m.metricValue,
        m.unit,
        JSON.stringify(m.attributes),
        m.recordedAt
      );
    }
  }

  saveOtelLogs(logs: OtelLogRecord[]): void {
    const stmt = this.db.prepare(
      `INSERT OR REPLACE INTO cp_otel_logs
       (id, service_name, severity, body, trace_id, attributes_json, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const l of logs) {
      stmt.run(
        l.id,
        l.serviceName,
        l.severity,
        l.body,
        l.traceId,
        JSON.stringify(l.attributes),
        l.recordedAt
      );
    }
  }

  listOtelLogs(limit = 50): OtelLogRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM cp_otel_logs ORDER BY recorded_at DESC LIMIT ?')
      .all(limit) as Array<{
      id: string;
      service_name: string;
      severity: string;
      body: string;
      trace_id: string;
      attributes_json: string;
      recorded_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      serviceName: r.service_name,
      severity: r.severity,
      body: r.body,
      traceId: r.trace_id,
      attributes: JSON.parse(r.attributes_json) as Record<string, unknown>,
      recordedAt: r.recorded_at,
    }));
  }

  getDxSummary() {
    // The summary is counted from every span, not from the ones that are
    // shown.
    //
    // It used to be counted from the last two hundred, so the numbers were
    // smaller the more spans there were — and the store in D1 counted them
    // all, so the same workspace reported two different numbers depending
    // on which plane answered.
    const counted = this.db
      .prepare(
        `SELECT COUNT(*) AS total_spans,
                SUM(CASE WHEN status_code = 'ERROR' THEN 1 ELSE 0 END) AS error_spans,
                COALESCE(AVG(duration_ms), 0) AS avg_latency_ms,
                SUM(CASE WHEN operation_name LIKE 'agent.turn%' THEN 1 ELSE 0 END) AS agent_turns,
                SUM(CASE WHEN operation_name LIKE 'agent.tool%' THEN 1 ELSE 0 END) AS tool_invocations
         FROM cp_otel_spans`
      )
      .get() as {
      total_spans: number;
      error_spans: number;
      avg_latency_ms: number;
      agent_turns: number;
      tool_invocations: number;
    };
    const totalSpans = Number(counted?.total_spans ?? 0);
    const errorSpans = Number(counted?.error_spans ?? 0);
    const avgLatencyMs = Math.round(Number(counted?.avg_latency_ms ?? 0) * 100) / 100;
    const agentTurns = Number(counted?.agent_turns ?? 0);
    const toolInvocations = Number(counted?.tool_invocations ?? 0);
    const tokenRow = this.db
      .prepare("SELECT COALESCE(SUM(metric_value), 0) AS total FROM cp_otel_metrics WHERE metric_name = 'agent.tokens.total'")
      .get() as { total: number };
    const servicesActive = Array.from(
      new Set(
        (
          this.db
            .prepare('SELECT DISTINCT service_name FROM cp_otel_spans ORDER BY service_name')
            .all() as Array<{ service_name: string }>
        ).map((row) => row.service_name)
      )
    );
    // The spans that are shown are the recent ones.
    const spanRows = this.db
      .prepare('SELECT * FROM cp_otel_spans ORDER BY recorded_at DESC LIMIT 20')
      .all() as Array<{
      span_id: string;
      trace_id: string;
      service_name: string;
      operation_name: string;
      status_code: 'OK' | 'ERROR';
      duration_ms: number;
      attributes_json: string;
      recorded_at: string;
    }>;
    return {
      totalSpans,
      errorSpans,
      errorRatePct: totalSpans > 0 ? Math.round((errorSpans / totalSpans) * 10000) / 100 : 0,
      avgLatencyMs,
      agentTurns,
      toolInvocations,
      totalTokens: Number(tokenRow?.total ?? 0),
      servicesActive,
      recentSpans: spanRows.map((r) => ({
        spanId: r.span_id,
        traceId: r.trace_id,
        serviceName: r.service_name,
        operationName: r.operation_name,
        statusCode: r.status_code,
        durationMs: r.duration_ms,
        attributes: JSON.parse(r.attributes_json) as Record<string, unknown>,
        recordedAt: r.recorded_at,
      })),
    };
  }

  upsertBrainTasks(tasks: SyncedBrainTask[]): { applied: number; ignoredStale: number } {
    let applied = 0;
    let ignoredStale = 0;
    const getStmt = this.db.prepare('SELECT hlc FROM cp_brain_tasks WHERE task_id = ?');
    const upsertStmt = this.db.prepare(
      `INSERT OR REPLACE INTO cp_brain_tasks
       (task_id, title, status, priority, domain, world_slug, owner, depends_on_json, tags_json, content_hash, hlc, device_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const t of tasks) {
      // A task with a malformed clock is refused.
      //
      // It used to be stored — so a task with a malformed clock came back
      // in the pull and was handed to every client — while the store in
      // memory and the store in D1 refused it, and the Go plane refused
      // it too.
      if (!parseHlc(t.hlc)) {
        ignoredStale += 1;
        continue;
      }
      const existing = getStmt.get(t.taskId) as { hlc: string } | undefined;
      if (existing && compareHlc(t.hlc, existing.hlc) < 0) {
        ignoredStale += 1;
        continue;
      }
      upsertStmt.run(
        t.taskId,
        t.title,
        t.status,
        t.priority,
        t.domain,
        t.worldSlug,
        t.owner,
        JSON.stringify(t.dependsOn),
        JSON.stringify(t.tags),
        t.contentHash,
        t.hlc,
        t.deviceId,
        t.updatedAt
      );
      applied += 1;
    }
    return { applied, ignoredStale };
  }

  pullBrainTasks(sinceHlc?: string): SyncedBrainTask[] {
    // The tasks are ordered by their clock, and the clock is compared as
    // a number.
    //
    // The order was left to the database, which compares the clocks as
    // text — and a counter of five digits comes before a counter of four.
    // So the tasks came back in the wrong order, and a newer task was
    // overwritten by an older one.
    const rows = this.db
      .prepare('SELECT * FROM cp_brain_tasks')
      .all() as Array<{
      task_id: string;
      title: string;
      status: string;
      priority: string;
      domain: string;
      world_slug: string;
      owner: string;
      depends_on_json: string;
      tags_json: string;
      content_hash: string;
      hlc: string;
      device_id: string;
      updated_at: string;
    }>;
    const mapped: SyncedBrainTask[] = rows.map((r) => ({
      taskId: r.task_id,
      title: r.title,
      status: r.status,
      priority: r.priority,
      domain: r.domain,
      worldSlug: r.world_slug,
      owner: r.owner,
      dependsOn: JSON.parse(r.depends_on_json) as string[],
      tags: JSON.parse(r.tags_json) as string[],
      contentHash: r.content_hash,
      hlc: r.hlc,
      deviceId: r.device_id,
      updatedAt: r.updated_at,
    }));
    mapped.sort((a, b) => compareHlc(a.hlc, b.hlc));
    if (!sinceHlc) return mapped;
    return mapped.filter((t) => compareHlc(t.hlc, sinceHlc) > 0);
  }

  /**
   * The next number of the sequence of the server.
   *
   * The number is what the cursor of a pull is made of. It only ever
   * grows, so a change that arrives late — a device that was offline
   * pushes a change whose clock is older than the one the cursor holds —
   * is still behind the cursor and is still delivered.
   */
  private nextSequence(): number {
    const row = this.db
      .prepare('INSERT INTO local_first_sync_sequence (seq) VALUES (NULL)')
      .run();
    return Number(row.lastInsertRowid ?? 0);
  }

  /**
   * The answer of a batch that was pushed before.
   *
   * The protocol declares the header of the batch as the key of the
   * idempotence of the push, so a client that retries a push whose answer
   * never reached it is answered the same way it was answered the first
   * time — instead of the mutations being applied a second time.
   */
  private replayBatch(batchId: string, workspaceId: string): string | null {
    if (!batchId) return null;
    // The key of the batch is the batch and the workspace together.
    //
    // The batch alone was the key, so a client that pushed the same batch
    // id for another workspace was answered the answer of the first
    // workspace — and the mutations of the second workspace were never
    // written, while the answer said they were applied.
    const row = this.db
      .prepare(
        'SELECT response_json FROM local_first_sync_batches WHERE batch_key = ?'
      )
      .get(`${workspaceId}\u0000${batchId}`) as { response_json: string } | undefined;
    return row?.response_json ?? null;
  }

  /// Remembers the answer of a batch, so a retry is answered the same way.
  private rememberBatch(batchId: string, workspaceId: string, response: unknown): void {
    if (!batchId) return;
    this.db
      .prepare(
        `INSERT OR REPLACE INTO local_first_sync_batches
         (batch_key, batch_id, workspace_id, response_json, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        `${workspaceId}\u0000${batchId}`,
        batchId,
        workspaceId,
        JSON.stringify(response),
        new Date().toISOString()
      );
  }

  /**
   * Applies a batch of mutations, and answers the same way when the same
   * batch is pushed again.
   */
  async applyLocalFirstMutations(mutations: SyncMutation[], batchId?: string) {
    // A batch is of one workspace.
    //
    // The key of the batch was the batch and the workspace of its first
    // mutation together — so a batch that spanned two workspaces was
    // keyed by the first one. A later push of the same batch id with only
    // the other workspace's mutations was answered the answer of the
    // first batch: the mutations were never written, and the answer said
    // they were applied.
    const workspaces = Array.from(
      new Set(mutations.map((mutation) => mutation.workspaceId))
    );
    if (workspaces.length > 1) {
      return {
        results: mutations.map((mutation) => ({
          mutationId: mutation.mutationId,
          outcome: 'rejected',
          serverHlc: '',
          winningHlc: '',
          reason:
            'A batch is of one workspace, and this batch names more than one.',
        })),
        cursorHlc: '',
      };
    }
    const workspaceId = workspaces[0] ?? 'ws-studio-zero';

    // A batch that was pushed before is answered the same way it was
    // answered the first time.
    const replayed = this.replayBatch(batchId ?? '', workspaceId);
    if (replayed) {
      return JSON.parse(replayed) as {
        results: Array<{
          mutationId: string;
          outcome: string;
          serverHlc: string;
          winningHlc: string;
          reason: string;
        }>;
        cursorHlc: string;
      };
    }

    const results: Array<{
      mutationId: string;
      outcome: string;
      serverHlc: string;
      winningHlc: string;
      reason: string;
    }> = [];

    // The number of the last change of this batch — and the cursor of
    // the answer.
    let lastSeqOfBatch = 0;
    // The number of the last change of the workspace before this batch.
    //
    // It is what a batch that writes nothing is answered with — so the
    // device pulls again from the place it knows, and it does not skip
    // the changes of the other devices.
    const cursorBeforeBatch = (
      this.db
        .prepare(
          'SELECT COALESCE(MAX(seq), 0) AS seq FROM local_first_sync_log WHERE workspace_id = ?'
        )
        .get(workspaceId) as { seq: number }
    ).seq;

    for (const mut of mutations) {
      // The clock of a mutation has to be within the drift the protocol
      // allows.
      //
      // The protocol declares the drift, and nothing read it — so a
      // device whose clock was an hour ahead was taken at its word, and
      // its change won against every change of every other device. And
      // it kept winning: the change of the other device was older than
      // the change of the device that was ahead, so it was dropped as
      // stale. So one device with a wrong clock silenced every other
      // device of the workspace.
      //
      // A clock that is behind is not refused — a device that was offline
      // for a while has a clock that is older, and its change is the one
      // the server was waiting for.
      if (!clockWithinDrift(mut.hlc)) {
        results.push({
          mutationId: mut.mutationId,
          outcome: 'rejected',
          serverHlc: this.hlc.tick(),
          winningHlc: '',
          reason:
            'The clock of the mutation is further ahead than the protocol allows, so it is refused.',
        });
        continue;
      }

      // A mutation that was already applied is not applied a second time.
      //
      // It used to be applied again, so the revision of the record rose
      // without anything changing — and every device that compares the
      // revision it holds saw a change that never happened. The client
      // that retried the push was told it had succeeded, which it had, but
      // the record had been changed twice.
      //
      // The model, the record and the clock are read too — because the
      // mutation id alone does not name a change.
      const already = this.db
        .prepare(
          'SELECT hlc, rev, outcome, model, record_id FROM local_first_sync_log WHERE workspace_id = ? AND mutation_id = ?'
        )
        .get(mut.workspaceId, mut.mutationId) as
        | {
            hlc: string;
            rev: number;
            outcome: string;
            model: string;
            record_id: string;
          }
        | undefined;
      // A mutation that was applied is not applied again.
      //
      // A mutation that was refused is not the same: it was never written,
      // so it has to be tried again. It used to be refused as a repeat, so
      // the client dropped it from its outbox on the next try — and the
      // change was lost without ever having been written.
      //
      // A mutation id that names a DIFFERENT change is a collision, and it
      // is refused as such.
      //
      // It used to be judged stale — so the second change was never
      // written, and the client was told its change was old, which is
      // not what had happened. The id was taken for a repeat of the first
      // change, even though it named another record with another clock.
      if (already?.outcome === 'applied') {
        const namesTheSameChange =
          already.model === mut.model &&
          already.record_id === mut.recordId &&
          already.hlc === mut.hlc;
        if (!namesTheSameChange) {
          results.push({
            mutationId: mut.mutationId,
            outcome: 'rejected',
            serverHlc: this.hlc.tick(),
            winningHlc: already.hlc,
            reason: `The mutation id "${mut.mutationId}" already names another change — the change of "${already.model}/${already.record_id}" at ${already.hlc}. A mutation id names one change, so this one is refused as a collision.`,
          });
          continue;
        }
        results.push({
          mutationId: mut.mutationId,
          outcome: 'ignored_stale',
          serverHlc: this.hlc.tick(),
          winningHlc: already.hlc,
          reason: 'This mutation was already applied.',
        });
        continue;
      }

      // The newest change of the record is the one that is read.
      //
      // The order was left to the database, which compares the clocks as
      // text — and a counter of five digits comes before a counter of
      // four. So the newest change was not always the one that was read,
      // and the revision that was compared against was the wrong one.
      // Only a change that was APPLIED changed the record.
      //
      // The query took every row of the record — including the ones
      // that were refused. And a refused row keeps the clock of the
      // client — so a refused change became "the newest change of the
      // record", and the next valid change — from a device that was
      // offline, so with an older clock — was judged stale and never
      // written. The change was lost, and no conflict was reported.
      const existingRows = this.db
        .prepare(
          "SELECT hlc, rev FROM local_first_sync_log WHERE workspace_id = ? AND model = ? AND record_id = ? AND outcome = 'applied'"
        )
        .all(mut.workspaceId, mut.model, mut.recordId) as Array<{
        hlc: string;
        rev: number;
      }>;
      const existing = existingRows.reduce<
        { hlc: string; rev: number } | undefined
      >((newest, row) =>
        !newest || compareHlc(row.hlc, newest.hlc) > 0 ? row : newest,
      undefined);

      const worldSlug = this.worldOfModel(mut.model);

      // The merge compares the incoming client clock with the client clock
      // that was recorded last. Comparing against the server clock would make
      // every later client update look stale, because the server clock is
      // always ahead of a client that was offline for a while.
      const decision = await defaultComputeBridge.mergeSyncDelta({
        worldSlug,
        currentHlc: existing?.hlc ?? '',
        currentRev: existing?.rev ?? 0,
        incomingHlc: mut.hlc,
        incomingBaseRev: mut.baseRev,
      });

      const serverHlc = this.hlc.receive(mut.hlc);
      const nextRev = (existing?.rev ?? 0) + (decision.outcome === 'applied' ? 1 : 0);

      // The merge decision decides whether the mutation reaches the records
      // themselves, not only the sync log. Without this the outbox would
      // drain without the data ever converging.
      //
      // When the record cannot be written, the outcome says so. It used to
      // say the mutation was applied, so a later pull handed the same
      // mutation back while the record was never there.
      let outcome: 'applied' | 'ignored_stale' | 'conflict_review' | 'rejected' =
        decision.outcome;
      let reason: string | undefined = decision.reason;

      // The record and the log are written together.
      //
      // They used to be written one after the other — so a process that
      // died between them left the record written and the log unwritten.
      // And the pull only reads the log — so the change was never
      // delivered to the other devices of the workspace, and it never
      // would be.
      //
      // The transaction is of one mutation — so a mutation that cannot be
      // written does not undo the ones that were.
      this.db.exec('BEGIN IMMEDIATE');
      try {
        if (decision.outcome === 'applied') {
          const written = this.applyMutationToRecords(mut, serverHlc, nextRev);
          if (written !== true) {
            outcome = 'rejected';
            reason = `the record was not written: ${written}`;
          }
        }

        // The change is given the next number of the sequence of the server.
        //
        // The number is what the cursor of a pull is made of, so a change is
        // never behind a cursor that was given before it — the clock of a
        // client that was offline can be older than the one the cursor
        // holds.
        const seq = this.nextSequence();
        // The number of this change is the last one of the batch — and
        // the cursor of the answer is it. So the cursor of a device that
        // pushed does not reach past the change of another device.
        lastSeqOfBatch = seq;

        // The log is written again when the mutation is applied.
        //
        // It used to be written only when there was no row for the
        // mutation — so a mutation that was refused and then fixed kept the
        // row of the refusal. And the pull only reads the rows that were
        // applied — so the change was written on the server and was never
        // delivered to the other devices.
        this.db
          .prepare(
            `INSERT INTO local_first_sync_log
             (mutation_id, workspace_id, model, record_id, op, values_json, hlc, rev, device_id, outcome, created_at, seq)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(workspace_id, mutation_id) DO UPDATE SET
               outcome = excluded.outcome,
               rev = excluded.rev,
               hlc = excluded.hlc,
               seq = excluded.seq,
               values_json = excluded.values_json,
               created_at = excluded.created_at`
          )
          .run(
            mut.mutationId || `mut_${crypto.randomUUID()}`,
            mut.workspaceId,
            mut.model,
            mut.recordId,
            mut.op,
            JSON.stringify(mut.values ?? {}),
            // The log keeps the client clock, because that is the value the
            // next mutation is compared against. The server clock is recorded
            // on the record itself.
            //
            // Only a change that was APPLIED changed the record — so only
            // that one keeps the clock of the client. A refused row used to
            // keep the clock of the client as well, so a refused change
            // became "the newest change of the record" — and the next
            // valid change, from a device that was offline and so had an
            // older clock, was judged stale and never written. The change
            // was lost, and no conflict was reported.
            //
            // So a refused row keeps the clock of the record as it was —
            // the clock of the last change that was really applied — and
            // not the clock of the client that was refused.
            outcome === 'applied' ? mut.hlc : (existing?.hlc ?? ''),
            nextRev,
            mut.deviceId,
            outcome,
            new Date().toISOString(),
            seq
          );

        this.db.exec('COMMIT');

        // A conflict is written to the chain of the audit.
        //
        // The protocol declares that the authoritative policy emits an
        // audit event — and the chain held no entry of a conflict, so a
        // conflict happened in the workspace and nobody could prove it.
        if (outcome === 'conflict_review') {
          await this.appendAuditEntry({
            workspaceId: mut.workspaceId,
            actorId: mut.deviceId,
            action: 'sync.conflict_review',
            target: `${mut.model}/${mut.recordId}`,
            payload: {
              mutationId: mut.mutationId,
              model: mut.model,
              recordId: mut.recordId,
              worldSlug: worldSlug ?? null,
              incomingHlc: mut.hlc,
              winningHlc: decision.winningHlc,
              baseRev: mut.baseRev ?? null,
              reason: reason ?? '',
            },
          });
        }

        results.push({
          mutationId: mut.mutationId,
          outcome,
          serverHlc,
          // The revision that won, which is the one the conflict was decided
          // against. The client reads this field, and it used to be absent,
          // so every conflict was recorded without a winner.
          winningHlc: decision.winningHlc,
          reason,
        });
      } catch (err) {
        // The change was not written, so it is not logged either.
        this.db.exec('ROLLBACK');
        results.push({
          mutationId: mut.mutationId,
          outcome: 'rejected',
          serverHlc,
          winningHlc: decision.winningHlc,
          // The reason says what happened, and not what the database
          // said.
          //
          // It used to carry the message of the driver — so a caller
          // read the name of the table, the name of the column, and the
          // constraint it broke, and could map the shape of the
          // database of the workspace without ever having been inside it.
          //
          // So the message of the driver is not carried. A message the
          // workspace itself wrote — the one a trigger of its own raises
          // — is carried, because it says why the change was not
          // written and not what the shape of the database is.
          reason: `the change was not written: ${reasonOf(err)}`,
        });
      }
    }

    // The cursor of the answer is the number of the last change of this
    // batch.
    //
    // It used to be the number of the last change of the workspace — so
    // a device that pushed after another device was given a cursor that
    // was past the change of that other device. And the pull of that
    // device never handed that change over again — so the change was
    // lost for ever, and neither device ever knew it was gone.
    //
    // So the cursor is the number of the last change of this batch. A
    // device that pulls with it gets every change of the workspace that
    // came after its own last change — including the ones of the other
    // devices.
    const answer = {
      results,
      // The cursor is the number of the last change this batch wrote —
      // and not the number of the last change of the workspace.
      //
      // It used to fall back to the number of the last change of the
      // workspace — so a batch that wrote nothing (every change of it
      // was refused) was answered with a cursor that was past the
      // changes of the other devices. And a device that pulled with it
      // never received those changes again — so they were lost for
      // ever, and neither device ever knew it was gone.
      //
      // So a batch that wrote nothing is answered with the cursor it
      // was given — the position the device already knows — so it pulls
      // again from the same place.
      cursorHlc: String(lastSeqOfBatch || cursorBeforeBatch || 0),
    };
    this.rememberBatch(batchId ?? '', workspaceId, answer);
    return answer;
  }

  /**
   * The world a model belongs to.
   *
   * The world used to be taken from the NAME of the model — so a model
   * whose name began with "bellum." was resolved to a world by chopping
   * the prefix off and turning the underscores into dashes. And the
   * protected worlds of the protocol are named without that prefix — so
   * the world of the model was never one of them, and the outcome that
   * sends a change to a person was never reached.
   *
   * So the world is read from the contract of the access — the same
   * contract the RBAC kernel reads — and the name of the model is only a
   * last resort.
   */
  private worldOfModel(model: string): string | undefined {
    // The world of the model, as the registry of the add-ons holds it.
    //
    // The registry is where the contract of the models is built from, so
    // the two cannot disagree about the world of a model.
    return this.orm?.worldOfModel(model);
  }

  /**
   * Whether the identifier of a record is held by another workspace.
   *
   * The identifier of a record is unique inside its workspace — and two
   * workspaces may hold a record of the same identifier. So a mutation
   * of one workspace that names the identifier of a record of another
   * one is a mutation of the other one, and it is refused.
   */
  private recordOfAnotherWorkspace(
    model: string,
    recordId: string,
    workspaceId: string
  ): boolean {
    if (!this.orm?.hasModel(model)) return false;
    const row = this.db
      .prepare(
        'SELECT 1 AS found FROM _craft_orm_models WHERE model_name = ? LIMIT 1'
      )
      .get(model);
    if (!row) return false;

    // The table of the model — and the rows of it that carry the
    // identifier, whoever holds them.
    let table: string | undefined;
    try {
      table = this.orm.getModelOrThrow(model).tableName;
    } catch {
      return false;
    }

    const holders = this.db
      .prepare(
        `SELECT DISTINCT workspace_id FROM "${table}" WHERE id = ? AND workspace_id != ? LIMIT 1`
      )
      .get(recordId, workspaceId) as { workspace_id: string } | undefined;
    return Boolean(holders);
  }

  /**
   * Writes an accepted mutation to the record it targets.
   *
   * The record metadata the sync protocol declares (`_hlc`, `_rev`,
   * `_device_id`, `_deleted_at`) is stored alongside the record so a later
   * pull can tell which mutation last touched it.
   */
  private applyMutationToRecords(
    mut: SyncMutation,
    serverHlc: string,
    serverRev: number
  ): true | string | undefined {
    const model = mut.model;
    if (!this.orm || !this.orm.hasModel(model)) return;

    // A record of a model that is not of a workspace is not changed by a
    // mutation.
    //
    // The workspace itself is such a model — and it belongs to the
    // workspace of the server, and not to any device of it. So a
    // mutation of a device could rename it, delete it, or make a new
    // one — and the workspace of another tenant was changed by a device
    // that had no business touching it.
    //
    // So a mutation of such a model is refused — and it is refused by
    // name, so the device is told what happened.
    if (!this.orm.isWorkspaceScoped(model)) {
      return `the model "${model}" is not of a workspace, so a device may not change it`;
    }

    // The sync metadata columns live beside the record, not inside the model
    // payload, so they are written through the raw table rather than the
    // validated model write.
    const values = { ...(mut.values ?? {}) } as Record<string, unknown>;
    const recordPayload: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(values)) {
      if (key.startsWith('_')) continue;
      recordPayload[key] = value;
    }

    const op = mut.op === 'delete' ? 'delete' : 'upsert';

    // The identifier of a record belongs to the workspace that holds it.
    //
    // It used to be checked only for the delete — so an upsert of a
    // mutation that named the identifier of a record of ANOTHER workspace
    // did not overwrite it. It made a SHADOW of it in the workspace of
    // the caller: a record with the same identifier, with the same
    // contents, in a workspace it never belonged to. And the server said
    // the change was applied — while nothing that anybody could reach
    // had changed.
    //
    // So the identifier is checked here, for every mutation.
    const foreign = this.recordOfAnotherWorkspace(model, mut.recordId, mut.workspaceId);
    if (foreign) {
      return `the record "${mut.recordId}" is one of another workspace, so it is not changed here`;
    }

    try {
      const exists = this.orm?.read(model, mut.recordId, mut.workspaceId) ?? null;
      if (op === 'delete') {
        // The record is marked as deleted, and the mark stays.
        //
        // The row used to be removed, so the tombstone the sync protocol
        // declares was written to a row that was already gone — it never
        // held a value, and a device that was offline never learned that
        // the record had been deleted.
        this.orm?.unlink(model, mut.recordId, mut.workspaceId);
        // The mark is written to the record of this workspace and of no
        // other. A mutation that names the identifier of a record of
        // another workspace is refused here, so it can never hide that
        // record from its owner.
        if (!this.writeSyncMetadata(model, mut.recordId, mut, serverHlc, serverRev)) {
          return 'the record of the mutation is not one of this workspace';
        }
      } else {
        if (exists) {
          this.orm?.write(model, mut.recordId, recordPayload, mut.workspaceId);
        } else {
          // A record that was deleted and is written again comes back.
          const revived = this.orm?.write(
            model,
            mut.recordId,
            recordPayload,
            mut.workspaceId
          );
          if (!revived) {
            this.orm?.create(
              model,
              { ...recordPayload, id: mut.recordId },
              { workspaceId: mut.workspaceId }
            );
          }
        }
        this.writeSyncMetadata(model, mut.recordId, mut, serverHlc, serverRev);
      }
      return true;
    } catch (err) {
      // A mutation that targets a model this workspace does not expose, or
      // that fails validation, is recorded in the sync log but not written.
      //
      // The caller is told, so it is not told the mutation was applied when
      // the record was never written.
      return err instanceof Error ? err.message : String(err);
    }
  }

  /**
   * Records which mutation last touched a record, so a later pull can order
   * the changes and propagate a soft delete.
   */
  private writeSyncMetadata(
    model: string,
    recordId: string,
    mut: SyncMutation,
    serverHlc: string,
    serverRev: number
  ): boolean {
    const definition = this.orm?.getModelOrThrow(model);
    if (!definition) return false;
    const table = definition.tableName;
    const deletedAt = mut.op === 'delete' ? new Date().toISOString() : null;

    // The record of a workspace is marked in that workspace and in no
    // other.
    //
    // The mark was written to the record of the identifier alone, so a
    // mutation that named the identifier of another workspace hid that
    // record from its owner — while the ORM refused it and the answer
    // said the mutation was applied.
    const scoped = definition.workspaceScoped;
    const statement = scoped
      ? `UPDATE "${table}"
         SET "sync_hlc" = ?, "sync_rev" = ?, "sync_device_id" = ?,
             "sync_deleted_at" = COALESCE(?, "sync_deleted_at")
         WHERE "id" = ? AND "workspace_id" = ?`
      : `UPDATE "${table}"
         SET "sync_hlc" = ?, "sync_rev" = ?, "sync_device_id" = ?,
             "sync_deleted_at" = COALESCE(?, "sync_deleted_at")
         WHERE "id" = ?`;

    // The revision is the one the server assigned.
    //
    // It used to be the one the client believed the record had, so the
    // revision of a record went backwards and a client that read it
    // could make the merge kernel accept a stale write over a newer one.
    const changed = scoped
      ? this.db
          .prepare(statement)
          .run(serverHlc, serverRev, mut.deviceId, deletedAt, recordId, mut.workspaceId)
      : this.db
          .prepare(statement)
          .run(serverHlc, serverRev, mut.deviceId, deletedAt, recordId);

    return Number(changed.changes ?? 0) > 0;
  }

  /**
   * The changes of a workspace that the client has not seen yet.
   *
   * The cursor is the number of the last change the client received.
   *
   * It used to be the clock of the client that made the change, and a
   * device that was offline has a clock that is older than the one the
   * cursor holds — so its change was behind the cursor for ever and
   * no device ever received it.
   *
   * The number the server gave the change only ever grows, so a change
   * that arrives late is still delivered.
   *
   * The clock of a change is also accepted as a cursor — the protocol
   * declares it — and it is turned into the place it stands at in the
   * sequence of the server.
   */
  pullLocalFirstDeltas(
    workspaceId: string,
    sinceSeq?: string,
    limit = 100,
    options: { includeConflicts?: boolean } = {}
  ) {
    const safeLimit = Math.min(500, Math.max(1, limit));

    const after = this.cursorOf(workspaceId, sinceSeq);
    const hasCursor = after > 0;

    // The changes that were applied are the changes of the record.
    //
    // The changes that are waiting for a person are delivered as well —
    // with the outcome they carry. They used to be left out — so a
    // change that needed a person never reached one, and the workspace
    // never learned that it was waiting for an answer.
    const outcomes = options.includeConflicts
      ? "('applied', 'conflict_review')"
      : "('applied')";

    const rows = (
      hasCursor
        ? this.db
            .prepare(
              `SELECT * FROM local_first_sync_log
               WHERE workspace_id = ? AND outcome IN ${outcomes} AND seq > ?
               ORDER BY seq ASC LIMIT ?`
            )
            .all(workspaceId, after, safeLimit)
        : this.db
            .prepare(
              `SELECT * FROM local_first_sync_log
               WHERE workspace_id = ? AND outcome IN ${outcomes}
               ORDER BY seq ASC LIMIT ?`
            )
            .all(workspaceId, safeLimit)
    ) as Array<{
      mutation_id: string;
      workspace_id: string;
      model: string;
      record_id: string;
      op: string;
      values_json: string;
      hlc: string;
      rev: number;
      device_id: string;
      outcome: string;
      created_at: string;
      seq: number;
    }>;

    // The changes are in the order the server gave them in, so the cursor
    // of the last one is the last one in that order.
    const deltas = rows;

    return {
      deltas: deltas.map((d) => ({
        mutationId: d.mutation_id,
        workspaceId: d.workspace_id,
        model: d.model,
        recordId: d.record_id,
        op: d.op,
        values: JSON.parse(d.values_json || '{}') as Record<string, unknown>,
        hlc: d.hlc,
        rev: d.rev,
        deviceId: d.device_id,
        // The outcome of the change — so a client can tell a change that
        // was applied from one that is waiting for a person.
        outcome: d.outcome,
        createdAt: d.created_at,
      })),
      // The cursor is the number of the last change that was delivered.
      //
      // It used to be the clock of the client that made it, and the clock
      // of a device that was offline can be older than the one the cursor
      // holds — so its change was never delivered to anybody.
      cursorHlc:
        deltas.length > 0
          ? String(deltas[deltas.length - 1].seq)
          : sinceSeq ?? '0',
    };
  }

  /**
   * The place in the sequence of the server that a cursor stands at.
   *
   * The cursor is a number of the sequence — and the protocol also names
   * the clock of a change as a cursor.
   *
   * The clock was read as a number — and a clock is not a number, so it
   * became "NaN", and the pull always started from the beginning. So a
   * client that follows the contract received the whole backlog of the
   * workspace on every pull.
   *
   * So a clock is turned into the place it stands at: the number of the
   * last change whose clock is not newer than it.
   */
  private cursorOf(workspaceId: string, since?: string): number {
    const text = since?.trim();
    if (!text) return 0;

    // A number is the number of the sequence.
    if (/^\d+$/.test(text)) {
      const parsed = Number(text);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }

    // A clock is the clock of a change — and the place it stands at is
    // the number of the last change that is not newer than it.
    if (!parseHlc(text)) {
      // A cursor that is neither is refused by the route, so the store
      // does not have to guess.
      return 0;
    }
    let newest = 0;
    const rows = this.db
      .prepare(
        `SELECT seq, hlc FROM local_first_sync_log
         WHERE workspace_id = ? AND outcome IN ('applied', 'conflict_review')
         ORDER BY seq ASC`
      )
      .all(workspaceId) as Array<{ seq: number; hlc: string }>;
    for (const candidate of rows) {
      if (compareHlc(candidate.hlc, text) <= 0) {
        newest = Math.max(newest, candidate.seq);
      }
    }
    return newest;
  }

  /**
   * The changes of a workspace that are waiting for a person.
   *
   * The changes that were refused by the merge are held here — and they
   * were held nowhere anybody could reach, so a conflict was never seen
   * by a person.
   */
  listSyncConflicts(workspaceId: string, limit = 100) {
    const safeLimit = Math.min(500, Math.max(1, limit));
    const rows = this.db
      .prepare(
        `SELECT * FROM local_first_sync_log
         WHERE workspace_id = ? AND outcome = 'conflict_review'
         ORDER BY seq DESC LIMIT ?`
      )
      .all(workspaceId, safeLimit) as Array<{
      mutation_id: string;
      workspace_id: string;
      model: string;
      record_id: string;
      op: string;
      values_json: string;
      hlc: string;
      rev: number;
      device_id: string;
      outcome: string;
      created_at: string;
      seq: number;
    }>;

    return rows.map((d) => ({
      mutationId: d.mutation_id,
      workspaceId: d.workspace_id,
      model: d.model,
      recordId: d.record_id,
      op: d.op,
      values: JSON.parse(d.values_json || '{}') as Record<string, unknown>,
      hlc: d.hlc,
      rev: d.rev,
      deviceId: d.device_id,
      outcome: d.outcome,
      createdAt: d.created_at,
      seq: d.seq,
    }));
  }


  async appendAuditEntry(params: {
    workspaceId: string;
    actorId: string;
    action: string;
    target: string;
    payload: Record<string, unknown>;
  }) {
    // The chain is written one entry at a time, so the head of the chain is
    // read and the entry is written without another entry arriving between
    // them.
    const previous = this.auditChainLock;
    let release: () => void = () => {};
    this.auditChainLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;

    try {
      const last = this.db
        .prepare('SELECT entry_hash FROM audit_hash_chain ORDER BY seq DESC LIMIT 1')
        .get() as { entry_hash: string } | undefined;
      const previousHash = last?.entry_hash ?? '0'.repeat(64);
      const timestamp = new Date().toISOString();
      const payloadJson = JSON.stringify(params.payload);

      const hashed = await defaultComputeBridge.computeAuditHash({
        previousHash,
        workspaceId: params.workspaceId,
        actorId: params.actorId,
        action: params.action,
        target: params.target,
        payloadJson,
        timestamp,
      });

      this.db
        .prepare(
          `INSERT INTO audit_hash_chain
           (workspace_id, actor_id, action, target, payload_json, previous_hash, entry_hash, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          params.workspaceId,
          params.actorId,
          params.action,
          params.target,
          payloadJson,
          previousHash,
          hashed.hash,
          timestamp
        );

      return hashed;
    } finally {
      release();
    }
  }

  /**
   * The entries of the chain of one workspace.
   *
   * The entries were of every workspace — so a caller of one workspace
   * read the whole body of the entries of every other workspace: who
   * acted, on what, and what they wrote.
   *
   * The rows were read as they are stored, so the names of the columns
   * were the names of the columns of the table — but the client and the
   * panel read the names of the contract. So every name was missing and
   * the panel showed a ledger of empty cells.
   */
  listAuditEntries(limit = 50, workspaceId?: string): AuditEntryRecord[] {
    const rows = (
      workspaceId
        ? this.db
            .prepare(
              'SELECT * FROM audit_hash_chain WHERE workspace_id = ? ORDER BY seq DESC LIMIT ?'
            )
            .all(workspaceId, Math.min(200, Math.max(1, limit)))
        : this.db
            .prepare('SELECT * FROM audit_hash_chain ORDER BY seq DESC LIMIT ?')
            .all(Math.min(200, Math.max(1, limit)))
    ) as Array<{
      seq: number;
      workspace_id: string;
      actor_id: string;
      action: string;
      target: string;
      payload_json: string;
      previous_hash: string;
      entry_hash: string;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: String(r.seq),
      seq: r.seq,
      workspaceId: r.workspace_id,
      actorId: r.actor_id,
      action: r.action,
      target: r.target,
      payload: r.payload_json,
      prevHash: r.previous_hash,
      entryHash: r.entry_hash,
      createdAt: r.created_at,
    }));
  }
}

/**
 * The reason a change was not written, without what the database said.
 *
 * The message of the driver names the table, the column, and the
 * constraint it broke — so a caller could map the shape of the database
 * of the workspace without ever having been inside it.
 *
 * A message the workspace itself wrote — the one a trigger of its own
 * raises — is kept. It says why the change was not written, and not
 * what the shape of the database is.
 */
function reasonOf(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);

  // The message of a trigger is inside the message of the driver.
  const raised = /RAISE\(\s*(?:ABORT|FAIL|IGNORE)?\s*,?\s*'([^']+)'\)/i.exec(message);
  if (raised?.[1]) return raised[1];

  // And a message that names no table and no column is kept as it is.
  if (!/\btable\b|\btable_name\b|\bcolumn\b|\bconstraint\b|\bSQLITE_/i.test(message)) {
    return message;
  }

  return 'the database refused the change.';
}

export function createSqliteControlPlaneEngine(db: DatabaseSync, orm?: CraftOrmEngine) {
  const store = new SqliteControlPlaneStore(db, orm);
  const engine = new CraftControlPlaneEngine({ store });
  return { store, engine };
}
