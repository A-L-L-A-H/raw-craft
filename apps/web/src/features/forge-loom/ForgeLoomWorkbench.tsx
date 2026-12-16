import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bot,
  Cpu,
  FlaskConical,
  FolderCode,
  GitBranch,
  GitCompare,
  GitFork,
  Layers,
  Pin,
  Play,
  ShieldCheck,
  Terminal,
  Workflow,
  X,
} from 'lucide-react';
import { CraftAlert, CraftButton } from '@craft/ui';
import { craftQueryKeys, craftApi,
  craftSdk,
  type BrainTaskDto,
  type CodingAgentSessionDto, } from '@craft/sdk';
import { ExecutionLoomSvg } from './ExecutionLoomSvg';

const SwarmDagPanel = lazy(() =>
  import('./SwarmDagPanel').then((m) => ({ default: m.SwarmDagPanel }))
);
const PipelineBatonPanel = lazy(() =>
  import('./PipelineBatonPanel').then((m) => ({ default: m.PipelineBatonPanel }))
);
const SplitDiffTimeTravel = lazy(() =>
  import('./SplitDiffTimeTravel').then((m) => ({ default: m.SplitDiffTimeTravel }))
);
const EvalArenaPanel = lazy(() =>
  import('./EvalArenaPanel').then((m) => ({ default: m.EvalArenaPanel }))
);
const LocalCodeExplorer = lazy(() =>
  import('./LocalCodeExplorer').then((m) => ({ default: m.LocalCodeExplorer }))
);
const VisualBrainDagEditor = lazy(() =>
  import('./VisualBrainDagEditor').then((m) => ({ default: m.VisualBrainDagEditor }))
);
const McpSkillCartridgeBay = lazy(() =>
  import('./McpSkillCartridgeBay').then((m) => ({ default: m.McpSkillCartridgeBay }))
);
const PolicyGuardSnapshotPanel = lazy(() =>
  import('./PolicyGuardSnapshotPanel').then((m) => ({ default: m.PolicyGuardSnapshotPanel }))
);

type ForgeTabId =
  | 'loom'
  | 'swarm'
  | 'pipeline'
  | 'diff'
  | 'evals'
  | 'explorer'
  | 'brain'
  | 'mcp-skills'
  | 'policy';

interface LiveEventItem {
  type: string;
  sessionId: string;
  timestamp: string;
  data: Record<string, unknown>;
}

const TABS: Array<{ id: ForgeTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'loom', label: 'Loom', icon: Terminal },
  { id: 'swarm', label: 'Swarm DAG', icon: GitFork },
  { id: 'pipeline', label: 'Pipeline', icon: Workflow },
  { id: 'diff', label: 'Split Diff', icon: GitCompare },
  { id: 'evals', label: 'Eval Arena', icon: FlaskConical },
  { id: 'explorer', label: 'Explorer', icon: FolderCode },
  { id: 'brain', label: 'Brain DAG', icon: GitBranch },
  { id: 'mcp-skills', label: 'MCP & Skills', icon: Layers },
  { id: 'policy', label: 'Policy & Doctor', icon: ShieldCheck },
];

export function ForgeLoomWorkbench({
  workspaceId,
  onNotify,
}: {
  workspaceId: string;
  onNotify: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<ForgeTabId>('loom');
  const [provider, setProvider] = useState<'gemini' | 'openai-compatible'>('gemini');
  const [prompt, setPrompt] = useState(
    'Audit monorepo polyglot boundaries, inspect Brain ready queue, and verify workspace gates.'
  );
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [pinnedFiles, setPinnedFiles] = useState<string[]>([
    'apps/coding-agent/ts-cli/src/policyGuard.ts',
  ]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<string>('architect');
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [liveEvents, setLiveEvents] = useState<LiveEventItem[]>([]);

  const agentQuery = useQuery({
    queryKey: craftQueryKeys.forgeLoom.status(),
    queryFn: () => craftApi.getCodingAgentStatus(),
  });

  const dxQuery = useQuery({
    queryKey: craftQueryKeys.controlPlane.dxSummary(),
    queryFn: () => craftApi.getDxSummary(),
  });

  // Live SSE subscription to Forge Loom events via @craft/sdk single gate
  useEffect(() => {
    const subscription = craftSdk.streams.subscribeAgentEvents({
      onOpen: () => setSseConnected(true),
      onEvent: (parsed) => {
        const normalized: LiveEventItem = {
          type: String(parsed.type ?? 'forge.event'),
          sessionId: parsed.sessionId ?? '',
          timestamp: parsed.timestamp ?? new Date().toISOString(),
          data:
            parsed.data && typeof parsed.data === 'object'
              ? (parsed.data as Record<string, unknown>)
              : {},
        };
        setLiveEvents((prev) => [normalized, ...prev].slice(0, 20));
        if (
          parsed.type === 'session.completed' ||
          // A session frame names the status of the session it started or
          // finished, and the panels read that status from the server.
          parsed.type === 'session.status' ||
          parsed.type === 'patch.staged' ||
          parsed.type === 'patch.approved' ||
          parsed.type === 'patch.rolled_back' ||
          parsed.type === 'patch.auto_rolled_back' ||
          parsed.type === 'batch.staged' ||
          parsed.type === 'batch.approved' ||
          parsed.type === 'batch.rejected' ||
          parsed.type === 'batch.rolled_back' ||
          parsed.type === 'batch.auto_rolled_back' ||
          parsed.type === 'pipeline.stage' ||
          parsed.type === 'pipeline.checkpoint' ||
          parsed.type === 'pipeline.completed' ||
          parsed.type === 'pipeline.aborted' ||
          parsed.type === 'eval.completed' ||
          parsed.type === 'eval.replayed'
        ) {
          void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
        }
      },
      onError: () => setSseConnected(false),
    });
    return () => {
      subscription.close();
    };
  }, [queryClient]);

  const verifierMutation = useMutation({
    mutationFn: () =>
      craftApi.runCodingAgentVerifier({
        checks: ['boundaries', 'brain_verify'],
        taskId: activeTaskId ?? undefined,
        pinnedFiles,
      }),
    onSuccess: (res) => {
      setSessionError(null);
      setSelectedSessionId(res.session.id);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(res.session.summary);
    },
    onError: (err: Error) => {
      setSessionError(err.message);
      onNotify(`Verifier pipeline failed: ${err.message}`);
    },
  });

  const runSessionMutation = useMutation({
    mutationFn: () =>
      craftApi.runCodingAgentSession({
        prompt: prompt.trim(),
        provider,
        taskId: activeTaskId ?? undefined,
        pinnedFiles,
      }),
    onSuccess: (res) => {
      setSessionError(null);
      setSelectedSessionId(res.session.id);
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.forgeLoom.all });
      onNotify(`Session ${res.session.id} finished (${res.session.status}) via ${provider}.`);
    },
    onError: (err: Error) => {
      setSessionError(err.message);
      onNotify(err.message);
    },
  });

  const agent = agentQuery.data;
  const dx = dxQuery.data;
  const sessions = agent?.recentSessions ?? [];
  const patches = agent?.stagedPatches ?? [];
  const patchBatches = agent?.patchBatches ?? [];
  const pendingPatchesCount = patches.filter((p) => p.status === 'pending_approval').length;
  const displaySession: CodingAgentSessionDto | null =
    sessions.find((s) => s.id === selectedSessionId) ?? sessions[0] ?? null;

  const selectedSubAgent = agent?.subAgents.find((sa) => sa.role === selectedRole) ?? agent?.subAgents[0];

  const handleTogglePin = (filePath: string) => {
    setPinnedFiles((prev) =>
      prev.includes(filePath) ? prev.filter((p) => p !== filePath) : [...prev, filePath].slice(0, 8)
    );
  };

  const handleDispatchBrainTask = (task: BrainTaskDto) => {
    setActiveTaskId(task.id);
    setPrompt(`Execute Brain task ${task.id}: ${task.title}. Inspect impacted files, verify boundaries, and stage surgical diff.`);
    setActiveTab('loom');
    onNotify(`Loaded Brain Task ${task.id} into Forge Loom prompt.`);
  };

  const geminiProvider = agent?.providers?.find((p) => p.id === 'gemini');
  const openaiProvider = agent?.providers?.find((p) => p.id === 'openai-compatible');

  return (
    <section data-testid="control-plane-coding-agent-panel" className="space-y-5">
      {/* Workbench Masthead */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--craft-border)] pb-4">
        <div className="space-y-1">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-signal flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CRAFT FORGE LOOM · LOCAL-FIRST SQLITE WORKBENCH · DUAL AI + STARTER MCP</span>
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[var(--craft-text)]">
            Autonomous Coding Loom, Split-Diff Time-Travel &amp; Cartridge Bay
          </h2>
          <p className="text-xs text-[var(--craft-muted)] max-w-3xl">
            100% local-first production harness on SQLite with live SSE streaming, 4 specialized sub-agents, 5 built-in Starter MCP servers, Policy Guard rules-as-code, Auto-Verify + Auto-Rollback, and SHA-256 offline workspace snapshots.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <CraftButton
            variant="acid"
            size="sm"
            disabled={verifierMutation.isPending}
            onClick={() => verifierMutation.mutate()}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {verifierMutation.isPending ? 'Running Verifier…' : 'Run Verifier Sub-Agent'}
            </span>
          </CraftButton>
        </div>
      </div>

      {/* Editorial Blueprint Horizontal Sub-Tab Bar (All 6 Tabs Visible, Zero Pills) */}
      <div
        role="tablist"
        aria-label="CRAFT Forge Loom Workbench Sections"
        className="flex flex-wrap items-center gap-0 border-b border-[var(--craft-border)]"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`forge-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 font-mono text-[10.5px] font-bold uppercase tracking-wider whitespace-nowrap inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-signal text-signal bg-[var(--craft-surface-alt)]'
                  : 'border-transparent text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.id === 'diff' && pendingPatchesCount > 0 && (
                <span className="ml-0.5 text-signal tabular-nums">({pendingPatchesCount})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* ===================================================================
          TAB 1: LOOM & SESSIONS (Dual AI, Live DAG Loom, Context Pack, OTel)
         =================================================================== */}
      {activeTab === 'loom' && (
        <div className="space-y-5">
          {/* Live Telemetry & Dual Engine Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 border border-[var(--craft-border)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--craft-hairline)] bg-[var(--craft-surface-alt)] font-mono">
            <div className="p-3">
              <div className="text-[10px] uppercase text-[var(--craft-muted)]">OTel Spans</div>
              <div className="text-xl font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
                {dx?.totalSpans ?? 0}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] uppercase text-[var(--craft-muted)]">SQLite Sessions</div>
              <div className="text-xl font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
                {sessions.length}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] uppercase text-[var(--craft-muted)]">Avg Latency</div>
              <div className="text-xl font-extrabold tabular-nums text-[var(--craft-text)] mt-0.5">
                {dx ? `${Number(dx.avgLatencyMs ?? 0).toFixed(1)}ms` : '0.0ms'}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] uppercase text-[var(--craft-muted)]">Gemini 4</div>
              <div className="text-[11px] font-bold mt-1.5">
                <span className={geminiProvider?.configured ? 'text-[var(--craft-status-pass)]' : 'text-signal'}>
                  {geminiProvider?.configured ? 'READY' : 'KEY NEEDED'}
                </span>
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] uppercase text-[var(--craft-muted)]">OpenAI-Compat</div>
              <div className="text-[11px] font-bold mt-1.5">
                <span className={openaiProvider?.configured ? 'text-[var(--craft-status-pass)]' : 'text-[var(--craft-muted)]'}>
                  {openaiProvider?.configured ? 'READY' : 'LOCAL IDLE'}
                </span>
              </div>
            </div>
          </div>

          {/* Interactive SVG Live Execution DAG Loom */}
          <ExecutionLoomSvg
            session={displaySession}
            subAgents={agent?.subAgents ?? []}
            selectedRole={selectedRole}
            onSelectRole={setSelectedRole}
            liveEvents={liveEvents}
            sseConnected={sseConnected}
          />

          {/* Selected Sub-Agent Spec Strip (Contextual to Clicked SVG Node) */}
          {selectedSubAgent && (
            <div className="border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
              <div className="space-y-0.5">
                <div className="font-bold text-signal inline-flex items-center gap-1.5 uppercase">
                  <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{selectedSubAgent.title}</span>
                  <span className="text-[var(--craft-muted)] font-normal">
                    ({selectedSubAgent.readOnly ? 'READ-ONLY' : 'STAGED DIFF'})
                  </span>
                </div>
                <p className="font-sans text-xs text-[var(--craft-text)]">{selectedSubAgent.mission}</p>
              </div>
              <div className="text-[10.5px] text-[var(--craft-muted)] text-right space-y-0.5">
                <div>
                  Mounted Skills:{' '}
                  <strong className="text-[var(--craft-text)]">
                    {(selectedSubAgent.mountedSkills ?? []).join(', ') || 'none'}
                  </strong>
                </div>
                <div>
                  MCP Servers:{' '}
                  <strong className="text-[var(--craft-text)]">
                    {(selectedSubAgent.mountedMcpServers ?? []).length} attached
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* Dual Provider Session Launcher + Pinned Context Pack */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!prompt.trim()) return;
              runSessionMutation.mutate();
            }}
            className="border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
              <span className="font-bold uppercase text-[var(--craft-text)] inline-flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                <span>
                  Dispatch Forge Loom Orchestrator
                  {activeTaskId ? ` · Linked to ${activeTaskId}` : ''}
                </span>
              </span>

              {/* Dual Provider Toggle (Strictly 2 Providers: Gemini | OpenAI-Compatible) */}
              <div className="inline-flex border border-[var(--craft-border)] bg-[var(--craft-surface)]">
                <button
                  type="button"
                  onClick={() => setProvider('gemini')}
                  className={`px-2.5 py-1 uppercase cursor-pointer transition-colors ${
                    provider === 'gemini'
                      ? 'bg-signal text-ink font-bold'
                      : 'text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
                  }`}
                >
                  Gemini 4 Hydrogen
                </button>
                <button
                  type="button"
                  onClick={() => setProvider('openai-compatible')}
                  className={`px-2.5 py-1 uppercase cursor-pointer border-l border-[var(--craft-border)] transition-colors ${
                    provider === 'openai-compatible'
                      ? 'bg-signal text-ink font-bold'
                      : 'text-[var(--craft-muted)] hover:text-[var(--craft-text)]'
                  }`}
                >
                  OpenAI-Compatible Local
                </button>
              </div>
            </div>

            {/* Pinned Context Pack Bar */}
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
              <span className="text-[var(--craft-muted)] inline-flex items-center gap-1 uppercase">
                <Pin className="w-3 h-3 text-signal" aria-hidden="true" />
                Context Pack ({pinnedFiles.length}):
              </span>
              {pinnedFiles.map((file) => (
                <button
                  key={file}
                  type="button"
                  onClick={() => handleTogglePin(file)}
                  title="Click to unpin file"
                  className="px-2 py-0.5 border border-[var(--craft-border)] bg-[var(--craft-surface)] text-[var(--craft-text)] hover:border-red-500 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{file}</span>
                  <X className="w-3 h-3 text-[var(--craft-muted)]" aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setActiveTab('explorer')}
                className="text-signal font-bold hover:underline cursor-pointer ml-1"
              >
                + Pin files in Explorer
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe a coding task, security audit, or refactor…"
                className="flex-1 px-3 py-2 text-xs font-mono bg-[var(--craft-surface)] border border-[var(--craft-border)] text-[var(--craft-text)] focus:outline-none focus:border-signal"
              />
              <CraftButton
                type="submit"
                variant="primary"
                size="md"
                disabled={runSessionMutation.isPending || !prompt.trim()}
              >
                {runSessionMutation.isPending ? 'Orchestrating…' : 'Dispatch Agent'}
              </CraftButton>
            </div>

            {sessionError && <CraftAlert tone="warning">{sessionError}</CraftAlert>}
          </form>

          {/* Persistent SQLite Session History + Active Session Trace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 border border-[var(--craft-border)] bg-[var(--craft-surface)]">
              <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] font-mono text-[10.5px] font-bold uppercase text-[var(--craft-muted)]">
                Durable SQLite Sessions ({sessions.length})
              </div>
              {sessions.length === 0 ? (
                <div className="p-4 font-mono text-xs text-[var(--craft-muted)]">
                  Click "Run Verifier Sub-Agent" above to record your first durable SQLite session.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--craft-hairline)] max-h-[360px] overflow-y-auto">
                  {sessions.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedSessionId(s.id)}
                        className={`w-full text-left px-3.5 py-2.5 cursor-pointer ${
                          displaySession?.id === s.id
                            ? 'bg-[var(--craft-surface-alt)]'
                            : 'hover:bg-[var(--craft-surface-alt)]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                          <span className="font-bold text-[var(--craft-text)]">{s.id}</span>
                          <span className="text-signal uppercase font-bold">{s.status}</span>
                        </div>
                        <div className="text-xs text-[var(--craft-muted)] truncate mt-0.5">
                          {s.prompt}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--craft-muted)] mt-0.5 tabular-nums">
                          {s.provider ?? s.mode} · {s.durationMs}ms · {s.subAgentRuns.length} sub-agents
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="lg:col-span-8 border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-3">
              {!displaySession ? (
                <div className="p-6 text-center font-mono text-xs text-[var(--craft-muted)]">
                  Select a session or execute the Verifier Sub-Agent to inspect structured sub-agent runs and tool spans.
                </div>
              ) : (
                <div data-testid="coding-agent-session-trace" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-hairline)] pb-2 font-mono text-xs">
                    <span className="font-bold text-[var(--craft-text)]">
                      {displaySession.id} · {displaySession.model} ({displaySession.durationMs}ms)
                    </span>
                    <span className="font-bold uppercase text-signal">
                      {displaySession.status} · trace {displaySession.traceId.slice(0, 12)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--craft-text)] leading-relaxed">
                    {displaySession.summary}
                  </p>

                  {displaySession.subAgentRuns.length > 0 && (
                    <div className="divide-y divide-[var(--craft-hairline)] border border-[var(--craft-hairline)] font-mono text-xs">
                      {displaySession.subAgentRuns.map((sr) => (
                        <div key={sr.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            <strong className="text-signal uppercase mr-2">{sr.role}</strong>
                            <span className="text-[var(--craft-text)]">{sr.summary}</span>
                          </span>
                          <span className="text-[11px] text-[var(--craft-muted)] tabular-nums">
                            {sr.toolCallsCount} tool(s) · {sr.durationMs}ms · {sr.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {displaySession.toolCalls.length > 0 && (
                    <div className="divide-y divide-[var(--craft-hairline)] border border-[var(--craft-hairline)] font-mono text-[11px]">
                      {displaySession.toolCalls.slice(0, 6).map((tc) => (
                        <div key={tc.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <span className="truncate">
                            <strong className="text-[var(--craft-text)]">{tc.subAgent}</strong>
                            <span className="text-[var(--craft-muted)]"> → </span>
                            <span className="text-signal">{tc.toolName}</span>
                            <span className="text-[var(--craft-muted)]"> · {tc.summary}</span>
                          </span>
                          <span className="shrink-0 tabular-nums text-[var(--craft-muted)]">
                            {tc.ok ? 'OK' : 'ERR'} ({tc.durationMs}ms)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Live OTLP Spans Table */}
          <div className="border border-[var(--craft-border)] overflow-x-auto bg-[var(--craft-surface)]">
            <div className="px-3.5 py-2.5 bg-[var(--craft-surface-alt)] border-b border-[var(--craft-border)] font-mono text-[10.5px] font-bold uppercase tracking-wider text-[var(--craft-muted)] flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
                <span>Local OTLP Spans Stream (SQLite DX Tracker)</span>
              </span>
              <span>Services: {(dx?.servicesActive ?? []).join(', ') || 'idle'}</span>
            </div>
            <table className="w-full text-left border-collapse font-mono text-xs">
              <thead>
                <tr className="border-b border-[var(--craft-hairline)] text-[10px] uppercase text-[var(--craft-muted)]">
                  <th className="px-3 py-2">Service</th>
                  <th className="px-3 py-2">Span Operation</th>
                  <th className="px-3 py-2 text-right">Duration</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--craft-hairline)]">
                {(dx?.recentSpans ?? []).slice(0, 6).map((sp, idx) => (
                  <tr key={`${sp.traceId}-${sp.spanId}-${idx}`}>
                    <td className="px-3 py-2 text-[var(--craft-muted)]">{sp.serviceName}</td>
                    <td className="px-3 py-2 font-bold text-[var(--craft-text)]">{sp.operationName}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{sp.durationMs}ms</td>
                    <td
                      className={`px-3 py-2 font-bold ${
                        sp.statusCode === 'ERROR'
                          ? 'text-[var(--craft-status-fail)]'
                          : 'text-[var(--craft-status-pass)]'
                      }`}
                    >
                      {sp.statusCode}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Suspense
        fallback={
          <div className="p-6 border border-[var(--craft-hairline)] bg-[var(--craft-surface)] font-mono text-xs text-[var(--craft-muted)]">
            Loading Forge Loom module…
          </div>
        }
      >
        {/* TAB 2: PARALLEL SWARM DAG ORCHESTRATOR */}
        {activeTab === 'swarm' && (
          <SwarmDagPanel activeTaskId={activeTaskId} onNotify={onNotify} />
        )}

        {/* TAB 3: 4-STAGE PIPELINE BATON */}
        {activeTab === 'pipeline' && (
          <PipelineBatonPanel
            provider={provider}
            onProviderChange={setProvider}
            activeTaskId={activeTaskId}
            pinnedFiles={pinnedFiles}
            onInspectDiffs={() => setActiveTab('diff')}
            onNotify={onNotify}
          />
        )}

        {/* TAB 4: DIFF & TIME-TRAVEL */}
        {activeTab === 'diff' && (
          <SplitDiffTimeTravel patches={patches} batches={patchBatches} onNotify={onNotify} />
        )}

        {/* TAB 5: EVAL ARENA & DETERMINISTIC SESSION REPLAY */}
        {activeTab === 'evals' && <EvalArenaPanel sessions={sessions} onNotify={onNotify} />}

        {/* TAB 6: CODE EXPLORER */}
        {activeTab === 'explorer' && (
          <LocalCodeExplorer
            pinnedFiles={pinnedFiles}
            onTogglePin={handleTogglePin}
            onPatchStaged={() => setActiveTab('diff')}
            onNotify={onNotify}
          />
        )}

        {/* TAB 7: VISUAL BRAIN DAG EDITOR */}
        {activeTab === 'brain' && (
          <VisualBrainDagEditor onNotify={onNotify} onDispatchTask={handleDispatchBrainTask} />
        )}

        {/* TAB 8: MCP & SKILL CARTRIDGE BAY */}
        {activeTab === 'mcp-skills' && (
          <McpSkillCartridgeBay
            mcpServers={agent?.mcpServers ?? []}
            skills={agent?.skills ?? []}
            onNotify={onNotify}
          />
        )}

        {/* TAB 9: POLICY GUARD & SNAPSHOT BACKUP */}
        {activeTab === 'policy' && (
          <PolicyGuardSnapshotPanel
            policy={agent?.policy}
            workspaceId={workspaceId}
            onNotify={onNotify}
          />
        )}
      </Suspense>
    </section>
  );
}
