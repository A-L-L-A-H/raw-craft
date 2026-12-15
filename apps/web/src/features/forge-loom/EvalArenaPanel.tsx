import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  FlaskConical,
  Play,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { CraftButton } from '@craft/ui';
import { craftQueryKeys, craftApi,
  type CodingAgentSessionDto,
  type EvalReplayRecordDto,
  type EvalRunRecordDto, } from '@craft/sdk';

type EvalModeChoice = 'deterministic' | 'live_gemini' | 'live_openai';
type ProviderFilter = 'all' | 'deterministic' | 'gemini' | 'openai-compatible';

export function EvalArenaPanel({
  sessions,
  onNotify,
}: {
  sessions: CodingAgentSessionDto[];
  onNotify: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [modeChoice, setModeChoice] = useState<EvalModeChoice>('deterministic');
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[]>([]);
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>('all');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [replayTargetSessionId, setReplayTargetSessionId] = useState<string>('');
  const [selectedReplayId, setSelectedReplayId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const evalsQuery = useQuery({
    queryKey: craftQueryKeys.forgeLoom.evals(),
    queryFn: () => craftApi.getAgentEvals(),
  });

  const runEvalMutation = useMutation({
    mutationFn: () => {
      const mode = modeChoice === 'deterministic' ? 'deterministic' : 'live_hybrid';
      const provider =
        modeChoice === 'deterministic'
          ? 'deterministic'
          : modeChoice === 'live_gemini'
            ? 'gemini'
            : 'openai-compatible';
      return craftApi.runAgentEval({
        mode,
        provider,
        caseIds: selectedCaseIds.length > 0 ? selectedCaseIds : undefined,
      });
    },
    onSuccess: (res) => {
      setErrorBanner(null);
      setSelectedRunId(res.run.id);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(
        `Eval run ${res.run.id} (${res.run.provider}) finished: ${res.run.overallScorePct}% (${res.run.passedCases}/${res.run.totalCases} passed).`
      );
    },
    onError: (err: Error) => {
      setErrorBanner(err.message);
      onNotify(`Eval Arena error: ${err.message}`);
    },
  });

  const replayMutation = useMutation({
    mutationFn: (sessionId: string) => craftApi.replayAgentSession(sessionId),
    onSuccess: (res) => {
      setErrorBanner(null);
      setSelectedReplayId(res.replay.id);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(
        `Replayed session ${res.replay.sourceSessionId}: ${res.replay.reproducibilityScorePct}% reproducible (${res.replay.driftCount} drift).`
      );
    },
    onError: (err: Error) => {
      setErrorBanner(err.message);
      onNotify(`Session replay failed: ${err.message}`);
    },
  });

  // The lists are kept as they are, so the memo that reads them is not
  // rebuilt on every render.
  //
  // The empty list was made anew every time, so the memo was never the
  // same twice — and the work it was there to avoid was done anyway.
  const cases = useMemo(() => evalsQuery.data?.cases ?? [], [evalsQuery.data?.cases]);
  const runs = useMemo(() => evalsQuery.data?.runs ?? [], [evalsQuery.data?.runs]);
  const replays = useMemo(() => evalsQuery.data?.replays ?? [], [evalsQuery.data?.replays]);
  const scorecard = useMemo(
    () => evalsQuery.data?.scorecard ?? [],
    [evalsQuery.data?.scorecard]
  );

  const filteredRuns = useMemo(() => {
    if (providerFilter === 'all') return runs;
    return runs.filter((r) => r.provider === providerFilter);
  }, [runs, providerFilter]);

  const activeRun: EvalRunRecordDto | null =
    filteredRuns.find((r) => r.id === selectedRunId) ?? filteredRuns[0] ?? null;

  const activeReplay: EvalReplayRecordDto | null =
    replays.find((r) => r.id === selectedReplayId) ?? replays[0] ?? null;

  const effectiveReplaySessionId = replayTargetSessionId || sessions[0]?.id || '';

  const aggregateKpis = useMemo(() => {
    if (runs.length === 0) {
      return {
        totalRuns: 0,
        avgScore: 0,
        avgPatchAccuracy: 0,
        avgAutoVerify: 0,
        avgLatencyMs: 0,
        totalTokens: 0,
      };
    }
    const n = runs.length;
    return {
      totalRuns: n,
      avgScore: Math.round((runs.reduce((s, r) => s + r.overallScorePct, 0) / n) * 10) / 10,
      avgPatchAccuracy:
        Math.round((runs.reduce((s, r) => s + r.patchAccuracyPct, 0) / n) * 10) / 10,
      avgAutoVerify:
        Math.round((runs.reduce((s, r) => s + r.autoVerifyPassRatePct, 0) / n) * 10) / 10,
      avgLatencyMs: Math.round((runs.reduce((s, r) => s + r.avgLatencyMs, 0) / n) * 10) / 10,
      totalTokens: runs.reduce((s, r) => s + r.totalTokens, 0),
    };
  }, [runs]);

  const toggleCaseSelection = (caseId: string) => {
    setSelectedCaseIds((prev) =>
      prev.includes(caseId) ? prev.filter((id) => id !== caseId) : [...prev, caseId]
    );
  };

  return (
    <div data-testid="forge-eval-arena-panel" className="space-y-6">
      {/* Header & Execution Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--craft-border)] pb-4">
        <div className="space-y-1">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-signal flex items-center gap-1.5">
            <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CODING AGENT EVAL ARENA · DETERMINISTIC SANDBOX &amp; LIVE HYBRID BENCHMARK</span>
          </div>
          <h3 className="font-display text-xl font-extrabold text-[var(--craft-text)]">
            Objective Quality Benchmarks &amp; Deterministic Session Replay
          </h3>
          <p className="text-xs text-[var(--craft-muted)] max-w-3xl">
            Measure patch accuracy, Policy Guard enforcement, Auto-Verify/Auto-Rollback pass rates, latency, and token spend in isolated SQLite sandboxes or live Gemini / OpenAI-Compatible runs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CraftButton
            variant="primary"
            size="sm"
            disabled={runEvalMutation.isPending}
            onClick={() => runEvalMutation.mutate()}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{runEvalMutation.isPending ? 'Running Suite…' : 'Run Eval Suite'}</span>
          </CraftButton>
        </div>
      </div>

      {/* Aggregate KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 border border-[var(--craft-border)] divide-y md:divide-y-0 md:divide-x divide-[var(--craft-hairline)] bg-[var(--craft-surface-alt)] font-mono">
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Persisted Runs</div>
          <div className="text-xl font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
            {aggregateKpis.totalRuns}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Overall Score</div>
          <div className="text-xl font-extrabold tabular-nums text-signal mt-0.5">
            {aggregateKpis.avgScore}%
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Patch Accuracy</div>
          <div className="text-xl font-extrabold tabular-nums text-[var(--craft-status-pass)] mt-0.5">
            {aggregateKpis.avgPatchAccuracy}%
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Auto-Verify Rate</div>
          <div className="text-xl font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
            {aggregateKpis.avgAutoVerify}%
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Avg Latency</div>
          <div className="text-xl font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
            {aggregateKpis.avgLatencyMs}ms
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] uppercase text-[var(--craft-muted)]">Total Tokens</div>
          <div className="text-xl font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
            {aggregateKpis.totalTokens.toLocaleString()}
          </div>
        </div>
      </div>

      {errorBanner && (
        <div className="border border-red-500/60 bg-red-500/10 px-4 py-2.5 font-mono text-xs text-red-600 dark:text-red-400">
          {errorBanner}
        </div>
      )}

      {/* Suite Configuration & Case Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 space-y-4">
          <div className="space-y-2">
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
              Execution Mode
            </div>
            <div className="grid grid-cols-3 border border-[var(--craft-border)] divide-x divide-[var(--craft-hairline)] font-mono text-[11px]">
              {(
                [
                  { id: 'deterministic', label: 'Offline Sandbox' },
                  { id: 'live_gemini', label: 'Live Gemini' },
                  { id: 'live_openai', label: 'OpenAI-Compat' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setModeChoice(opt.id)}
                  className={`px-2.5 py-2 font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    modeChoice === opt.id
                      ? 'bg-signal text-ink'
                      : 'bg-[var(--craft-surface)] text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--craft-muted)] leading-relaxed">
              {modeChoice === 'deterministic'
                ? 'Executes all 5 isolated sandbox suites with zero external network calls or disk mutations.'
                : 'Runs live model evaluation turns using server-side provider credentials and real read-only workspace tools.'}
            </p>
          </div>

          <div className="space-y-2 border-t border-[var(--craft-hairline)] pt-3">
            <div className="flex items-center justify-between font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
              <span>Benchmark Cases ({cases.length})</span>
              {selectedCaseIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedCaseIds([])}
                  className="text-signal hover:underline cursor-pointer"
                >
                  Reset to All
                </button>
              )}
            </div>
            <div className="divide-y divide-[var(--craft-hairline)] border border-[var(--craft-hairline)] bg-[var(--craft-surface)]">
              {cases.map((c) => {
                const disabledInLive = modeChoice !== 'deterministic' && !c.supportsLiveLlm;
                const checked =
                  selectedCaseIds.length === 0 ? !disabledInLive : selectedCaseIds.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className={`flex items-start gap-2.5 p-2.5 text-xs ${
                      disabledInLive ? 'opacity-50' : 'cursor-pointer hover:bg-[var(--craft-surface-alt)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabledInLive}
                      onChange={() => toggleCaseSelection(c.id)}
                      className="mt-0.5 accent-[var(--craft-accent)]"
                      aria-label={c.name}
                    />
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-mono text-[11px] font-bold text-[var(--craft-text)] flex items-center gap-2">
                        <span>{c.name}</span>
                        <span className="text-[10px] uppercase text-[var(--craft-muted)]">
                          [{c.category}]
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--craft-muted)] leading-snug">
                        {c.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* Provider Scorecard Table */}
        <div className="lg:col-span-7 border border-[var(--craft-border)] bg-[var(--craft-surface)] flex flex-col">
          <div className="px-4 py-3 border-b border-[var(--craft-border)] bg-[var(--craft-surface-alt)] flex items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-text)]">
              Provider Quality Scorecard (SQLite Aggregates)
            </span>
            <span className="font-mono text-[10px] text-[var(--craft-muted)]">
              Deterministic · Gemini · OpenAI-Compatible
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-mono text-xs">
              <thead>
                <tr className="border-b border-[var(--craft-hairline)] text-[10px] uppercase text-[var(--craft-muted)]">
                  <th className="px-3 py-2.5">Provider</th>
                  <th className="px-3 py-2.5 text-right">Runs</th>
                  <th className="px-3 py-2.5 text-right">Score</th>
                  <th className="px-3 py-2.5 text-right">Patch Acc</th>
                  <th className="px-3 py-2.5 text-right">Auto-Verify</th>
                  <th className="px-3 py-2.5 text-right">Avg Latency</th>
                  <th className="px-3 py-2.5 text-right">Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--craft-hairline)]">
                {scorecard.map((row) => (
                  <tr key={row.provider} className="hover:bg-[var(--craft-surface-alt)]/50">
                    <td className="px-3 py-2.5 font-bold text-[var(--craft-text)] uppercase">
                      {row.provider}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{row.runsCount}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-bold text-signal">
                      {row.runsCount > 0 ? `${row.avgOverallScorePct}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {row.runsCount > 0 ? `${row.avgPatchAccuracyPct}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {row.runsCount > 0 ? `${row.avgAutoVerifyPassRatePct}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[var(--craft-muted)]">
                      {row.runsCount > 0 ? `${row.avgLatencyMs}ms` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[var(--craft-muted)]">
                      {row.totalTokens.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Filterable Eval Run History + Selected Run Evidence */}
          <div className="border-t border-[var(--craft-border)] p-4 space-y-3 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)]">
                Persisted Eval Run History ({filteredRuns.length})
              </span>
              <div className="flex items-center border border-[var(--craft-border)] divide-x divide-[var(--craft-hairline)] font-mono text-[10px]">
                {(['all', 'deterministic', 'gemini', 'openai-compatible'] as const).map((pf) => (
                  <button
                    key={pf}
                    type="button"
                    onClick={() => setProviderFilter(pf)}
                    className={`px-2 py-1 uppercase font-bold cursor-pointer ${
                      providerFilter === pf
                        ? 'bg-[var(--craft-text)] text-[var(--craft-bg)]'
                        : 'text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
                    }`}
                  >
                    {pf === 'openai-compatible' ? 'OpenAI' : pf}
                  </button>
                ))}
              </div>
            </div>

            {filteredRuns.length === 0 ? (
              <div className="border border-dashed border-[var(--craft-hairline)] p-6 text-center font-mono text-xs text-[var(--craft-muted)]">
                No eval runs recorded yet for this filter. Click "Run Eval Suite" to generate an objective SQLite baseline.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="max-h-40 overflow-y-auto border border-[var(--craft-hairline)] divide-y divide-[var(--craft-hairline)] font-mono text-xs">
                  {filteredRuns.map((run) => {
                    const selected = activeRun?.id === run.id;
                    return (
                      <button
                        key={run.id}
                        type="button"
                        onClick={() => setSelectedRunId(run.id)}
                        className={`w-full text-left px-3 py-2 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)]'
                            : 'hover:bg-[var(--craft-surface-alt)]/50 text-[var(--craft-muted)]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-signal">{run.id}</span>
                          <span className="uppercase text-[10px]">{run.provider}</span>
                          <span className="truncate text-[var(--craft-text)]">{run.label}</span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span
                            className={`font-bold ${
                              run.status === 'passed'
                                ? 'text-[var(--craft-status-pass)]'
                                : 'text-signal'
                            }`}
                          >
                            {run.overallScorePct}% ({run.passedCases}/{run.totalCases})
                          </span>
                          <span className="text-[10.5px]">{run.totalDurationMs}ms</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeRun && (
                  <div className="border border-[var(--craft-border)] overflow-x-auto">
                    <div className="px-3 py-2 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-hairline)] flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
                      <span className="font-bold text-[var(--craft-text)]">
                        Evidence Breakdown · {activeRun.id} ({activeRun.model})
                      </span>
                      <span className="text-[var(--craft-muted)] tabular-nums">
                        Patch Acc {activeRun.patchAccuracyPct}% · Auto-Verify {activeRun.autoVerifyPassRatePct}% · Tokens {activeRun.totalTokens}
                      </span>
                    </div>
                    <table className="w-full text-left border-collapse font-mono text-[11px]">
                      <thead>
                        <tr className="border-b border-[var(--craft-hairline)] text-[10px] uppercase text-[var(--craft-muted)]">
                          <th className="px-3 py-2">Case</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2 text-right">Accuracy</th>
                          <th className="px-3 py-2 text-right">Latency</th>
                          <th className="px-3 py-2">Evidence</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--craft-hairline)]">
                        {activeRun.results.map((res) => (
                          <tr key={res.caseId}>
                            <td className="px-3 py-2 font-bold text-[var(--craft-text)] whitespace-nowrap">
                              {res.caseName}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 font-bold ${
                                  res.passed
                                    ? 'text-[var(--craft-status-pass)]'
                                    : 'text-[var(--craft-status-fail)]'
                                }`}
                              >
                                {res.passed ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>{res.passed ? 'PASS' : 'FAIL'}</span>
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {res.patchAccuracyPct}%
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-[var(--craft-muted)]">
                              {res.latencyMs}ms
                            </td>
                            <td className="px-3 py-2 font-sans text-xs text-[var(--craft-muted)]">
                              {res.evidence}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Deterministic Session Replay & Drift Detector */}
      <div className="border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--craft-hairline)] pb-3">
          <div>
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-signal flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>DETERMINISTIC SESSION REPLAY &amp; DRIFT INSPECTOR</span>
            </div>
            <p className="text-xs text-[var(--craft-muted)] mt-0.5">
              Re-execute recorded read-only tool calls and verify staged patch disk hashes against any persisted SQLite Coding Agent session.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select Coding Agent Session to Replay"
              value={effectiveReplaySessionId}
              onChange={(e) => setReplayTargetSessionId(e.target.value)}
              className="border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--craft-text)]"
            >
              {sessions.length === 0 ? (
                <option value="">No SQLite sessions recorded yet</option>
              ) : (
                sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} · {s.provider} ({s.toolCalls.length} tools)
                  </option>
                ))
              )}
            </select>
            <CraftButton
              variant="acid"
              size="sm"
              disabled={!effectiveReplaySessionId || replayMutation.isPending}
              onClick={() => replayMutation.mutate(effectiveReplaySessionId)}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${replayMutation.isPending ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{replayMutation.isPending ? 'Replaying…' : 'Replay Session'}</span>
            </CraftButton>
          </div>
        </div>

        {activeReplay ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--craft-border)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--craft-hairline)] bg-[var(--craft-surface)] font-mono text-xs">
              <div className="p-2.5">
                <div className="text-[10px] uppercase text-[var(--craft-muted)]">Source Session</div>
                <div className="font-bold text-signal mt-0.5">{activeReplay.sourceSessionId}</div>
              </div>
              <div className="p-2.5">
                <div className="text-[10px] uppercase text-[var(--craft-muted)]">Reproducibility</div>
                <div className="font-extrabold tabular-nums text-[var(--craft-status-pass)] mt-0.5">
                  {activeReplay.reproducibilityScorePct}%
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-[10px] uppercase text-[var(--craft-muted)]">Drift Detected</div>
                <div
                  className={`font-extrabold tabular-nums mt-0.5 ${
                    activeReplay.driftCount > 0 ? 'text-[var(--craft-status-fail)]' : 'text-[var(--craft-text)]'
                  }`}
                >
                  {activeReplay.driftCount} step(s)
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-[10px] uppercase text-[var(--craft-muted)]">Replay Duration</div>
                <div className="font-bold tabular-nums text-[var(--craft-text)] mt-0.5">
                  {activeReplay.durationMs}ms ({activeReplay.replayedStepsCount} steps)
                </div>
              </div>
            </div>

            <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono text-[11px]">
                <thead>
                  <tr className="border-b border-[var(--craft-hairline)] bg-[var(--craft-surface-alt)] text-[10px] uppercase text-[var(--craft-muted)]">
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Tool / Patch</th>
                    <th className="px-3 py-2">Orig → Replay</th>
                    <th className="px-3 py-2 text-right">Latency Δ</th>
                    <th className="px-3 py-2">Drift Status</th>
                    <th className="px-3 py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--craft-hairline)]">
                  {activeReplay.steps.map((st) => (
                    <tr key={`${st.stepIndex}-${st.toolCallId}`}>
                      <td className="px-3 py-2 tabular-nums text-[var(--craft-muted)]">
                        {st.stepIndex}
                      </td>
                      <td className="px-3 py-2 font-bold text-[var(--craft-text)]">{st.toolName}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {st.originalOk ? 'OK' : 'ERR'} → {st.replayOk ? 'OK' : 'ERR'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-[var(--craft-muted)]">
                        {st.originalDurationMs}ms → {st.replayDurationMs}ms
                      </td>
                      <td
                        className={`px-3 py-2 font-bold uppercase whitespace-nowrap ${
                          st.driftStatus === 'identical'
                            ? 'text-[var(--craft-status-pass)]'
                            : st.driftStatus === 'output_drift'
                              ? 'text-[var(--craft-status-fail)]'
                              : 'text-signal'
                        }`}
                      >
                        {st.driftStatus}
                      </td>
                      <td className="px-3 py-2 font-sans text-xs text-[var(--craft-muted)]">
                        {st.notes}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="border border-dashed border-[var(--craft-hairline)] bg-[var(--craft-surface)] p-5 text-center font-mono text-xs text-[var(--craft-muted)]">
            No session replays recorded yet. Run the Verifier Sub-Agent or select an existing session above and click "Replay Session".
          </div>
        )}
      </div>
    </div>
  );
}
