import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Cloud,
  Database,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { CraftAlert, CraftButton } from '@craft/ui';
import { craftQueryKeys, craftApi } from '@craft/sdk';

export function EdgeSyncBridgePanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const queryClient = useQueryClient();
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [lastProbeDetail, setLastProbeDetail] = useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: craftQueryKeys.controlPlane.edgeStatus(),
    queryFn: () => craftApi.getEdgeBridgeStatus(),
  });

  const probeMutation = useMutation({
    mutationFn: (forceDryRun: boolean) => craftApi.probeEdgeBridge(forceDryRun),
    onSuccess: (res) => {
      setBridgeError(null);
      setLastProbeDetail(res.entry.detail);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.controlPlane.edgeStatus() });
      onNotify(res.entry.detail);
    },
    onError: (err: Error) => {
      setBridgeError(err.message);
      onNotify(`Edge probe failed: ${err.message}`);
    },
  });

  const pushMutation = useMutation({
    mutationFn: () => craftApi.pushEdgeBridge(),
    onSuccess: (res) => {
      setBridgeError(null);
      setLastProbeDetail(res.entry.detail);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.controlPlane.all });
      onNotify(res.entry.detail);
    },
    onError: (err: Error) => {
      setBridgeError(err.message);
      onNotify(`Edge push failed: ${err.message}`);
    },
  });

  const pullMutation = useMutation({
    mutationFn: () => craftApi.pullEdgeBridge(),
    onSuccess: (res) => {
      setBridgeError(null);
      setLastProbeDetail(res.entry.detail);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.controlPlane.all });
      onNotify(res.entry.detail);
    },
    onError: (err: Error) => {
      setBridgeError(err.message);
      onNotify(`Edge pull failed: ${err.message}`);
    },
  });

  const status = statusQuery.data;

  return (
    <section
      data-testid="control-plane-edge-bridge-panel"
      className="border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-5 space-y-5"
    >
      {/* Header & Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--craft-hairline)] pb-4">
        <div className="space-y-1">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-signal flex items-center gap-1.5">
            <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
            <span>PHASE 2 HYBRID EDGE CONTROL PLANE · CLOUDFLARE WORKERS + D1 + HLC SYNC</span>
          </div>
          <h3 className="font-display text-lg font-extrabold text-[var(--craft-text)]">
            Local-First SQLite to Cloudflare D1 Edge Sync Bridge
          </h3>
          <p className="text-xs text-[var(--craft-muted)] max-w-3xl">
            Bridges local SQLite Control Plane state (Brain DAG tasks, OTel traces, OIDC &amp; Webhooks) to the Cloudflare Workers + D1 Edge Worker with SSRF-guarded origins and in-process D1 dry-run parity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CraftButton
            variant="acid"
            size="sm"
            disabled={probeMutation.isPending}
            onClick={() => probeMutation.mutate(status?.mode !== 'hybrid-edge')}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${probeMutation.isPending ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {probeMutation.isPending
                ? 'Verifying D1…'
                : status?.mode === 'hybrid-edge'
                  ? 'Probe Live Edge'
                  : 'Run D1 Edge Dry-Run'}
            </span>
          </CraftButton>
          <CraftButton
            variant="primary"
            size="sm"
            disabled={pushMutation.isPending}
            onClick={() => pushMutation.mutate()}
          >
            <ArrowUpFromLine className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{pushMutation.isPending ? 'Pushing…' : 'Push to Edge'}</span>
          </CraftButton>
          <CraftButton
            variant="paper"
            size="sm"
            disabled={pullMutation.isPending}
            onClick={() => pullMutation.mutate()}
          >
            <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{pullMutation.isPending ? 'Pulling…' : 'Pull Deltas'}</span>
          </CraftButton>
        </div>
      </div>

      {/* Mode & D1 Readiness Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--craft-border)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--craft-hairline)] bg-[var(--craft-surface)] font-mono">
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Bridge Mode</div>
          <div className="text-xs font-extrabold uppercase mt-1 text-signal">
            {status?.mode === 'hybrid-edge' ? 'HYBRID CLOUDFLARE EDGE' : 'LOCAL-ONLY SQLITE MIRROR'}
          </div>
          <div className="text-[10.5px] text-[var(--craft-muted)] truncate mt-0.5">
            {status?.edgeOrigin ?? 'Set CRAFT_EDGE_URL on server'}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">D1 Schema &amp; Wrangler</div>
          <div className="text-xs font-bold mt-1 flex items-center gap-1.5 text-[var(--craft-text)]">
            <Database className="w-3.5 h-3.5 text-[var(--craft-status-pass)]" aria-hidden="true" />
            <span>{status?.d1MigrationReady ? '0001_control_plane.sql READY' : 'MISSING SQL'}</span>
          </div>
          <div className="text-[10.5px] text-[var(--craft-muted)] mt-0.5">
            {status?.wranglerPlaceholderIdsPending
              ? 'wrangler.toml D1/KV IDs pending deploy'
              : 'wrangler.toml bound'}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Local Sync Scope</div>
          <div className="text-xs font-bold tabular-nums text-[var(--craft-text)] mt-1">
            {status?.localCounts.brainTasks ?? 0} Tasks · {status?.localCounts.otelSpans ?? 0} Spans
          </div>
          <div className="text-[10.5px] text-[var(--craft-muted)] tabular-nums mt-0.5">
            {status?.localCounts.webhookEndpoints ?? 0} Webhooks ·{' '}
            {status?.localCounts.webhookDeliveries ?? 0} Deliveries
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Last HLC Cursor</div>
          <div className="text-xs font-bold text-[var(--craft-text)] mt-1 truncate">
            {status?.lastCursorHlc ?? 'No edge sync yet'}
          </div>
          <div className="text-[10.5px] text-[var(--craft-muted)] mt-0.5">
            Monotonic LWW conflict resolution
          </div>
        </div>
      </div>

      {bridgeError && <CraftAlert tone="danger">{bridgeError}</CraftAlert>}

      {lastProbeDetail && !bridgeError && (
        <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] px-4 py-2.5 font-mono text-xs text-[var(--craft-text)] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--craft-status-pass)]" aria-hidden="true" />
          <span>{lastProbeDetail}</span>
        </div>
      )}

      {/* Server Environment Readiness Checklist + Sync Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 border border-[var(--craft-border)] bg-[var(--craft-surface)]">
          <div className="px-3.5 py-2.5 border-b border-[var(--craft-hairline)] font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
            Server Env Readiness (Secrets Never Sent to Browser)
          </div>
          <div className="divide-y divide-[var(--craft-hairline)] font-mono text-xs">
            {(status?.envChecklist ?? []).map((item) => (
              <div key={item.key} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-[var(--craft-text)]">{item.key}</div>
                  <div className="font-sans text-[11px] text-[var(--craft-muted)] leading-snug">
                    {item.purpose}
                  </div>
                </div>
                <span
                  className={`shrink-0 text-[10.5px] font-bold uppercase inline-flex items-center gap-1 ${
                    item.configured
                      ? 'text-[var(--craft-status-pass)]'
                      : 'text-[var(--craft-muted)]'
                  }`}
                >
                  {item.configured ? (
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{item.configured ? 'SET' : 'UNSET'}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 border border-[var(--craft-border)] bg-[var(--craft-surface)] overflow-x-auto">
          <div className="px-3.5 py-2.5 border-b border-[var(--craft-hairline)] font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
            Edge Sync &amp; D1 Dry-Run Ledger ({status?.history.length ?? 0})
          </div>
          <table className="w-full text-left border-collapse font-mono text-[11px]">
            <thead>
              <tr className="border-b border-[var(--craft-hairline)] text-[10px] uppercase text-[var(--craft-muted)]">
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Mode</th>
                <th className="px-3 py-2 text-right">Tasks / Spans</th>
                <th className="px-3 py-2 text-right">Latency</th>
                <th className="px-3 py-2">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--craft-hairline)]">
              {(status?.history ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-[var(--craft-muted)]">
                    No Edge probe or sync events yet. Click "Run D1 Edge Dry-Run" to verify Cloudflare Worker + D1 SQL parity offline.
                  </td>
                </tr>
              ) : (
                (status?.history ?? []).map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2 font-bold uppercase text-signal whitespace-nowrap">
                      {row.action}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-[var(--craft-text)]">
                      {row.mode}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                      {row.tasksCount} / {row.spansCount}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--craft-muted)] whitespace-nowrap">
                      {row.latencyMs}ms
                    </td>
                    <td className="px-3 py-2 font-sans text-xs text-[var(--craft-muted)]">
                      {row.detail}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
