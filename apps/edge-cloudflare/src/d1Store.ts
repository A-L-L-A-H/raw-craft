import { compareHlc, parseHlc } from '@craft/sync-client';
import type {
  OidcAuthCodeRecord,
  OidcTokenClaims,
  OtelLogRecord,
  OtelMetricRecord,
  OtelSpanRecord,
  SyncedBrainTask,
  WebhookDeliveryRecord,
  WebhookEndpointRecord,
} from './controlPlaneCore.ts';

/**
 * Minimal structural TypeScript interfaces matching Cloudflare Workers D1 & KV runtime APIs
 * so the edge adapter compiles cleanly in both Node/Vite and Wrangler without external type bloat.
 */
export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(columnName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success?: boolean; meta?: Record<string, unknown> }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface AsyncControlPlaneStore {
  saveAuthCode(rec: OidcAuthCodeRecord): Promise<void>;
  consumeAuthCode(code: string): Promise<OidcAuthCodeRecord | null>;
  saveToken(jti: string, tokenType: 'access' | 'refresh', claims: OidcTokenClaims): Promise<void>;
  isTokenRevoked(jti: string): Promise<boolean>;
  revokeToken(jti: string): Promise<void>;
  saveWebhookEndpoint(ep: WebhookEndpointRecord, secretCipher: string): Promise<void>;
  listWebhookEndpoints(
    workspaceId?: string
  ): Promise<Array<Omit<WebhookEndpointRecord, 'secret'> & { secretCipher: string }>>;
  saveWebhookDelivery(del: WebhookDeliveryRecord): Promise<void>;
  listWebhookDeliveries(limit?: number, workspaceId?: string): Promise<WebhookDeliveryRecord[]>;
  saveOtelSpans(spans: OtelSpanRecord[]): Promise<void>;
  saveOtelMetrics(metrics: OtelMetricRecord[]): Promise<void>;
  saveOtelLogs(logs: OtelLogRecord[]): Promise<void>;
  listOtelLogs(limit?: number): Promise<OtelLogRecord[]>;
  getDxSummary(): Promise<{
    totalSpans: number;
    errorSpans: number;
    errorRatePct: number;
    avgLatencyMs: number;
    agentTurns: number;
    toolInvocations: number;
    totalTokens: number;
    servicesActive: string[];
    recentSpans: OtelSpanRecord[];
  }>;
  upsertBrainTasks(tasks: SyncedBrainTask[]): Promise<{ applied: number; ignoredStale: number }>;
  pullBrainTasks(sinceHlc?: string): Promise<SyncedBrainTask[]>;
}

/**
 * Cloudflare D1 SQLite adapter backed by `apps/edge-cloudflare/migrations/0001_control_plane.sql`.
 * Every query uses parameterized `.bind(...)` prepared statements (zero SQL string interpolation).
 */
export class D1ControlPlaneStore implements AsyncControlPlaneStore {
  private readonly d1: D1DatabaseLike;
  private readonly kv?: KvNamespaceLike;

  constructor(d1: D1DatabaseLike, kv?: KvNamespaceLike) {
    this.d1 = d1;
    this.kv = kv;
  }

  async saveAuthCode(rec: OidcAuthCodeRecord): Promise<void> {
    await this.d1
      .prepare(
        `INSERT OR REPLACE INTO oidc_auth_codes
         (code, client_id, user_id, email, name, role, scope, redirect_uri, code_challenge, code_challenge_method, expires_at, consumed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        rec.code,
        rec.clientId,
        rec.userId,
        rec.email,
        rec.name,
        rec.role,
        rec.scope,
        rec.redirectUri,
        rec.codeChallenge,
        rec.codeChallengeMethod,
        rec.expiresAt,
        rec.consumedAt ?? null
      )
      .run();
  }

  async consumeAuthCode(code: string): Promise<OidcAuthCodeRecord | null> {
    // The code is claimed first, and the claim is the one statement that
    // decides whether the code was free.
    //
    // It used to be read and then marked, in two statements, so two
    // exchanges that arrived together both saw a free code and both
    // minted a token for the same identity.
    const now = new Date().toISOString();
    const claimed = await this.d1
      .prepare(
        'UPDATE oidc_auth_codes SET consumed_at = ? WHERE code = ? AND consumed_at IS NULL'
      )
      .bind(now, code)
      .run();

    const changes = Number(claimed?.meta?.changes ?? 0);
    if (changes === 0) {
      // The code was already claimed, or it never existed.
      return null;
    }

    const row = await this.d1
      .prepare('SELECT * FROM oidc_auth_codes WHERE code = ?')
      .bind(code)
      .first<{
        code: string;
        client_id: string;
        user_id: string;
        email: string;
        name: string;
        role: string;
        scope: string;
        redirect_uri: string;
        code_challenge: string;
        code_challenge_method: 'S256';
        expires_at: string;
        consumed_at: string | null;
      }>();

    if (!row) return null;

    return {
      code: row.code,
      clientId: row.client_id,
      userId: row.user_id,
      email: row.email,
      name: row.name,
      role: row.role,
      scope: row.scope,
      redirectUri: row.redirect_uri,
      codeChallenge: row.code_challenge,
      codeChallengeMethod: row.code_challenge_method,
      expiresAt: row.expires_at,
      consumedAt: row.consumed_at,
    };
  }

  async saveToken(
    jti: string,
    tokenType: 'access' | 'refresh',
    claims: OidcTokenClaims
  ): Promise<void> {
    // The revocation of a token is not taken away by writing the token
    // again.
    //
    // The write used to replace the row, and it wrote the revocation as
    // nothing — so the revocation of a token was destroyed the next time
    // that token was written, and the token was live again. And the
    // mirror of the key remembers it only when a key store is bound,
    // which it is not in the ordinary deployment.
    await this.d1
      .prepare(
        `INSERT INTO oidc_tokens
         (jti, token_type, client_id, user_id, email, name, role, scope, issued_at, expires_at, revoked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
         ON CONFLICT(jti) DO UPDATE SET
           token_type = excluded.token_type,
           client_id = excluded.client_id,
           user_id = excluded.user_id,
           email = excluded.email,
           name = excluded.name,
           role = excluded.role,
           scope = excluded.scope,
           issued_at = excluded.issued_at,
           expires_at = excluded.expires_at`
      )
      .bind(
        jti,
        tokenType,
        claims.aud,
        claims.sub,
        claims.email,
        claims.name,
        claims.role,
        claims.scope,
        new Date(claims.iat * 1000).toISOString(),
        new Date(claims.exp * 1000).toISOString()
      )
      .run();

    if (this.kv) {
      const ttl = Math.max(60, claims.exp - Math.floor(Date.now() / 1000));
      await this.kv.put(`token:${jti}`, 'active', { expirationTtl: ttl });
    }
  }

  async isTokenRevoked(jti: string): Promise<boolean> {
    if (this.kv) {
      const kvVal = await this.kv.get(`revoked:${jti}`);
      if (kvVal === '1') return true;
    }
    const row = await this.d1
      .prepare('SELECT revoked_at FROM oidc_tokens WHERE jti = ?')
      .bind(jti)
      .first<{ revoked_at: string | null }>();
    return Boolean(row?.revoked_at);
  }

  async revokeToken(jti: string): Promise<void> {
    const nowIso = new Date().toISOString();
    await this.d1
      .prepare('UPDATE oidc_tokens SET revoked_at = ? WHERE jti = ?')
      .bind(nowIso, jti)
      .run();
    if (this.kv) {
      await this.kv.put(`revoked:${jti}`, '1', { expirationTtl: 86400 * 14 });
      await this.kv.delete(`token:${jti}`);
    }
  }

  async saveWebhookEndpoint(ep: WebhookEndpointRecord, secretCipher: string): Promise<void> {
    await this.d1
      .prepare(
        `INSERT OR REPLACE INTO webhook_endpoints
         (id, workspace_id, url, events_json, secret_cipher, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        ep.id,
        ep.workspaceId,
        ep.url,
        JSON.stringify(ep.events),
        secretCipher,
        ep.active ? 1 : 0,
        ep.createdAt
      )
      .run();
  }

  /**
   * The endpoints of a workspace, with the secret of each of them.
   *
   * The secret is read back so a delivery can be signed with the secret of
   * the endpoint it names. The database keeps it encrypted.
   */
  async listWebhookEndpoints(
    workspaceId?: string
  ): Promise<Array<Omit<WebhookEndpointRecord, 'secret'> & { secretCipher: string }>> {
    const res = workspaceId
      ? await this.d1
          .prepare('SELECT id, workspace_id, url, events_json, secret_cipher, active, created_at FROM webhook_endpoints WHERE workspace_id = ? ORDER BY created_at DESC')
          .bind(workspaceId)
          .all<{
            id: string;
            workspace_id: string;
            url: string;
            events_json: string;
            secret_cipher: string;
            active: number;
            created_at: string;
          }>()
      : await this.d1
          .prepare('SELECT id, workspace_id, url, events_json, secret_cipher, active, created_at FROM webhook_endpoints ORDER BY created_at DESC')
          .all<{
            id: string;
            workspace_id: string;
            url: string;
            events_json: string;
            secret_cipher: string;
            active: number;
            created_at: string;
          }>();

    return (res.results ?? []).map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      url: r.url,
      events: JSON.parse(r.events_json) as string[],
      secretCipher: r.secret_cipher,
      active: r.active === 1,
      createdAt: r.created_at,
    }));
  }

  async saveWebhookDelivery(del: WebhookDeliveryRecord): Promise<void> {
    await this.d1
      .prepare(
        `INSERT OR REPLACE INTO webhook_deliveries
         (id, endpoint_id, workspace_id, direction, source, event_type, signature_valid, status_code, delivered, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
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
      )
      .run();
  }

  async listWebhookDeliveries(
    limit = 50,
    workspaceId?: string
  ): Promise<WebhookDeliveryRecord[]> {
    const safeLimit = Math.min(200, Math.max(1, limit));
    // The deliveries are of one workspace.
    //
    // They were of every workspace — so a caller of one workspace read
    // the whole body of the deliveries of every other workspace.
    const statement = workspaceId
      ? this.d1
          .prepare(
            'SELECT * FROM webhook_deliveries WHERE workspace_id = ? ORDER BY created_at DESC LIMIT ?'
          )
          .bind(workspaceId, safeLimit)
      : this.d1
          .prepare('SELECT * FROM webhook_deliveries ORDER BY created_at DESC LIMIT ?')
          .bind(safeLimit);
    const res = await statement.all<{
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
    }>();

    return (res.results ?? []).map((r) => ({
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

  async saveOtelSpans(spans: OtelSpanRecord[]): Promise<void> {
    for (const s of spans) {
      // The key of a span is the span and the trace of it.
      //
      // The span alone was the key — and a span is only unique inside
      // its trace. So two spans of two traces that happened to carry the
      // same identifier took each other's place, and one of them was
      // gone without a word.
      await this.d1
        .prepare(
          `INSERT OR REPLACE INTO otel_spans
           (span_id, trace_id, service_name, operation_name, status_code, duration_ms, attributes_json, recorded_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          s.spanId,
          s.traceId,
          s.serviceName,
          s.operationName,
          s.statusCode,
          s.durationMs,
          JSON.stringify(s.attributes),
          s.recordedAt
        )
        .run();
    }
  }

  async saveOtelMetrics(metrics: OtelMetricRecord[]): Promise<void> {
    for (const m of metrics) {
      await this.d1
        .prepare(
          `INSERT OR REPLACE INTO otel_metrics
           (id, service_name, metric_name, metric_value, unit, attributes_json, recorded_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          m.id,
          m.serviceName,
          m.metricName,
          m.metricValue,
          m.unit,
          JSON.stringify(m.attributes),
          m.recordedAt
        )
        .run();
    }
  }

  async saveOtelLogs(logs: OtelLogRecord[]): Promise<void> {
    for (const l of logs) {
      await this.d1
        .prepare(
          `INSERT OR REPLACE INTO otel_logs
           (id, service_name, severity, body, trace_id, attributes_json, recorded_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          l.id,
          l.serviceName,
          l.severity,
          l.body,
          l.traceId,
          JSON.stringify(l.attributes),
          l.recordedAt
        )
        .run();
    }
  }

  async listOtelLogs(limit = 50): Promise<OtelLogRecord[]> {
    const res = await this.d1
      .prepare('SELECT * FROM otel_logs ORDER BY recorded_at DESC LIMIT ?')
      .bind(limit)
      .all<{
        id: string;
        service_name: string;
        severity: string;
        body: string;
        trace_id: string;
        attributes_json: string;
        recorded_at: string;
      }>();

    return (res.results ?? []).map((r) => ({
      id: r.id,
      serviceName: r.service_name,
      severity: r.severity,
      body: r.body,
      traceId: r.trace_id,
      attributes: JSON.parse(r.attributes_json) as Record<string, unknown>,
      recordedAt: r.recorded_at,
    }));
  }

  async getDxSummary() {
    // The summary is counted from every span, not from the ones that are
    // shown.
    //
    // It used to be counted from the last two hundred, so the numbers were
    // smaller the more spans there were — and the store in memory counted
    // them all, so the same workspace reported two different numbers
    // depending on where its spans were held.
    const counted = await this.d1
      .prepare(
        `SELECT COUNT(*) AS total_spans,
                SUM(CASE WHEN status_code = 'ERROR' THEN 1 ELSE 0 END) AS error_spans,
                COALESCE(AVG(duration_ms), 0) AS avg_latency_ms,
                SUM(CASE WHEN operation_name LIKE 'agent.turn%' THEN 1 ELSE 0 END) AS agent_turns,
                SUM(CASE WHEN operation_name LIKE 'agent.tool%' THEN 1 ELSE 0 END) AS tool_invocations
         FROM otel_spans`
      )
      .first<{
        total_spans: number;
        error_spans: number;
        avg_latency_ms: number;
        agent_turns: number;
        tool_invocations: number;
      }>();

    const res = await this.d1
      .prepare('SELECT * FROM otel_spans ORDER BY recorded_at DESC LIMIT 200')
      .all<{
        span_id: string;
        trace_id: string;
        service_name: string;
        operation_name: string;
        status_code: 'OK' | 'ERROR';
        duration_ms: number;
        attributes_json: string;
        recorded_at: string;
      }>();

    const spanRows = res.results ?? [];
    const totalSpans = Number(counted?.total_spans ?? spanRows.length);
    const errorSpans = Number(counted?.error_spans ?? 0);
    const avgLatencyMs =
      totalSpans > 0
        ? Math.round(Number(counted?.avg_latency_ms ?? 0) * 100) / 100
        : 0;
    const agentTurns = Number(counted?.agent_turns ?? 0);
    const toolInvocations = Number(counted?.tool_invocations ?? 0);

    const tokenRow = await this.d1
      .prepare(
        "SELECT COALESCE(SUM(metric_value), 0) AS total FROM otel_metrics WHERE metric_name = 'agent.tokens.total'"
      )
      .first<{ total: number }>();

    const services = await this.d1
      .prepare('SELECT DISTINCT service_name FROM otel_spans')
      .all<{ service_name: string }>();
    const servicesActive = (services.results ?? []).map((row) => row.service_name);
    return {
      totalSpans,
      errorSpans,
      errorRatePct: totalSpans > 0 ? Math.round((errorSpans / totalSpans) * 10000) / 100 : 0,
      avgLatencyMs,
      agentTurns,
      toolInvocations,
      totalTokens: Number(tokenRow?.total ?? 0),
      servicesActive,
      recentSpans: spanRows.slice(0, 20).map((r) => ({
        spanId: r.span_id,
        traceId: r.trace_id,
        serviceName: r.service_name,
        operationName: r.operation_name,
        statusCode: r.status_code,
        durationMs: r.duration_ms,
        attributes: JSON.parse(r.attributes_json || '{}') as Record<string, unknown>,
        recordedAt: r.recorded_at,
      })),
    };
  }

  async upsertBrainTasks(tasks: SyncedBrainTask[]): Promise<{ applied: number; ignoredStale: number }> {
    let applied = 0;
    let ignoredStale = 0;

    for (const t of tasks) {
      // A clock that is not a clock is refused.
      //
      // It used to be stored, so a task with a malformed clock came back
      // in the pull and was handed to every client — while the Go plane
      // refused it.
      if (!parseHlc(t.hlc)) {
        ignoredStale += 1;
        continue;
      }

      // The write is the one that decides.
      //
      // It used to be read and then written — so two devices that pushed
      // at the same time both found the task free, and the one that was
      // older won. The clock of the task decides which one is newer, and
      // the check has to be part of the write — so the older one is
      // refused by the write itself.
      //
      // The order of the clocks is the order of their text: the
      // milliseconds and the counter have a fixed width, so the text
      // order of the two of them is the numeric order, and the device
      // breaks the tie by its bytes — which is the order of its text as
      // well.
      const result = await this.d1
        .prepare(
          `INSERT INTO brain_synced_tasks
           (task_id, title, status, priority, domain, world_slug, owner, depends_on_json, tags_json, content_hash, hlc, device_id, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(task_id) DO UPDATE SET
             title = excluded.title,
             status = excluded.status,
             priority = excluded.priority,
             domain = excluded.domain,
             world_slug = excluded.world_slug,
             owner = excluded.owner,
             depends_on_json = excluded.depends_on_json,
             tags_json = excluded.tags_json,
             content_hash = excluded.content_hash,
             hlc = excluded.hlc,
             device_id = excluded.device_id,
             updated_at = excluded.updated_at
           WHERE excluded.hlc > brain_synced_tasks.hlc`
        )
        .bind(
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
        )
        .run();

      // The write tells whether it happened.
      //
      // The rows that changed are what the write reports, so the number
      // that is answered is the number of tasks that were really written.
      const changed = Number(
        (result as unknown as { meta?: { changes?: number } })?.meta?.changes ?? 0
      );
      if (changed > 0) {
        applied += 1;
      } else {
        ignoredStale += 1;
      }
    }

    return { applied, ignoredStale };
  }

  async pullBrainTasks(sinceHlc?: string): Promise<SyncedBrainTask[]> {
    const res = await this.d1
      .prepare('SELECT * FROM brain_synced_tasks ORDER BY hlc ASC')
      .all<{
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
      }>();

    const mapped: SyncedBrainTask[] = (res.results ?? []).map((r) => ({
      taskId: r.task_id,
      title: r.title,
      status: r.status,
      priority: r.priority,
      domain: r.domain,
      worldSlug: r.world_slug,
      owner: r.owner,
      dependsOn: JSON.parse(r.depends_on_json || '[]') as string[],
      tags: JSON.parse(r.tags_json || '[]') as string[],
      contentHash: r.content_hash,
      hlc: r.hlc,
      deviceId: r.device_id,
      updatedAt: r.updated_at,
    }));

    // The tasks are ordered by their clock, whether there is a cursor or
    // not.
    //
    // The order of the database is the order of the text, and the order of
    // the text is not the order of the clock — so the same three tasks
    // came back in a different order depending on which storage answered.
    const ordered = mapped.sort((a, b) => compareHlc(a.hlc, b.hlc));
    if (!sinceHlc) return ordered;
    return ordered.filter((t) => compareHlc(t.hlc, sinceHlc) > 0);
  }
}
