import type {
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgeGraphSnapshot,
  ObservabilityTracesResponse,
  OtelSpanRecord,
  OtelTraceGroup,
  TelemetryPlane,
  TraceparentContext,
} from '@craft/ts-types';

export type {
  OtelSpanRecord,
  OtelTraceGroup,
  ObservabilityTracesResponse,
  TelemetryPlane,
  TraceparentContext,
};

const TRACEPARENT_RE = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i;

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function generateTraceId(): string {
  return randomHex(16);
}

export function generateSpanId(): string {
  return randomHex(8);
}

export function parseTraceparent(header: string | undefined | null): TraceparentContext | null {
  if (!header || typeof header !== 'string') return null;
  const trimmed = header.trim();
  const match = TRACEPARENT_RE.exec(trimmed);
  if (!match) return null;
  const traceId = match[1].toLowerCase();
  const spanId = match[2].toLowerCase();
  const traceFlags = match[3].toLowerCase();
  if (/^0+$/.test(traceId) || /^0+$/.test(spanId)) return null;
  return {
    traceId,
    spanId,
    traceFlags,
    header: `00-${traceId}-${spanId}-${traceFlags}`,
  };
}

export function generateTraceparent(parentHeader?: string | null): TraceparentContext {
  const parent = parseTraceparent(parentHeader);
  const traceId = parent?.traceId ?? generateTraceId();
  const spanId = generateSpanId();
  const traceFlags = parent?.traceFlags ?? '01';
  return {
    traceId,
    spanId,
    parentSpanId: parent?.spanId,
    traceFlags,
    header: `00-${traceId}-${spanId}-${traceFlags}`,
  };
}

export class CraftTelemetryCollector {
  private readonly maxSpans: number;
  private spans: OtelSpanRecord[] = [];
  /**
   * The spans the server itself measured.
   *
   * They are held apart from the spans that a client offered — so a
   * client cannot put a span among them, whatever it writes in it.
   *
   * It used to be one list for both — and the metrics counted a span by
   * the name of its plane, which is a field the client chooses. So a
   * client could offer a span that said it was the server, and the
   * metrics counted it as a request the server had handled.
   */
  private serverSpans: OtelSpanRecord[] = [];

  constructor(maxSpans = 500) {
    this.maxSpans = Math.max(50, maxSpans);
  }

  recordSpan(input: Omit<OtelSpanRecord, 'recordedAt'> & { recordedAt?: string }): OtelSpanRecord {
    const span: OtelSpanRecord = {
      ...input,
      durationMs: Math.max(0, Math.round(input.durationMs * 100) / 100),
      recordedAt: input.recordedAt ?? new Date().toISOString(),
    };
    this.spans.unshift(span);
    if (this.spans.length > this.maxSpans) {
      this.spans.length = this.maxSpans;
    }
    return span;
  }

  /**
   * Records a span that the server itself measured.
   *
   * The span is held apart from the spans a client offers — so it is
   * the span of the server, and nothing can make it another.
   */
  recordServerSpan(
    input: Omit<OtelSpanRecord, 'recordedAt'> & { recordedAt?: string }
  ): OtelSpanRecord {
    const span = this.recordSpan(input);
    this.serverSpans.unshift(span);
    if (this.serverSpans.length > this.maxSpans) {
      this.serverSpans.length = this.maxSpans;
    }
    return span;
  }

  /**
   * The spans that the server itself measured.
   *
   * A span that was offered by a client is not one of them — whatever
   * the client wrote in it. So the metrics cannot be forged.
   */
  listServerSpans(limit = 120): OtelSpanRecord[] {
    return this.serverSpans.slice(0, Math.max(1, limit));
  }

  ingestSpans(incoming: OtelSpanRecord[]): number {
    let accepted = 0;
    for (const span of incoming) {
      if (!span || !span.traceId || !span.spanId || !span.operationName) continue;
      this.recordSpan(span);
      accepted += 1;
    }
    return accepted;
  }

  drainSpans(limit = 50): OtelSpanRecord[] {
    if (this.spans.length === 0) return [];
    const count = Math.min(limit, this.spans.length);
    const out = this.spans.slice(0, count);
    this.spans = this.spans.slice(count);
    return out;
  }

  listRecentSpans(limit = 120, plane?: string): OtelSpanRecord[] {
    const filtered = plane ? this.spans.filter((s) => s.plane === plane) : this.spans;
    return filtered.slice(0, Math.max(1, limit));
  }

  getTracesSummary(limit = 30, plane?: string): ObservabilityTracesResponse {
    const source = plane ? this.spans.filter((s) => s.plane === plane) : this.spans;
    const totalSpans = source.length;
    const errorSpans = source.filter((s) => s.statusCode === 'ERROR').length;

    const durations = source.map((s) => s.durationMs).sort((a, b) => a - b);
    const avgLatencyMs =
      durations.length > 0
        ? Math.round((durations.reduce((sum, v) => sum + v, 0) / durations.length) * 100) / 100
        : 0;
    // The ninety-fifth percentile is the value at the rank of the
    // ninety-five per cent.
    //
    // The index used to be the number of the spans times ninety-five per
    // cent — which is a rank that starts at one, and it was used as an
    // index that starts at zero. So the value that was reported was one
    // step higher than the percentile, and the smallest of them was the
    // largest of all.
    const p95Idx =
      durations.length > 0 ? Math.min(durations.length - 1, Math.ceil(durations.length * 0.95) - 1) : 0;
    const p95LatencyMs = durations.length > 0 ? durations[p95Idx] : 0;

    const activePlanesSet = new Set<string>();
    const groupMap = new Map<string, OtelSpanRecord[]>();
    for (const span of source) {
      activePlanesSet.add(span.plane);
      const list = groupMap.get(span.traceId) ?? [];
      list.push(span);
      groupMap.set(span.traceId, list);
    }

    const traces: OtelTraceGroup[] = [];
    for (const [traceId, groupSpans] of groupMap.entries()) {
      const sorted = [...groupSpans].sort((a, b) => a.startTimeIso.localeCompare(b.startTimeIso));
      const root = sorted.find((s) => !s.parentSpanId) ?? sorted[0];
      const planes = Array.from(new Set(sorted.map((s) => s.plane)));
      const maxDuration = sorted.reduce((m, s) => Math.max(m, s.durationMs), 0);
      traces.push({
        traceId,
        rootOperation: root.operationName,
        startedAt: sorted[0].startTimeIso,
        totalDurationMs: maxDuration,
        spanCount: sorted.length,
        errorCount: sorted.filter((s) => s.statusCode === 'ERROR').length,
        planes,
        spans: sorted,
      });
      if (traces.length >= limit) break;
    }

    const recentSpans = source.slice(0, Math.min(100, Math.max(20, limit * 2)));
    const listed = new Set<string>();
    for (const trace of traces) {
      for (const span of trace.spans) listed.add(span.spanId);
    }
    for (const span of recentSpans) listed.add(span.spanId);

    return {
      totalSpans,
      errorSpans,
      avgLatencyMs,
      p95LatencyMs,
      activePlanes: Array.from(activePlanesSet),
      traces,
      recentSpans,
      // How many of the spans are not listed.
      //
      // The totals are counted over every span, while the traces and the
      // recent spans are a view of them — so the two could disagree
      // without anybody being told how many were left out.
      unlistedSpans: Math.max(0, totalSpans - listed.size),
    };
  }
}

export function createTelemetryCollector(maxSpans = 500): CraftTelemetryCollector {
  return new CraftTelemetryCollector(maxSpans);
}

export const browserTelemetryCollector = new CraftTelemetryCollector(200);

export function getKnowledgeNodeNeighborhood(
  snapshot: KnowledgeGraphSnapshot,
  nodeId: string
): {
  node: KnowledgeGraphNode | undefined;
  incoming: KnowledgeGraphEdge[];
  outgoing: KnowledgeGraphEdge[];
  neighbors: KnowledgeGraphNode[];
} {
  const nodeMap = new Map<string, KnowledgeGraphNode>(snapshot.nodes.map((n) => [n.id, n]));
  const node = nodeMap.get(nodeId);
  const incoming = snapshot.edges.filter((e) => e.to === nodeId);
  const outgoing = snapshot.edges.filter((e) => e.from === nodeId);
  const neighborIds = new Set<string>([
    ...incoming.map((e) => e.from),
    ...outgoing.map((e) => e.to),
  ]);
  const neighbors = Array.from(neighborIds)
    .map((id) => nodeMap.get(id))
    .filter((n): n is KnowledgeGraphNode => Boolean(n));
  return { node, incoming, outgoing, neighbors };
}
