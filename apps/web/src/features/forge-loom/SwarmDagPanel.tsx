import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Cpu, GitFork, Lock, Play } from 'lucide-react';
import { CraftAlert, CraftButton } from '@craft/ui';
import { craftApi, type SwarmDagNodeDto } from '@craft/sdk';

export function SwarmDagPanel({
  activeTaskId,
  onNotify,
}: {
  activeTaskId: string | null;
  onNotify: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [objective, setObjective] = useState(
    'Audit API contracts, inspect web SDK boundaries, and verify workspace gates in parallel'
  );
  const [simulateOverlap, setSimulateOverlap] = useState(false);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const swarmQuery = useQuery({
    queryKey: ['craft', 'swarm', 'list'],
    queryFn: () => craftApi.listSwarmRuns(),
  });

  const runs = swarmQuery.data?.runs ?? [];
  const activeRunId = selectedRunId ?? runs[0]?.id ?? null;

  const detailQuery = useQuery({
    queryKey: ['craft', 'swarm', 'detail', activeRunId],
    queryFn: () => (activeRunId ? craftApi.getSwarmRun(activeRunId) : Promise.resolve(null)),
    enabled: Boolean(activeRunId),
  });

  const runSwarmMutation = useMutation({
    mutationFn: () =>
      craftApi.runSwarmDag({
        objective: objective.trim(),
        brainTaskId: activeTaskId ?? undefined,
        lanes: [
          {
            id: 'worker-api-contracts',
            title: 'API & Contracts Lane',
            targetPaths: ['packages/contracts/src/apiSchemas.ts', 'apps/api/src/routes/dataPlane.ts'],
            role: 'coder',
          },
          {
            id: 'worker-web-sdk',
            title: 'Web & Client SDK Lane',
            targetPaths: simulateOverlap
              ? ['packages/contracts/src/apiSchemas.ts', 'packages/sdk/src/client.ts']
              : ['packages/sdk/src/client.ts', 'apps/web/src/App.tsx'],
            role: 'coder',
          },
          {
            id: 'worker-sync-core',
            title: 'Sync & Offline Outbox Lane',
            targetPaths: ['packages/sync-client/src/offlineOutbox.ts'],
            role: 'coder',
          },
        ],
      }),
    onSuccess: (res) => {
      setSelectedRunId(res.run.id);
      void queryClient.invalidateQueries({ queryKey: ['craft', 'swarm'] });
      onNotify(res.run.summary);
    },
    onError: (err: Error) => {
      onNotify(`Parallel Swarm DAG failed: ${err.message}`);
    },
  });

  const activeRun = detailQuery.data?.run ?? runs[0] ?? null;
  const blackboard = detailQuery.data?.blackboard ?? [];
  const fileLocks = detailQuery.data?.fileLocks ?? [];

  const renderPhaseColumn = (phase: 1 | 2 | 3, label: string, nodes: SwarmDagNodeDto[]) => (
    <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-3 space-y-2.5">
      <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
        Phase {phase} · {label}
      </div>
      <div className="space-y-2">
        {nodes.map((node) => (
          <div
            key={node.id}
            className="p-2.5 border border-[var(--craft-hairline)] bg-[var(--craft-canvas)] space-y-1 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--craft-text)]">{node.title}</span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--craft-muted)]">
                {node.durationMs}ms
              </span>
            </div>
            <div className="font-mono text-[11px] text-[var(--craft-muted)]">
              {node.role} · {node.status}
            </div>
            <p className="text-[11px] text-[var(--craft-text)] leading-snug">{node.summary}</p>
            {node.lockConflicts.length > 0 && (
              <div className="flex items-start gap-1.5 text-[11px] text-[var(--craft-status-warn)] pt-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{node.lockConflicts[0]}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[var(--craft-text)] flex items-center gap-2">
              <GitFork className="w-4 h-4 text-signal" aria-hidden="true" />
              <span>Parallel Swarm DAG Orchestrator</span>
            </h3>
            <p className="text-xs text-[var(--craft-muted)] mt-0.5">
              Fan-out concurrent sub-agent workers with SQLite Per-File Lock Guard, shared Blackboard, and parallel Review + Verify fan-in.
            </p>
          </div>
          <div className="font-mono text-xs text-[var(--craft-muted)] tabular-nums">
            {runs.length} runs · {swarmQuery.data?.blackboardCount ?? 0} blackboard entries ·{' '}
            {swarmQuery.data?.activeLocks.length ?? 0} active locks
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-2.5">
          <input
            type="text"
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder="Describe parallel swarm mission..."
            className="flex-1 px-3 py-2 text-xs font-mono bg-[var(--craft-canvas)] text-[var(--craft-text)] border border-[var(--craft-border)]"
          />
          <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-mono border border-[var(--craft-hairline)] bg-[var(--craft-canvas)] cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={simulateOverlap}
              onChange={(e) => setSimulateOverlap(e.target.checked)}
            />
            <span>Test Lock Contention</span>
          </label>
          <CraftButton
            variant="primary"
            size="sm"
            disabled={runSwarmMutation.isPending || objective.trim().length < 3}
            onClick={() => runSwarmMutation.mutate()}
          >
            <Play className="w-3.5 h-3.5" />
            {runSwarmMutation.isPending ? 'Running Swarm…' : 'Launch 3-Lane Swarm'}
          </CraftButton>
        </div>

        {runSwarmMutation.isError && (
          <CraftAlert tone="danger" title="Swarm launch failed">
            {(runSwarmMutation.error as Error).message}
          </CraftAlert>
        )}
      </div>

      {activeRun ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] text-xs font-mono">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--craft-status-pass)]" />
              <span className="font-bold text-[var(--craft-text)]">{activeRun.id}</span>
              <span className="text-[var(--craft-muted)]">·</span>
              <span className="text-[var(--craft-text)]">{activeRun.summary}</span>
            </div>
            <div className="text-[var(--craft-muted)] tabular-nums">
              {activeRun.parallelismFactor} parallel workers · {activeRun.lockConflictsCount} lock conflict(s) · {activeRun.durationMs}ms
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {renderPhaseColumn(
              1,
              'Architect Fan-Out',
              activeRun.nodes.filter((n) => n.phase === 1)
            )}
            {renderPhaseColumn(
              2,
              'Concurrent Coders',
              activeRun.nodes.filter((n) => n.phase === 2)
            )}
            {renderPhaseColumn(
              3,
              'Parallel Review + Verify',
              activeRun.nodes.filter((n) => n.phase === 3)
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-3 space-y-2">
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--craft-muted)] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-signal" />
                <span>SQLite Per-File Lock Ledger ({fileLocks.length})</span>
              </div>
              {fileLocks.length === 0 ? (
                <p className="text-xs text-[var(--craft-muted)]">No file locks recorded for this run.</p>
              ) : (
                <div className="space-y-1.5 font-mono text-[11px]">
                  {fileLocks.map((lck, i) => (
                    <div
                      key={`${lck.filePath}-${i}`}
                      className="flex items-center justify-between gap-2 px-2 py-1 bg-[var(--craft-canvas)] border border-[var(--craft-hairline)]"
                    >
                      <span className="truncate text-[var(--craft-text)]">{lck.filePath}</span>
                      <span className="text-[var(--craft-muted)] shrink-0">
                        {lck.workerId} · {lck.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-3 space-y-2">
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--craft-muted)] flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-signal" />
                <span>Shared SQLite Swarm Blackboard ({blackboard.length})</span>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto font-mono text-[11px]">
                {blackboard.map((bb) => (
                  <div
                    key={bb.id}
                    className="px-2 py-1.5 bg-[var(--craft-canvas)] border border-[var(--craft-hairline)]"
                  >
                    <div className="flex items-center justify-between text-[var(--craft-text)]">
                      <span className="font-semibold">
                        {bb.workerId} · {bb.kind}
                      </span>
                      <span className="text-[var(--craft-muted)]">{bb.topic}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-6 border border-[var(--craft-hairline)] bg-[var(--craft-surface)] text-xs text-[var(--craft-muted)]">
          Launch a 3-lane Parallel Swarm DAG above to observe concurrent worker fan-out, Per-File Lock Guard telemetry, and SQLite Blackboard artifacts.
        </div>
      )}
    </div>
  );
}
