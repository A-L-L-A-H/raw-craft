import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Cpu, Play, RefreshCw } from 'lucide-react';
import { CraftButton, DataTable, SectionHeader, StatusIndicator } from '@craft/ui';
import { craftQueryKeys, craftApi,
  type ComputeKernelBenchmarkDto,
  type ComputeParityBenchmarkDto,
  type DesktopHarnessSurfaceDto, } from '@craft/sdk';

export function ComputeDesktopParityPanel({
  workspaceId,
  onNotify,
}: {
  workspaceId: string;
  onNotify: (msg: string) => void;
}) {
  const [benchmark, setBenchmark] = useState<ComputeParityBenchmarkDto | null>(null);

  const harnessQuery = useQuery({
    queryKey: craftQueryKeys.compute.desktopHarness(),
    queryFn: () => craftApi.getDesktopHarness(),
  });

  const computeQuery = useQuery({
    // The status carries the head of the chain of the audit, so it is
    // read under the key of the workspace — the head of one workspace
    // is not the head of another.
    queryKey: craftQueryKeys.compute.status(workspaceId),
    queryFn: () => craftApi.getComputeStatus(workspaceId),
  });

  const benchmarkMutation = useMutation({
    mutationFn: () => craftApi.runComputeBenchmark(),
    onSuccess: (report) => {
      setBenchmark(report);
      const passedCount = report.kernels.filter((k) => k.passed).length;
      onNotify(
        `Compute Parity Suite finished: ${passedCount}/${report.kernels.length} kernels passed via ${report.mode} (${report.totalDurationMs}ms).`
      );
    },
    onError: (err: Error) => onNotify(`Compute parity suite failed: ${err.message}`),
  });

  const harness = harnessQuery.data;
  const compute = computeQuery.data;

  return (
    <div data-testid="forge-compute-desktop-parity" className="space-y-4">
      <SectionHeader
        title="Rust Compute Sidecar & 3-Surface Parity"
        subtitle="Verifies contract-identical local execution across Web Workbench, Rust Ratatui TUI v2, and Desktop Tauri v2 plus all 7 Rust Compute Sidecar endpoints."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <CraftButton
              variant="paper"
              size="sm"
              disabled={harnessQuery.isFetching || computeQuery.isFetching}
              onClick={() => {
                void harnessQuery.refetch();
                void computeQuery.refetch();
              }}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  harnessQuery.isFetching || computeQuery.isFetching ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              />
              <span>Refresh Probe</span>
            </CraftButton>
            <CraftButton
              variant="primary"
              size="sm"
              disabled={benchmarkMutation.isPending}
              onClick={() => benchmarkMutation.mutate()}
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {benchmarkMutation.isPending ? 'Running Suite…' : 'Run 6-Kernel Parity Suite'}
              </span>
            </CraftButton>
          </div>
        }
      />

      {/* Compact Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--craft-border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--craft-border)]/25 bg-[var(--craft-surface-alt)] font-mono">
        <div className="p-3">
          <div className="text-[11px] text-[var(--craft-muted)]">Compute Engine</div>
          <div className="mt-1">
            <StatusIndicator
              status={compute?.rustReachable ? 'healthy' : 'warning'}
              label={compute?.rustReachable ? 'RUST SIDECAR' : 'TS PARITY FALLBACK'}
            />
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[var(--craft-muted)]">Sidecar Endpoints</div>
          <div className="text-lg font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
            {/* The count is shown only when it was read. */}
            {compute ? `${compute.endpoints.length}/7` : '—'}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[var(--craft-muted)]">Zero-Reverse Packages</div>
          <div className="text-lg font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
            {harness ? harness.isolatedPackages.length : '—'}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[var(--craft-muted)]">Shared Contract Seal</div>
          <div className="text-xs font-bold text-[var(--craft-text)] mt-1.5 truncate">
            {compute?.contractChecksum ? `${compute.contractChecksum.slice(0, 14)}…` : '—'}
          </div>
        </div>
      </div>

      {/* 3-Surface Parity Matrix (Web + Ratatui TUI + Desktop Tauri v2) */}
      <DataTable<DesktopHarnessSurfaceDto>
        isLoading={harnessQuery.isLoading}
        rows={harness?.surfaces ?? []}
        rowKey={(row) => row.id}
        emptyText="Loading 3-surface local harness parity manifest…"
        columns={[
          {
            key: 'name',
            header: 'Local Surface',
            render: (row) => (
              <span className="font-mono text-xs font-semibold text-[var(--craft-text)]">
                {row.name}
              </span>
            ),
          },
          {
            key: 'status',
            header: 'Parity',
            render: (row) => (
              <StatusIndicator
                status={
                  row.status === 'active' || row.status === 'parity-ready' ? 'healthy' : 'warning'
                }
                label={row.status.toUpperCase()}
              />
            ),
          },
          {
            key: 'transport',
            header: 'Transport & Protocol',
            render: (row) => (
              <span className="font-mono text-xs text-[var(--craft-muted)]">{row.transport}</span>
            ),
          },
          {
            key: 'capabilities',
            header: 'Verified Modules & Capabilities',
            render: (row) => (
              <span className="text-xs text-[var(--craft-text)]">{row.capabilities}</span>
            ),
          },
        ]}
      />

      {/* Interactive 6-Kernel Compute Parity Suite Output */}
      {benchmark && (
        <div data-testid="compute-benchmark-results" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs px-3 py-2 border border-[var(--craft-border)] bg-[var(--craft-surface-alt)]">
            <span className="inline-flex items-center gap-1.5 font-bold uppercase text-[var(--craft-text)]">
              <Cpu className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
              <span>
                6-Kernel Parity Benchmark ({benchmark.kernels.filter((k) => k.passed).length}/
                {benchmark.kernels.length} PASS)
              </span>
            </span>
            <span className="text-[var(--craft-muted)] tabular-nums">
              Total {benchmark.totalDurationMs}ms · Contract {benchmark.contractChecksum.slice(0, 12)}…
            </span>
          </div>

          <DataTable<ComputeKernelBenchmarkDto>
            rows={benchmark.kernels}
            rowKey={(row) => row.id}
            columns={[
              {
                key: 'label',
                header: 'Compute Kernel',
                render: (row) => (
                  <div className="space-y-0.5">
                    <div className="font-mono text-xs font-semibold text-[var(--craft-text)]">
                      {row.label}
                    </div>
                    <div className="font-mono text-[11px] text-[var(--craft-muted)]">
                      {row.endpoint}
                    </div>
                  </div>
                ),
              },
              {
                key: 'engine',
                header: 'Execution Engine',
                render: (row) => (
                  <span className="font-mono text-xs text-[var(--craft-text)]">{row.engine}</span>
                ),
              },
              {
                key: 'passed',
                header: 'Result',
                render: (row) => (
                  <StatusIndicator
                    status={row.passed ? 'healthy' : 'error'}
                    label={row.passed ? 'PASS' : 'FAIL'}
                  />
                ),
              },
              {
                key: 'summary',
                header: 'Deterministic Verification Output',
                render: (row) => (
                  <span className="font-mono text-xs text-[var(--craft-text)]">{row.summary}</span>
                ),
              },
              {
                key: 'durationMs',
                header: 'Time',
                align: 'right',
                render: (row) => (
                  <span className="font-mono text-xs text-[var(--craft-muted)]">
                    {row.durationMs}ms
                  </span>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* Isolated @craft/* Packages Strip */}
      {harness && harness.isolatedPackages.length > 0 && (
        <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-3 font-mono text-xs flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="text-[11px] font-bold uppercase text-signal">
            Zero-Reverse-Import Packages ({harness.isolatedPackages.length}):
          </span>
          {harness.isolatedPackages.map((pkg) => (
            <span key={pkg} className="text-[var(--craft-text)]">
              {pkg}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
