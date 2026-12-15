import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  GitBranch,
  Layers,
  RefreshCw,
  Send,
} from 'lucide-react';
import { useTranslation } from '@craft/ts-addon-i18n';
import { craftQueryKeys, useCraftSdk } from '@craft/sdk';
import { AccessibleSvgNode, CraftPagination } from '@craft/ui';
import {
  browserTelemetryCollector,
  getKnowledgeNodeNeighborhood,
} from '@craft/ts-observability';
import type {
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgeGraphSnapshot,
  KnowledgeNodeKind,
  ObservabilityTracesResponse,
  OtelSpanRecord,
  OtelTraceGroup,
} from '@craft/ts-types';
import {
  CraftAccordion,
  CraftBarChart,
  CraftBreadcrumbs,
  CraftButton,
  CraftDonutChart,
  CraftPanel,
  CraftSearchInput,
  CraftTimeline,
  SegmentedTabs,
  WorldKpiStrip,
  type ChartDatum,
} from '@craft/ui';

const NODE_KINDS: Array<'all' | KnowledgeNodeKind> = [
  'all',
  'app',
  'service',
  'package',
  'model',
  'function',
  'route',
  'world',
  'character',
  'avatar',
  'contract',
];

const PLANE_FILTERS = [
  'all',
  'browser-web',
  'ts-api',
  'sqlite-orm',
  'go-control-plane',
  'rs-compute',
] as const;

export interface ObservatoryTelemetryViewProps {
  onNotify: (msg: string) => void;
  onNavigateWorld?: (slug: string) => void;
}


/**
 * Merges the spans of this browser tab into the ones the server recorded.
 *
 * The server knows about the request it handled; the browser knows about the
 * request it made. A trace is only complete when both are shown, so the two
 * sets are joined by their trace id rather than one replacing the other.
 */
function mergeBrowserSpans(
  fromServer: ObservabilityTracesResponse,
  browserSpans: readonly OtelSpanRecord[]
): ObservabilityTracesResponse {
  if (browserSpans.length === 0) return fromServer;

  const known = new Set<string>();
  const allSpans: OtelSpanRecord[] = [];

  for (const trace of fromServer.traces) {
    for (const span of trace.spans) {
      known.add(span.spanId);
      allSpans.push(span);
    }
  }

  // A span the server already has is not counted twice.
  const fresh = browserSpans.filter((span) => !known.has(span.spanId));
  if (fresh.length === 0) return fromServer;

  const groupMap = new Map<string, OtelSpanRecord[]>();
  for (const span of allSpans) {
    const group = groupMap.get(span.traceId) ?? [];
    group.push(span);
    groupMap.set(span.traceId, group);
  }
  for (const span of fresh) {
    const group = groupMap.get(span.traceId) ?? [];
    group.push(span);
    groupMap.set(span.traceId, group);
  }

  const traces: OtelTraceGroup[] = [];
  for (const [traceId, spans] of groupMap.entries()) {
    const sorted = [...spans].sort((a, b) => a.startTimeIso.localeCompare(b.startTimeIso));
    const root = sorted.find((s) => !s.parentSpanId) ?? sorted[0];
    traces.push({
      traceId,
      rootOperation: root.operationName,
      startedAt: sorted[0].startTimeIso,
      totalDurationMs: sorted.reduce((m, s) => Math.max(m, s.durationMs), 0),
      spanCount: sorted.length,
      errorCount: sorted.filter((s) => s.statusCode === 'ERROR').length,
      planes: Array.from(new Set(sorted.map((s) => s.plane))),
      spans: sorted,
    });
  }
  traces.sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  const durations = allSpans
    .concat(fresh)
    .map((s) => s.durationMs)
    .sort((a, b) => a - b);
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

  const merged = allSpans.concat(fresh);
  return {
    totalSpans: merged.length,
    errorSpans: merged.filter((s) => s.statusCode === 'ERROR').length,
    avgLatencyMs:
      durations.length > 0
        ? Math.round((durations.reduce((sum, v) => sum + v, 0) / durations.length) * 100) / 100
        : 0,
    p95LatencyMs: durations.length > 0 ? durations[p95Idx] : 0,
    activePlanes: Array.from(new Set(merged.map((s) => s.plane))),
    traces,
    recentSpans: merged.slice(0, 100),
  };
}

export function ObservatoryTelemetryView({
  onNotify,
  onNavigateWorld,
}: ObservatoryTelemetryViewProps) {
  const sdk = useCraftSdk();
  const qc = useQueryClient();
  const { t } = useTranslation();

  const [subTab, setSubTab] = useState<'graph' | 'traces'>('graph');
  const [kindFilter, setKindFilter] = useState<'all' | KnowledgeNodeKind>('all');
  const [nodeSearch, setNodeSearch] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodePage, setNodePage] = useState(1);
  const [nodePageSize, setNodePageSize] = useState(80);
  const [planeFilter, setPlaneFilter] = useState<string>('all');

  const graphQuery = useQuery<KnowledgeGraphSnapshot>({
    queryKey: craftQueryKeys.observatory.graph(),
    queryFn: async () => {
      // The server indexes the monorepo itself, so the graph shows the
      // workspaces, packages, routes and worlds that really exist rather
      // than the few the panel can describe on its own.
      return sdk.observability.getInventoryGraph();
    },
    staleTime: 30_000,
  });

  const tracesQuery = useQuery<ObservabilityTracesResponse>({
    queryKey: craftQueryKeys.observatory.traces(planeFilter),
    queryFn: async () => {
      // The server records a span for every request it handles, so the panel
      // shows the traffic that really happened rather than a description of a
      // boot that never took place.
      const fromServer = await sdk.observability.getTraces({
        limit: 40,
        plane: planeFilter === 'all' ? undefined : planeFilter,
      });

      // The browser collector holds the spans of this tab only. They are
      // merged in so the panel shows the round trip, not one side of it.
      const browserSpans = browserTelemetryCollector.listRecentSpans(40);
      if (browserSpans.length === 0) return fromServer;

      const merged = mergeBrowserSpans(fromServer, browserSpans);
      return merged;
    },
    refetchInterval: 8_000,
  });

  const refreshGraphMutation = useMutation({
    mutationFn: async () => {
      // The refresh rebuilds the index on the server, so the panel shows what
      // the working tree looks like now.
      return sdk.observability.getInventoryGraph(true);
    },
    onSuccess: (snapshot: KnowledgeGraphSnapshot) => {
      qc.setQueryData(['craft', 'observatory', 'graph'], snapshot);
      onNotify(
        `Graphypie re-indexed: ${snapshot.stats.totalNodes} nodes · ${snapshot.stats.totalEdges} edges`
      );
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : 'Graph re-index failed'),
  });

  const flushSpansMutation = useMutation({
    mutationFn: async () => {
      // The browser spans go into the collector the panel reads from, so a
      // flushed span shows up in the traces instead of leaving the tab.
      const spans = browserTelemetryCollector.listRecentSpans(50);
      const res = await sdk.observability.ingestSpans(spans);
      return { accepted: res.accepted };
    },
    onSuccess: (res: { accepted: number }) => {
      qc.invalidateQueries({ queryKey: craftQueryKeys.observatory.traces() });
      onNotify(`Flushed ${res.accepted} browser OpenTelemetry spans to SQLite collector.`);
    },
    onError: (err) => onNotify(err instanceof Error ? err.message : 'Telemetry flush failed'),
  });

  const snapshot = graphQuery.data;
  const tracesData = tracesQuery.data;

  const filteredNodes = useMemo(() => {
    if (!snapshot) return [];
    const q = nodeSearch.trim().toLowerCase();
    return snapshot.nodes.filter((n: KnowledgeGraphNode) => {
      if (kindFilter !== 'all' && n.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        n.label.toLowerCase().includes(q) ||
        n.id.toLowerCase().includes(q) ||
        n.group.toLowerCase().includes(q) ||
        (n.filePath ?? '').toLowerCase().includes(q)
      );
    });
  }, [snapshot, kindFilter, nodeSearch]);

  const nodePageCount = Math.max(1, Math.ceil(filteredNodes.length / nodePageSize));
  const pagedNodes = useMemo(
    () =>
      filteredNodes.slice(
        (nodePage - 1) * nodePageSize,
        (nodePage - 1) * nodePageSize + nodePageSize
      ),
    [filteredNodes, nodePage, nodePageSize]
  );

  // A new filter starts at the first page again.
  useEffect(() => {
    setNodePage(1);
  }, [kindFilter, nodeSearch]);

  // The trace list is capped for the panel. The count of the traces that are
  // not listed is stated rather than the list silently cut short.
  const TRACE_LIST_LIMIT = 15;
  const visibleTraces = useMemo(
    () => (tracesData?.traces ?? []).slice(0, TRACE_LIST_LIMIT),
    [tracesData]
  );
  const hiddenTraces = Math.max(0, (tracesData?.traces?.length ?? 0) - visibleTraces.length);

  const activeNode: KnowledgeGraphNode | null = useMemo(() => {
    if (!snapshot) return null;
    if (selectedNodeId) {
      return (
        snapshot.nodes.find((n: KnowledgeGraphNode) => n.id === selectedNodeId) ??
        filteredNodes[0] ??
        null
      );
    }
    return filteredNodes[0] ?? snapshot.nodes[0] ?? null;
  }, [snapshot, selectedNodeId, filteredNodes]);

  const nodeMap = useMemo(() => {
    if (!snapshot) return new Map<string, KnowledgeGraphNode>();
    return new Map<string, KnowledgeGraphNode>(snapshot.nodes.map((n) => [n.id, n]));
  }, [snapshot]);

  const neighborhood = useMemo(() => {
    if (!snapshot || !activeNode) return null;
    return getKnowledgeNodeNeighborhood(snapshot, activeNode.id);
  }, [snapshot, activeNode]);

  const architectureRingNodes = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.nodes
      .filter(
        (n: KnowledgeGraphNode) =>
          n.kind === 'app' || n.kind === 'service' || n.kind === 'package'
      )
      .slice(0, 28);
  }, [snapshot]);

  const architectureRingEdges = useMemo(() => {
    if (!snapshot) return [];
    const visibleIds = new Set(architectureRingNodes.map((n: KnowledgeGraphNode) => n.id));
    return snapshot.edges.filter(
      (e: KnowledgeGraphEdge) => visibleIds.has(e.from) && visibleIds.has(e.to)
    );
  }, [snapshot, architectureRingNodes]);

  const planeChartData: ChartDatum[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const sp of tracesData?.recentSpans ?? []) {
      counts.set(sp.plane, (counts.get(sp.plane) ?? 0) + 1);
    }
    const tones: Array<ChartDatum['tone']> = ['accent', 'acid', 'ink', 'muted', 'danger'];
    return Array.from(counts.entries()).map(([label, value], idx) => ({
      label,
      value,
      tone: tones[idx % tones.length],
    }));
  }, [tracesData]);

  const latencyBarData: ChartDatum[] = useMemo(() => {
    const groups = new Map<string, { total: number; count: number }>();
    for (const sp of tracesData?.recentSpans ?? []) {
      const cur = groups.get(sp.plane) ?? { total: 0, count: 0 };
      cur.total += sp.durationMs;
      cur.count += 1;
      groups.set(sp.plane, cur);
    }
    return Array.from(groups.entries()).map(([label, stat]) => ({
      label,
      value: Math.round((stat.total / Math.max(1, stat.count)) * 10) / 10,
      tone: stat.total / Math.max(1, stat.count) > 25 ? 'danger' : 'accent',
    }));
  }, [tracesData]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <CraftBreadcrumbs
          items={[
            {
              label: 'Observatory',
              onClick: onNavigateWorld ? () => onNavigateWorld('observatory') : undefined,
            },
            { label: subTab === 'graph' ? t('observatory.tabGraph') : t('observatory.tabTraces') },
          ]}
        />

        <div className="flex items-center gap-2 flex-wrap">
          <CraftButton
            variant="paper"
            size="sm"
            disabled={refreshGraphMutation.isPending}
            onClick={() => refreshGraphMutation.mutate()}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('observatory.refreshGraph')}</span>
          </CraftButton>
          <CraftButton
            variant="acid"
            size="sm"
            disabled={flushSpansMutation.isPending}
            onClick={() => flushSpansMutation.mutate()}
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('observatory.flushSpans')}</span>
          </CraftButton>
        </div>
      </div>

      <SegmentedTabs
        ariaLabel="Observatory Telemetry Views"
        activeId={subTab}
        onChange={(id: string) => setSubTab(id as 'graph' | 'traces')}
        items={[
          {
            id: 'graph',
            label: t('observatory.tabGraph'),
            count: snapshot?.stats.totalNodes,
          },
          {
            id: 'traces',
            label: t('observatory.tabTraces'),
            count: tracesData?.totalSpans,
          },
        ]}
      />

      {subTab === 'graph' ? (
        <div className="space-y-5">
          <WorldKpiStrip
            metrics={[
              {
                label: t('observatory.totalNodes'),
                value: snapshot?.stats.totalNodes ?? '…',
                detail: `${snapshot?.stats.byKind?.function ?? 0} exported functions`,
              },
              {
                label: t('observatory.totalEdges'),
                value: snapshot?.stats.totalEdges ?? '…',
                detail: `${snapshot?.stats.byKind?.model ?? 0} ORM models · ${snapshot?.stats.byKind?.route ?? 0} routes`,
              },
              {
                label: t('observatory.anomalies'),
                value: snapshot?.stats.anomaliesCount ?? 0,
                detail: 'Static AST & tier checks',
                accent: (snapshot?.stats.anomaliesCount ?? 0) > 0,
              },
              {
                label: t('observatory.cycles'),
                value: snapshot?.stats.cyclesCount ?? 0,
                detail: '4-Tier package DAG',
                accent: (snapshot?.stats.cyclesCount ?? 0) > 0,
              },
            ]}
          />

          {snapshot && snapshot.anomalies.length > 0 ? (
            <CraftPanel
              title={t('observatory.anomalies')}
              subtitle="Boundary violations or broken registry references discovered by graph-index"
              headerAction={<AlertTriangle className="w-4 h-4 text-rust dark:text-signal" />}
            >
              <ul className="divide-y divide-[var(--craft-border)]/20 font-mono text-xs">
                {snapshot.anomalies.length > 12 ? (
                  <li className="px-3 py-2 font-mono text-[10.5px] text-[var(--craft-muted)]">
                    {snapshot.anomalies.length - 12} more anomalies are not listed
                  </li>
                ) : null}
                {snapshot.anomalies.slice(0, 12).map((anom) => (
                  <li key={anom.id} className="py-2 flex items-start justify-between gap-3">
                    <div>
                      <span className="font-bold text-rust dark:text-signal">{anom.code}</span>
                      <span className="mx-2 text-[var(--craft-muted)]">·</span>
                      <span className="text-[var(--craft-text)]">{anom.message}</span>
                    </div>
                    <span className="uppercase text-[10px] font-bold text-[var(--craft-muted)] shrink-0">
                      {anom.severity}
                    </span>
                  </li>
                ))}
              </ul>
            </CraftPanel>
          ) : null}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-7 space-y-4">
              <CraftPanel
                title="Hardware-Slot Dependency Topology (Apps / Services / Packages)"
                subtitle="Click any node to trace upstream dependents and downstream imports"
                headerAction={<GitBranch className="w-4 h-4 text-signal" />}
              >
                <ArchitectureGraphSvg
                  nodes={architectureRingNodes}
                  edges={architectureRingEdges}
                  selectedId={activeNode?.id ?? null}
                  onSelectNode={setSelectedNodeId}
                />
              </CraftPanel>

              <CraftPanel
                title="Monorepo Inventory Explorer"
                subtitle={`${filteredNodes.length} matching entities across ${snapshot?.stats.totalNodes ?? 0} total`}
              >
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <CraftSearchInput
                      value={nodeSearch}
                      onChange={setNodeSearch}
                      placeholder={t('observatory.searchNodePlaceholder')}
                      ariaLabel={t('observatory.searchNodePlaceholder')}
                      className="flex-1"
                    />
                    <select
                      aria-label={t('observatory.filterKind')}
                      value={kindFilter}
                      onChange={(e) => setKindFilter(e.target.value as 'all' | KnowledgeNodeKind)}
                      className="px-2.5 py-2 min-h-[38px] bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)] font-mono text-xs cursor-pointer"
                    >
                      {NODE_KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                          {kind} ({kind === 'all' ? snapshot?.stats.totalNodes ?? 0 : snapshot?.stats.byKind?.[kind] ?? 0})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="max-h-[360px] overflow-y-auto border border-[var(--craft-border)]/30 divide-y divide-[var(--craft-border)]/15">
                    {pagedNodes.map((node) => {
                      const isActive = activeNode?.id === node.id;
                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => setSelectedNodeId(node.id)}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-acid text-ink'
                              : 'hover:bg-[var(--craft-surface-alt)] text-[var(--craft-text)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-xs font-bold truncate">{node.label}</div>
                            <div
                              className={`font-mono text-[10.5px] truncate ${
                                isActive ? 'text-ink/75' : 'text-[var(--craft-muted)]'
                              }`}
                            >
                              {node.kind} · {node.group}
                              {node.filePath ? ` · ${node.filePath}` : ''}
                            </div>
                          </div>
                          <span className="font-mono text-[10px] font-bold uppercase shrink-0">
                            {node.language ?? node.kind}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {filteredNodes.length > nodePageSize ? (
                    <CraftPagination
                      page={nodePage}
                      pageSize={nodePageSize}
                      total={filteredNodes.length}
                      totalPages={nodePageCount}
                      pageSizeOptions={[25, 50, 80, 200]}
                      onPageChange={setNodePage}
                      onPageSizeChange={(size) => {
                        setNodePageSize(size);
                        setNodePage(1);
                      }}
                      rowsPerPageLabel="Nodes"
                    />
                  ) : null}
                </div>
              </CraftPanel>
            </div>

            <div className="xl:col-span-5">
              <CraftPanel
                title={t('observatory.neighborhoodTitle')}
                subtitle={activeNode ? `${activeNode.kind} · ${activeNode.id}` : undefined}
                headerAction={<Layers className="w-4 h-4 text-signal" />}
              >
                {activeNode && neighborhood ? (
                  <div className="space-y-4">
                    <div className="p-3 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)]/35 space-y-1">
                      <div className="font-display font-bold text-base text-[var(--craft-text)]">
                        {activeNode.label}
                      </div>
                      <div className="font-mono text-xs text-[var(--craft-muted)]">
                        {activeNode.kind} / {activeNode.group}
                        {activeNode.tier !== undefined ? ` / Tier ${activeNode.tier}` : ''}
                      </div>
                      {activeNode.filePath ? (
                        <div className="font-mono text-[11px] text-rust dark:text-acid break-all">
                          {activeNode.filePath}
                        </div>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <div className="font-mono text-xs font-bold text-[var(--craft-text)]">
                        {t('observatory.outgoingEdges')} ({neighborhood.outgoing.length})
                      </div>
                      {neighborhood.outgoing.length === 0 ? (
                        <p className="text-xs text-[var(--craft-muted)]">No outgoing dependencies.</p>
                      ) : (
                        <ul className="divide-y divide-[var(--craft-border)]/15 border border-[var(--craft-border)]/25 max-h-48 overflow-y-auto">
                          {neighborhood.outgoing.map((edge) => {
                            const targetNode = nodeMap.get(edge.to);
                            return (
                              <li key={edge.id}>
                                <button
                                  type="button"
                                  onClick={() => targetNode && setSelectedNodeId(targetNode.id)}
                                  className="w-full px-3 py-1.5 text-left font-mono text-xs flex items-center justify-between gap-2 hover:bg-[var(--craft-surface-alt)] cursor-pointer"
                                >
                                  <span className="truncate">{targetNode?.label ?? edge.to}</span>
                                  <span className="text-[10px] text-rust dark:text-acid shrink-0">
                                    {edge.kind}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="font-mono text-xs font-bold text-[var(--craft-text)]">
                        {t('observatory.incomingEdges')} ({neighborhood.incoming.length})
                      </div>
                      {neighborhood.incoming.length === 0 ? (
                        <p className="text-xs text-[var(--craft-muted)]">No incoming dependents.</p>
                      ) : (
                        <ul className="divide-y divide-[var(--craft-border)]/15 border border-[var(--craft-border)]/25 max-h-48 overflow-y-auto">
                          {neighborhood.incoming.map((edge) => {
                            const sourceNode = nodeMap.get(edge.from);
                            return (
                              <li key={edge.id}>
                                <button
                                  type="button"
                                  onClick={() => sourceNode && setSelectedNodeId(sourceNode.id)}
                                  className="w-full px-3 py-1.5 text-left font-mono text-xs flex items-center justify-between gap-2 hover:bg-[var(--craft-surface-alt)] cursor-pointer"
                                >
                                  <span className="truncate">{sourceNode?.label ?? edge.from}</span>
                                  <span className="text-[10px] text-[var(--craft-muted)] shrink-0">
                                    {edge.kind}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-[var(--craft-muted)]">{t('observatory.noNodeSelected')}</p>
                )}
              </CraftPanel>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <WorldKpiStrip
            metrics={[
              {
                label: t('observatory.totalSpans'),
                value: tracesData?.totalSpans ?? 0,
                detail: `${tracesData?.activePlanes.length ?? 0} active planes`,
              },
              {
                label: t('observatory.avgLatency'),
                value: `${tracesData?.avgLatencyMs ?? 0} ms`,
                detail: 'Across distributed planes',
              },
              {
                label: t('observatory.p95Latency'),
                value: `${tracesData?.p95LatencyMs ?? 0} ms`,
                detail: '95th percentile response',
              },
              {
                label: t('observatory.errorSpans'),
                value: tracesData?.errorSpans ?? 0,
                detail: 'W3C traceparent correlated',
                accent: (tracesData?.errorSpans ?? 0) > 0,
              },
            ]}
          />

          <div className="flex items-center gap-2 flex-wrap font-mono text-xs">
            <span className="text-[var(--craft-muted)]">{t('observatory.planeFilter')}:</span>
            {PLANE_FILTERS.map((plane) => (
              <button
                key={plane}
                type="button"
                onClick={() => setPlaneFilter(plane)}
                className={`px-2.5 py-1 border rounded-[3px] cursor-pointer transition-colors ${
                  planeFilter === plane
                    ? 'bg-ink text-warm border-ink dark:bg-signal dark:text-ink dark:border-signal'
                    : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/45 hover:border-signal'
                }`}
              >
                {plane}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <CraftPanel
              title="Spans by Hardware Plane"
              subtitle="Distributed telemetry across Browser, Fastify, SQLite ORM, Go, and Rust"
              headerAction={<Activity className="w-4 h-4 text-signal" />}
            >
              {planeChartData.length > 0 ? (
                <CraftDonutChart
                  segments={planeChartData}
                  centerValue={tracesData?.totalSpans ?? 0}
                  centerLabel="Spans"
                />
              ) : (
                <p className="text-xs text-[var(--craft-muted)]">{t('observatory.noTracesYet')}</p>
              )}
            </CraftPanel>

            <CraftPanel title="Average Plane Latency (ms)" subtitle="Computed from recent OTel spans">
              {latencyBarData.length > 0 ? (
                <CraftBarChart data={latencyBarData} unit="ms" ariaLabel="Plane average latency chart" />
              ) : (
                <p className="text-xs text-[var(--craft-muted)]">{t('observatory.noTracesYet')}</p>
              )}
            </CraftPanel>
          </div>

          <CraftPanel
            title="End-to-End W3C Trace Waterfall"
            subtitle="Correlated traces across browser-web → ts-api → sqlite-orm → control/compute planes"
          >
            {!tracesData || tracesData.traces.length === 0 ? (
              <p className="text-sm text-[var(--craft-muted)]">{t('observatory.noTracesYet')}</p>
            ) : (
              <>
                {hiddenTraces > 0 ? (
                  <p className="mb-2 text-[10.5px] font-mono text-[var(--craft-muted)]">
                    {hiddenTraces} more traces are not listed
                  </p>
                ) : null}
                <CraftAccordion
                defaultOpenIds={tracesData.traces.slice(0, 1).map((tr: OtelTraceGroup) => tr.traceId)}
                items={visibleTraces.map((trace: OtelTraceGroup) => ({
                  id: trace.traceId,
                  title: trace.rootOperation,
                  subtitle: `${trace.traceId.slice(0, 16)}… · ${trace.planes.join(' → ')}`,
                  meta: `${trace.totalDurationMs} ms · ${trace.spanCount} spans`,
                  content: (
                    <CraftTimeline
                      items={trace.spans.map((sp: OtelSpanRecord) => ({
                        id: sp.spanId,
                        timestamp: `${sp.durationMs} ms`,
                        title: `[${sp.plane}] ${sp.operationName}`,
                        subtitle: `${sp.serviceName} · ${sp.kind} · span ${sp.spanId}`,
                        tone:
                          sp.statusCode === 'ERROR'
                            ? 'danger'
                            : sp.plane === 'sqlite-orm'
                              ? 'acid'
                              : sp.plane === 'ts-api'
                                ? 'accent'
                                : 'neutral',
                      }))}
                    />
                  ),
                }))}
                />
              </>
            )}
          </CraftPanel>
        </div>
      )}
    </div>
  );
}

function ArchitectureGraphSvg({
  nodes,
  edges,
  selectedId,
  onSelectNode,
}: {
  nodes: readonly KnowledgeGraphNode[];
  edges: ReadonlyArray<{ id: string; from: string; to: string }>;
  selectedId: string | null;
  onSelectNode: (id: string) => void;
}) {
  const width = 620;
  const height = 340;

  // The graph draws a line per edge, so a long list is capped. The count of
  // the edges that are not drawn is stated rather than the list silently cut
  // short.
  const EDGE_DRAW_LIMIT = 80;
  const edgesToDraw = edges.slice(0, EDGE_DRAW_LIMIT);
  const hiddenEdges = Math.max(0, edges.length - edgesToDraw.length);

  const positioned = useMemo(() => {
    const groups: Record<'app' | 'service' | 'package', KnowledgeGraphNode[]> = {
      app: [],
      service: [],
      package: [],
    };
    for (const n of nodes) {
      if (n.kind === 'app') groups.app.push(n);
      else if (n.kind === 'service') groups.service.push(n);
      else groups.package.push(n);
    }

    const coords = new Map<string, { x: number; y: number; node: KnowledgeGraphNode }>();
    const layoutColumn = (list: KnowledgeGraphNode[], x: number) => {
      list.forEach((node, idx) => {
        const y = ((idx + 1) / (list.length + 1)) * (height - 24) + 12;
        coords.set(node.id, { x, y, node });
      });
    };
    layoutColumn(groups.app, 95);
    layoutColumn(groups.service, 310);
    layoutColumn(groups.package, 520);
    return coords;
  }, [nodes]);

  return (
    <div className="w-full overflow-x-auto bg-[var(--craft-surface-alt)] border border-[var(--craft-border)]/35 p-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[460px] h-[300px]"
        role="img"
        aria-label="CRAFT Hardware-Slot Dependency Graph"
      >
        <text x="95" y="14" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--craft-muted)">
          APPS
        </text>
        <text x="310" y="14" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--craft-muted)">
          SERVICES
        </text>
        <text x="520" y="14" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--craft-muted)">
          PACKAGES
        </text>

        {hiddenEdges > 0 ? (
          <text x="95" y="30" textAnchor="middle" fontSize="9" fill="var(--craft-muted)">
            {hiddenEdges} more edges are not drawn
          </text>
        ) : null}
        {edgesToDraw.map((edge) => {
          const from = positioned.get(edge.from);
          const to = positioned.get(edge.to);
          if (!from || !to) return null;
          const highlighted = selectedId === edge.from || selectedId === edge.to;
          return (
            <line
              key={edge.id}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke={highlighted ? 'var(--craft-accent)' : 'var(--craft-border)'}
              strokeOpacity={highlighted ? 0.95 : 0.22}
              strokeWidth={highlighted ? 2 : 1}
            />
          );
        })}

        {Array.from(positioned.values()).map(({ x, y, node }) => {
          const isSelected = selectedId === node.id;
          const fill = isSelected
            ? 'var(--craft-highlight)'
            : node.kind === 'service'
              ? 'var(--craft-accent)'
              : 'var(--craft-surface)';
          return (
            <AccessibleSvgNode
              key={node.id}
              transform={`translate(${x},${y})`}
              label={node.label}
              onActivate={() => onSelectNode(node.id)}
            >
              <rect
                x="-68"
                y="-11"
                width="136"
                height="22"
                rx="3"
                fill={fill}
                stroke="var(--craft-border)"
                strokeWidth={isSelected ? '2' : '1.2'}
              />
              <text
                x="0"
                y="3.5"
                textAnchor="middle"
                fontSize="9.5"
                fontFamily="monospace"
                fontWeight="700"
                fill={isSelected || node.kind === 'service' ? 'var(--craft-ink)' : 'var(--craft-text)'}
              >
                {node.label.replace('@craft/', '')}
              </text>
            </AccessibleSvgNode>
          );
        })}
      </svg>
    </div>
  );
}
