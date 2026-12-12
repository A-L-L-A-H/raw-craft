import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { CraftButton, DataTable, SectionHeader, StatusIndicator } from '@craft/ui';
import { craftApi, type CraftDoctorCheckDto } from '../../app/providers/apiClient';

export function MonorepoDoctorPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const doctorQuery = useQuery({
    queryKey: ['control-plane', 'monorepo-doctor'],
    queryFn: () => craftApi.runMonorepoDoctor(),
  });

  const report = doctorQuery.data;

  const handleRerun = async () => {
    const res = await doctorQuery.refetch();
    if (res.data) {
      onNotify(
        `Monorepo Doctor finished: ${res.data.passedCount} pass, ${res.data.warnCount} warn, ${res.data.failedCount} fail (${res.data.durationMs}ms).`
      );
    }
  };

  return (
    <div data-testid="forge-monorepo-doctor" className="space-y-4">
      <SectionHeader
        title="Polyglot Monorepo Doctor"
        subtitle="Audits all 10 @craft/* aliases, zero-reverse-import package DAG, TS-to-Rust contract parity, Cargo members, Brain DAG cycles, SQLite integrity, Dual AI env readiness, and Rust Compute / Desktop Tauri v2 parity."
        actions={
          <CraftButton
            variant="paper"
            size="sm"
            disabled={doctorQuery.isFetching}
            onClick={() => void handleRerun()}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${doctorQuery.isFetching ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{doctorQuery.isFetching ? 'Auditing…' : 'Run Monorepo Doctor'}</span>
          </CraftButton>
        }
      />

      {report && (
        <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--craft-border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--craft-border)]/25 bg-[var(--craft-surface-alt)] font-mono">
          <div className="p-3">
            <div className="text-[11px] text-[var(--craft-muted)]">Overall Status</div>
            <div className="mt-1">
              <StatusIndicator
                status={
                  report.overallStatus === 'pass'
                    ? 'healthy'
                    : report.overallStatus === 'warn'
                      ? 'warning'
                      : 'error'
                }
                label={report.overallStatus.toUpperCase()}
              />
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[var(--craft-muted)]">Passed Pillars</div>
            <div className="text-lg font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
              {report.passedCount}/{report.checks.length}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[var(--craft-muted)]">Warnings / Fails</div>
            <div className="text-lg font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
              {report.warnCount} / {report.failedCount}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-[var(--craft-muted)]">Audit Duration</div>
            <div className="text-lg font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
              {report.durationMs}ms
            </div>
          </div>
        </div>
      )}

      <DataTable<CraftDoctorCheckDto>
        isLoading={doctorQuery.isLoading}
        rows={report?.checks ?? []}
        rowKey={(row) => row.id}
        emptyText="Run Monorepo Doctor to inspect all 7 polyglot health pillars."
        columns={[
          {
            key: 'pillar',
            header: 'Diagnostic Pillar',
            render: (row) => (
              <span className="font-mono text-xs font-semibold text-[var(--craft-text)]">
                {row.pillar}
              </span>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (row) => (
              <StatusIndicator
                status={
                  row.status === 'pass' ? 'healthy' : row.status === 'warn' ? 'warning' : 'error'
                }
                label={row.status.toUpperCase()}
              />
            ),
          },
          {
            key: 'summary',
            header: 'Findings & Remediation',
            render: (row) => (
              <div className="space-y-0.5 text-xs">
                <div className="text-[var(--craft-text)]">{row.summary}</div>
                {row.status !== 'pass' && (
                  <div className="font-mono text-[11px] text-[#FF6A24]">{row.remediation}</div>
                )}
              </div>
            ),
          },
          {
            key: 'durationMs',
            header: 'Time',
            align: 'right',
            render: (row) => <span className="text-xs text-[var(--craft-muted)]">{row.durationMs}ms</span>,
          },
        ]}
      />
    </div>
  );
}
