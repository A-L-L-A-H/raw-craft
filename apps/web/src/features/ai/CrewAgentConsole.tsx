import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Check, ShieldCheck, Sparkles, X } from 'lucide-react';
import { craftQueryKeys, craftApi } from '@craft/sdk';
import { CraftAlert, CraftButton, CraftCodeBlock, CraftInput } from '@craft/ui';

interface CrewAgentConsoleProps {
  workspaceId: string;
  onNotify: (msg: string) => void;
}

const AGENT_PERSONAS = [
  { id: 'Ops Dispatch Bot', role: 'Cross-World Operations & Routing' },
  { id: 'Commerce Coordinator', role: 'Order Fulfillment & Supply Sync' },
  { id: 'Guardian Auditor', role: 'Compliance Pulses & Risk Triage' },
];

const MISSION_PRESETS = [
  'Create a high-priority task in Garage to verify API latency and emit a Nexus pulse from Crew District to Cloudworks.',
  'Create a delivery work item in Supply Yard for Q4 inventory restock and activate Observatory if dormant.',
];

/**
 * 04 The Crew District — Real Gemini Function-Calling Agent Mission Planner
 * with mandatory Human-in-the-Loop Approval Gate backed by SQLite.
 */
export function CrewAgentConsole({ workspaceId, onNotify }: CrewAgentConsoleProps) {
  const queryClient = useQueryClient();
  const [persona, setPersona] = useState(AGENT_PERSONAS[0].id);
  const [missionPrompt, setMissionPrompt] = useState('');
  const [planError, setPlanError] = useState<string | null>(null);

  const proposalsQuery = useQuery({
    queryKey: craftQueryKeys.ai.proposals(workspaceId),
    queryFn: () => craftApi.listAgentProposals(workspaceId),
  });

  const planMutation = useMutation({
    mutationFn: (promptText: string) =>
      craftApi.planCrewAgentMission({
        workspaceId,
        agentPersona: persona,
        missionPrompt: promptText,
      }),
    onSuccess: (res) => {
      setPlanError(null);
      setMissionPrompt('');
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.ai.proposals(workspaceId) });
      onNotify(`${persona} proposed ${res.proposals.length} action(s) awaiting your approval.`);
    },
    onError: (err: Error) => {
      setPlanError(err.message);
      onNotify(`Agent planning halted: ${err.message}`);
    },
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => craftApi.approveAgentProposal(id, workspaceId),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.ai.proposals(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.workItems.all });
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.nexus.all });
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.workspaces.all });
      onNotify(res.proposal.executionResult ?? 'Approved and executed agent action.');
    },
    onError: (err: Error) => onNotify(`Execution error: ${err.message}`),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => craftApi.rejectAgentProposal(id, workspaceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: craftQueryKeys.ai.proposals(workspaceId) });
      onNotify('Rejected agent proposal.');
    },
    onError: (err: Error) => onNotify(`Rejection error: ${err.message}`),
  });

  const proposals = proposalsQuery.data?.proposals ?? [];
  const pendingCount = proposals.filter((p) => p.status === 'pending').length;

  return (
    <section className="space-y-4" data-testid="crew-agent-console">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-extrabold text-[var(--craft-text)] flex items-center gap-2">
            <Bot className="w-4 h-4 text-signal" aria-hidden="true" />
            <span>Crew District — Gemini Agent Mission & Approval Gate</span>
          </h3>
          <p className="font-mono text-[11px] text-[var(--craft-muted)]">
            Real Gemini function calling · Strict 4-tool allowlist · Zero DB mutation until human approval
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] font-mono text-[11px] font-bold text-[var(--craft-text)] tabular-nums">
          <ShieldCheck className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
          <span>{pendingCount} Pending Approval</span>
        </span>
      </div>

      {/* Persona Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {AGENT_PERSONAS.map((agent) => {
          const active = persona === agent.id;
          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => setPersona(agent.id)}
              className={`p-3 text-left border-[1.5px] transition-colors cursor-pointer ${
                active
                  ? 'border-ink bg-acid text-ink'
                  : 'border-[var(--craft-border)] bg-[var(--craft-surface)] text-[var(--craft-text)] hover:border-signal'
              }`}
            >
              <div className="font-display text-xs font-extrabold">{agent.id}</div>
              <div
                className={`font-mono text-[10px] mt-0.5 ${
                  active ? 'text-ink/80' : 'text-[var(--craft-muted)]'
                }`}
              >
                {agent.role}
              </div>
            </button>
          );
        })}
      </div>

      {/* Quick Mission Presets */}
      <div className="flex items-center gap-2 flex-wrap">
        {MISSION_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            disabled={planMutation.isPending}
            onClick={() => planMutation.mutate(preset)}
            className="px-2.5 py-1 text-left font-mono text-[10.5px] border border-[var(--craft-border)] bg-[var(--craft-surface)] hover:bg-signal hover:text-ink text-[var(--craft-text)] cursor-pointer"
          >
            <Sparkles className="w-3 h-3 inline mr-1" aria-hidden="true" />
            {preset}
          </button>
        ))}
      </div>

      {/* Mission Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = missionPrompt.trim();
          if (!trimmed) return;
          planMutation.mutate(trimmed);
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <CraftInput
          type="text"
          value={missionPrompt}
          onChange={(e) => setMissionPrompt(e.target.value)}
          placeholder={`Assign a mission to ${persona}…`}
          className="flex-1"
        />
        <CraftButton
          type="submit"
          variant="primary"
          size="md"
          disabled={planMutation.isPending || !missionPrompt.trim()}
        >
          <Bot className="w-4 h-4" aria-hidden="true" />
          <span>{planMutation.isPending ? 'Planning…' : 'Propose Actions'}</span>
        </CraftButton>
      </form>

      {planError && <CraftAlert tone="warning">{planError}</CraftAlert>}

      {/* Human-in-the-Loop Approval Queue */}
      <div className="space-y-2.5">
        <div className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-[var(--craft-muted)]">
          Approval Queue ({proposals.length} total proposals in SQLite)
        </div>

        {proposals.length === 0 ? (
          <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-5 text-center font-mono text-xs text-[var(--craft-muted)]">
            No agent action proposals yet. Submit a mission above to let Gemini plan structured SQLite actions for review.
          </div>
        ) : (
          <div className="space-y-2.5">
            {proposals.map((prop) => (
              <article
                key={prop.id}
                className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[10px] font-extrabold uppercase px-1.5 py-0.5 bg-ink text-acid">
                        {prop.toolName}
                      </span>
                      <span className="font-display text-xs font-extrabold text-[var(--craft-text)]">
                        {prop.agentPersona}
                      </span>
                      <span
                        className={`font-mono text-[10px] font-extrabold uppercase px-1.5 py-0.5 border ${
                          prop.status === 'pending'
                            ? 'bg-[var(--craft-status-warn-bg)] text-[var(--craft-status-warn)] border-[var(--craft-status-warn)]'
                            : prop.status === 'executed'
                              ? 'bg-acid text-ink border-ink'
                              : 'bg-[var(--craft-surface-alt)] text-[var(--craft-muted)] border-[var(--craft-border)]'
                        }`}
                      >
                        {prop.status}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--craft-muted)] mt-1">{prop.missionPrompt}</p>
                  </div>

                  {prop.status === 'pending' && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <CraftButton
                        variant="acid"
                        size="sm"
                        disabled={approveMutation.isPending || rejectMutation.isPending}
                        onClick={() => approveMutation.mutate(prop.id)}
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Approve & Execute</span>
                      </CraftButton>
                      <CraftButton
                        variant="paper"
                        size="sm"
                        disabled={approveMutation.isPending || rejectMutation.isPending}
                        onClick={() => rejectMutation.mutate(prop.id)}
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </CraftButton>
                    </div>
                  )}
                </div>

                <CraftCodeBlock
                  code={JSON.stringify(prop.toolArgs, null, 2)}
                  title="Tool arguments"
                  language="json"
                  maxHeightClass="max-h-40"
                  className="text-[10.5px]"
                />

                {prop.executionResult && (
                  <div className="font-mono text-[10.5px] text-signal dark:text-acid">
                    Result: {prop.executionResult}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
