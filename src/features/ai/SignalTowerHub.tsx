import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Plus, Radio, Send, Sparkles } from 'lucide-react';
import { UNIVERSE_WORLDS, type WorldSlug } from '../../app/world/universeRegistry';
import { craftApi } from '../../app/providers/apiClient';
import { CraftButton } from '../../components/primitives/CraftPrimitives';

interface SignalTowerHubProps {
  workspaceId: string;
  onNotify: (msg: string) => void;
}

const STARTER_PROMPTS = [
  'Audit bottlenecks between Commerce Harbor, Supply Yard, and Mission Yard for Q4.',
  'Draft a concise operational runbook for Workflow B (Lead to Revenue).',
  'Suggest 3 high-priority tasks for Garage and Cloudworks based on open items.',
];

/**
 * 07 The Signal Tower — Real Gemini 4 Hydrogen SSE Streaming AI Hub.
 * Strictly server-side proxied via /api/ai/stream; propagates honest error states if key is missing.
 */
export function SignalTowerHub({ workspaceId, onNotify }: SignalTowerHubProps) {
  const queryClient = useQueryClient();
  const [contextWorld, setContextWorld] = useState<WorldSlug>('signal-tower');
  const [prompt, setPrompt] = useState('');
  const [activeSessionId, setActiveSessionId] = useState<string | undefined>(undefined);
  const [streaming, setStreaming] = useState(false);
  const [streamedOutput, setStreamedOutput] = useState('');
  const [lastPromptSent, setLastPromptSent] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ['ai-status'],
    queryFn: () => craftApi.getAiStatus(),
  });

  const sessionsQuery = useQuery({
    queryKey: ['ai-sessions', workspaceId],
    queryFn: () => craftApi.listAiSessions(workspaceId),
  });

  const createTaskMutation = useMutation({
    mutationFn: (title: string) =>
      craftApi.createWorkItem({
        workspaceId,
        destinationSlug: contextWorld,
        title: title.slice(0, 120),
        kind: 'note',
        priority: 'high',
        assignee: 'Signal Tower AI',
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['work-items'] });
      void queryClient.invalidateQueries({ queryKey: ['meta'] });
      onNotify(`Converted Signal Tower output into work item "${res.item.title}"`);
    },
    onError: (err: Error) => onNotify(`Could not create work item: ${err.message}`),
  });

  const handleSend = async (textOverride?: string) => {
    const queryText = (textOverride ?? prompt).trim();
    if (!queryText || streaming) return;

    setStreaming(true);
    setErrorMessage(null);
    setStreamedOutput('');
    setLastPromptSent(queryText);
    if (!textOverride) setPrompt('');

    try {
      const result = await craftApi.streamSignalTower(
        {
          workspaceId,
          worldSlug: contextWorld,
          prompt: queryText,
          sessionId: activeSessionId,
        },
        (chunk) => {
          setStreamedOutput((prev) => prev + chunk);
        }
      );
      if (result.sessionId) setActiveSessionId(result.sessionId);
      void queryClient.invalidateQueries({ queryKey: ['ai-sessions', workspaceId] });
      onNotify(`Signal Tower stream completed via ${result.model}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Gemini backend.';
      setErrorMessage(msg);
      onNotify(`Signal Tower error: ${msg}`);
    } finally {
      setStreaming(false);
    }
  };

  const sessions = sessionsQuery.data?.sessions ?? [];
  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? sessions[0];

  return (
    <section className="space-y-4" data-testid="signal-tower-ai-hub">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-extrabold text-[var(--craft-text)] flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
            <span>Signal Tower — Live Gemini Command Console</span>
          </h3>
          <p className="font-mono text-[11px] text-[var(--craft-muted)]">
            Server-proxied SSE streaming grounded in live SQLite World context · Model:{' '}
            <strong className="text-[var(--craft-text)]">
              {statusQuery.data?.model ?? 'gemini-4-hydrogen'}
            </strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="signal-world-context" className="font-mono text-[10.5px] text-[var(--craft-muted)]">
            Context:
          </label>
          <select
            id="signal-world-context"
            value={contextWorld}
            onChange={(e) => setContextWorld(e.target.value as WorldSlug)}
            className="px-2.5 py-1.5 text-xs font-mono bg-[var(--craft-surface)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]"
          >
            {UNIVERSE_WORLDS.map((w) => (
              <option key={w.slug} value={w.slug}>
                {w.number} {w.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Starter Prompt Chips */}
      <div className="flex items-center gap-2 flex-wrap">
        {STARTER_PROMPTS.map((starter) => (
          <button
            key={starter}
            type="button"
            disabled={streaming}
            onClick={() => void handleSend(starter)}
            className="px-2.5 py-1 text-left font-mono text-[10.5px] border border-[var(--craft-border)] bg-[var(--craft-surface)] hover:bg-[#D9F04A] hover:text-[#17191E] text-[var(--craft-text)] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3 h-3 inline mr-1 text-[#FF6A24]" aria-hidden="true" />
            {starter}
          </button>
        ))}
      </div>

      {/* Prompt Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Transmit operational prompt to Signal Tower…"
          className="flex-1 px-3 py-2 text-sm bg-[var(--craft-surface)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)] focus:outline-none focus:border-[#FF6A24]"
        />
        <CraftButton type="submit" variant="primary" size="md" disabled={streaming || !prompt.trim()}>
          <Send className="w-4 h-4" aria-hidden="true" />
          <span>{streaming ? 'Streaming…' : 'Transmit'}</span>
        </CraftButton>
      </form>

      {/* Honest Error Banner (e.g., Missing Key or Upstream 403/429) */}
      {errorMessage && (
        <div
          role="alert"
          className="border-[1.5px] border-[#FF6A24] bg-[#FF6A24]/12 p-3 text-xs text-[var(--craft-text)] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-[#FF6A24] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <div className="font-mono font-bold uppercase text-[#FF6A24]">Signal Transmission Halted</div>
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Live Streaming Output Panel */}
      {(streaming || streamedOutput) && (
        <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--craft-border)]/20 pb-2">
            <span className="font-mono text-[11px] font-extrabold uppercase text-[#FF6A24]">
              {streaming ? 'Live Signal Stream…' : 'Latest Signal Response'}
            </span>
            {!streaming && streamedOutput && (
              <CraftButton
                variant="acid"
                size="sm"
                disabled={createTaskMutation.isPending}
                onClick={() =>
                  createTaskMutation.mutate(
                    lastPromptSent ? `AI Brief: ${lastPromptSent}` : 'Signal Tower Action Plan'
                  )
                }
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Turn into Work Item</span>
              </CraftButton>
            )}
          </div>
          <div className="text-sm text-[var(--craft-text)] whitespace-pre-wrap leading-relaxed font-sans">
            {streamedOutput || 'Waiting for first token from Gemini…'}
          </div>
        </div>
      )}

      {/* Persisted SQLite AI Session History */}
      {activeSession && activeSession.messages.length > 0 && (
        <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-extrabold uppercase text-[var(--craft-muted)]">
              SQLite Session Log · {activeSession.title}
            </span>
            <span className="font-mono text-[10px] text-[var(--craft-muted)]">
              {activeSession.messages.length} messages
            </span>
          </div>
          <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
            {activeSession.messages.map((m) => (
              <div
                key={m.id}
                className={`p-2.5 border text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'border-[var(--craft-border)] bg-[var(--craft-surface)] text-[var(--craft-text)]'
                    : 'border-[#FF6A24]/50 bg-[var(--craft-surface)] text-[var(--craft-text)]'
                }`}
              >
                <div className="font-mono text-[10px] font-extrabold uppercase mb-1 text-[#FF6A24]">
                  {m.role === 'user' ? 'Operator' : `Signal Tower (${activeSession.model})`}
                </div>
                <div className="whitespace-pre-wrap">{m.content}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
