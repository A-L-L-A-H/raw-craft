import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, GitCompare, Play, RotateCw, Square } from 'lucide-react';
import { CraftButton, EmptyState, SectionHeader, StatusIndicator } from '@craft/ui';
import {
  craftApi,
  type DurablePipelineDto,
  type PipelineStageArtifactDto,
} from '../../app/providers/apiClient';

function stageToIndicator(
  status: PipelineStageArtifactDto['status']
): { state: 'healthy' | 'warning' | 'error' | 'idle'; label: string } {
  switch (status) {
    case 'completed':
      return { state: 'healthy', label: 'Completed' };
    case 'awaiting_hitl':
      return { state: 'warning', label: 'HITL Checkpoint' };
    case 'running':
      return { state: 'warning', label: 'Running' };
    case 'failed':
      return { state: 'error', label: 'Failed' };
    case 'skipped':
      return { state: 'idle', label: 'Skipped' };
    default:
      return { state: 'idle', label: 'Pending' };
  }
}

export function PipelineBatonPanel({
  provider,
  onProviderChange,
  activeTaskId,
  pinnedFiles,
  onInspectDiffs,
  onNotify,
}: {
  provider: 'gemini' | 'openai-compatible';
  onProviderChange: (p: 'gemini' | 'openai-compatible') => void;
  activeTaskId: string | null;
  pinnedFiles: string[];
  onInspectDiffs: () => void;
  onNotify: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [goal, setGoal] = useState(
    'Verify polyglot monorepo boundaries, contract parity, and Brain DAG integrity across all 4 stages.'
  );
  const [selectedPipelineId, setSelectedPipelineId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const pipelinesQuery = useQuery({
    queryKey: ['control-plane', 'agent-pipelines'],
    queryFn: () => craftApi.listPipelines(),
  });

  const launchMutation = useMutation({
    mutationFn: () =>
      craftApi.launchPipeline({
        goal: goal.trim(),
        taskId: activeTaskId,
        provider,
        pinnedFiles,
        checks: ['boundaries', 'brain_verify'],
      }),
    onSuccess: (res) => {
      setActionError(null);
      setSelectedPipelineId(res.pipeline.id);
      void queryClient.invalidateQueries({ queryKey: ['control-plane'] });
      onNotify(`Pipeline ${res.pipeline.id} finished with status: ${res.pipeline.status}.`);
    },
    onError: (err: Error) => {
      setActionError(err.message);
      onNotify(`Pipeline launch failed: ${err.message}`);
    },
  });

  const resumeMutation = useMutation({
    mutationFn: (pipelineId: string) => craftApi.resumePipeline(pipelineId, ['boundaries', 'brain_verify']),
    onSuccess: (res) => {
      setActionError(null);
      setSelectedPipelineId(res.pipeline.id);
      void queryClient.invalidateQueries({ queryKey: ['control-plane'] });
      onNotify(`Resumed pipeline ${res.pipeline.id} (${res.pipeline.status}).`);
    },
    onError: (err: Error) => {
      setActionError(err.message);
      onNotify(`Resume blocked: ${err.message}`);
    },
  });

  const abortMutation = useMutation({
    mutationFn: (pipelineId: string) => craftApi.abortPipeline(pipelineId, 'Aborted from Forge Loom Workbench'),
    onSuccess: (res) => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['control-plane'] });
      onNotify(`Aborted pipeline ${res.pipeline.id}.`);
    },
    onError: (err: Error) => {
      setActionError(err.message);
      onNotify(`Abort failed: ${err.message}`);
    },
  });

  const pipelines = pipelinesQuery.data?.pipelines ?? [];
  const activePipeline: DurablePipelineDto | null =
    pipelines.find((p) => p.id === selectedPipelineId) ?? pipelines[0] ?? null;

  return (
    <div data-testid="forge-pipeline-baton" className="space-y-5">
      <SectionHeader
        title="Autonomous 4-Stage Pipeline Baton"
        subtitle="Chains Architect, Coder, Reviewer, and Verifier with SQLite state persistence and automatic Human-in-the-Loop checkpoints on staged diffs."
      />

      {/* Pipeline Launch Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!goal.trim()) return;
          launchMutation.mutate();
        }}
        className="border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <span className="font-semibold text-[var(--craft-text)]">
            Stage Sequence: 01. Architect → 02. Coder (HITL Gate) → 03. Reviewer → 04. Verifier
          </span>
          <div className="inline-flex border border-[var(--craft-border)] bg-[var(--craft-surface)]">
            <button
              type="button"
              onClick={() => onProviderChange('gemini')}
              className={`px-2.5 py-1 text-[11px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                provider === 'gemini'
                  ? 'bg-[#FF6A24] text-[#17191E] font-bold'
                  : 'text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
              }`}
            >
              Gemini 4
            </button>
            <button
              type="button"
              onClick={() => onProviderChange('openai-compatible')}
              className={`px-2.5 py-1 text-[11px] whitespace-nowrap shrink-0 border-l border-[var(--craft-border)] cursor-pointer transition-colors ${
                provider === 'openai-compatible'
                  ? 'bg-[#FF6A24] text-[#17191E] font-bold'
                  : 'text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
              }`}
            >
              OpenAI-Compatible
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <label className="sr-only" htmlFor="forge-pipeline-goal">
            Pipeline Goal
          </label>
          <input
            id="forge-pipeline-goal"
            type="text"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Describe the end-to-end engineering objective for the 4-stage pipeline…"
            className="flex-1 px-3 py-2 text-xs font-mono bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)] focus:outline-none focus:border-[#FF6A24]"
          />
          <CraftButton
            type="submit"
            variant="acid"
            size="md"
            disabled={launchMutation.isPending || !goal.trim()}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{launchMutation.isPending ? 'Running Stages…' : 'Launch 4-Stage Pipeline'}</span>
          </CraftButton>
        </div>

        <div className="text-[11px] font-mono text-[var(--craft-muted)] flex flex-wrap items-center gap-2">
          <span>Pinned files: {pinnedFiles.length}</span>
          <span aria-hidden="true">·</span>
          <span>Brain task: {activeTaskId ?? 'None'}</span>
          <span aria-hidden="true">·</span>
          <span>Offline fallback: Deterministic Verification Chain when no LLM key is set</span>
        </div>

        {actionError && (
          <div
            role="alert"
            className="border border-[#DC2626] bg-[var(--craft-surface)] px-3 py-2 font-mono text-xs text-[#DC2626] dark:text-[#FF6A24]"
          >
            {actionError}
          </div>
        )}
      </form>

      {/* Active Pipeline 4-Stage Baton Rail */}
      {!activePipeline ? (
        <EmptyState
          title="No 4-stage pipeline runs recorded yet"
          description="Launch your first pipeline above to inspect live baton handoffs from Architect through Coder, Reviewer, and Verifier."
          actionLabel="Launch 4-Stage Pipeline"
          onAction={() => launchMutation.mutate()}
        />
      ) : (
        <div className="space-y-4" data-testid="active-pipeline-detail">
          <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--craft-border)]/25 pb-3">
              <div className="space-y-0.5 min-w-0">
                <div className="font-mono text-xs text-[var(--craft-muted)] flex flex-wrap items-center gap-2">
                  <strong className="text-[var(--craft-text)]">{activePipeline.id}</strong>
                  <span aria-hidden="true">·</span>
                  <span>{activePipeline.mode === 'autonomous_llm' ? activePipeline.provider : 'Deterministic Chain'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{activePipeline.totalDurationMs}ms</span>
                </div>
                <p className="text-sm font-semibold text-[var(--craft-text)]">{activePipeline.goal}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <StatusIndicator
                  status={
                    activePipeline.status === 'completed'
                      ? 'healthy'
                      : activePipeline.status === 'awaiting_hitl' || activePipeline.status === 'running'
                        ? 'warning'
                        : activePipeline.status === 'failed'
                          ? 'error'
                          : 'idle'
                  }
                  label={activePipeline.status.replace('_', ' ')}
                />
                {activePipeline.status === 'awaiting_hitl' && (
                  <>
                    <CraftButton variant="paper" size="sm" onClick={onInspectDiffs}>
                      <GitCompare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Inspect Staged Diff</span>
                    </CraftButton>
                    <CraftButton
                      variant="primary"
                      size="sm"
                      disabled={resumeMutation.isPending}
                      onClick={() => resumeMutation.mutate(activePipeline.id)}
                    >
                      <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{resumeMutation.isPending ? 'Resuming…' : 'Resume Pipeline'}</span>
                    </CraftButton>
                    <CraftButton
                      variant="ink"
                      size="sm"
                      disabled={abortMutation.isPending}
                      onClick={() => abortMutation.mutate(activePipeline.id)}
                    >
                      <Square className="w-3 h-3" aria-hidden="true" />
                      <span>Abort</span>
                    </CraftButton>
                  </>
                )}
              </div>
            </div>

            {/* 4-Column Stage Baton Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {activePipeline.stages.map((stage, idx) => {
                const ind = stageToIndicator(stage.status);
                return (
                  <div
                    key={stage.role}
                    data-testid={`pipeline-stage-${stage.role}`}
                    className={`border p-3 flex flex-col justify-between gap-2.5 bg-[var(--craft-surface-alt)] ${
                      stage.status === 'awaiting_hitl' || stage.status === 'running'
                        ? 'border-[#FF6A24]'
                        : 'border-[var(--craft-border)]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[var(--craft-text)]">
                          {stage.title}
                        </span>
                        {idx < 3 && (
                          <ArrowRight
                            className="w-3.5 h-3.5 text-[var(--craft-muted)] hidden xl:block shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <StatusIndicator status={ind.state} label={ind.label} />
                      <p className="text-xs text-[var(--craft-muted)] leading-relaxed">
                        {stage.batonSummary || 'Waiting for upstream baton handoff.'}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[var(--craft-border)]/20 flex items-center justify-between font-mono text-[11px] text-[var(--craft-muted)] tabular-nums">
                      <span>{stage.durationMs}ms</span>
                      <span>
                        {stage.stagedPatchIds.length > 0
                          ? `${stage.stagedPatchIds.length} patch(es)`
                          : stage.checkResults.length > 0
                            ? `${stage.checkResults.filter((c) => c.ok).length}/${stage.checkResults.length} gates`
                            : stage.role}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Durable SQLite Pipeline History */}
          <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)]">
            <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] font-mono text-xs font-semibold text-[var(--craft-muted)]">
              Durable Pipeline Ledger ({pipelines.length})
            </div>
            <ul className="divide-y divide-[var(--craft-border)]/20 max-h-[240px] overflow-y-auto">
              {pipelines.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedPipelineId(p.id)}
                    className={`w-full text-left px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
                      activePipeline.id === p.id
                        ? 'bg-[var(--craft-surface-alt)]'
                        : 'hover:bg-[var(--craft-surface-alt)]/50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-xs font-bold text-[var(--craft-text)]">
                        {p.id}{' '}
                        <span className="font-normal text-[var(--craft-muted)]">· {p.goal}</span>
                      </div>
                    </div>
                    <div className="font-mono text-xs text-[var(--craft-muted)] flex items-center gap-3 shrink-0 tabular-nums">
                      <span>{p.totalDurationMs}ms</span>
                      <span className="font-semibold text-[#FF6A24]">{p.status}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
