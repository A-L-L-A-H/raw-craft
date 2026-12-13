import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Pause, Play, RotateCcw, SkipForward, Zap, X } from 'lucide-react';
import { getWorkflowByCode, getWorldBySlug, type WorldSlug } from '@craft/kernel';
import { craftQueryKeys, craftApi, type WorkflowRunDto } from '@craft/sdk';

interface WorkflowSimulatorBarProps {
  workflowCode: string;
  workspaceId: string;
  onActiveStepChange: (stepIndex: number | null) => void;
  onJumpWorld: (slug: WorldSlug) => void;
  onClose: () => void;
}

/**
 * Compact floating live Workflow A–J simulator control bar.
 * Supports Preview mode (visual pulse only) and Live Commit mode (persists real SQLite work items & Nexus events).
 */
export function WorkflowSimulatorBar({
  workflowCode,
  workspaceId,
  onActiveStepChange,
  onJumpWorld,
  onClose,
}: WorkflowSimulatorBarProps) {
  const queryClient = useQueryClient();
  const wf = getWorkflowByCode(workflowCode);

  const [mode, setMode] = useState<'preview' | 'live'>('preview');
  const [run, setRun] = useState<WorkflowRunDto | null>(null);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Reset run state whenever the user switches workflow code or mode
  useEffect(() => {
    setRun(null);
    setPlaying(false);
    setStatusMessage(null);
    onActiveStepChange(0);
  }, [workflowCode, mode, onActiveStepChange]);

  const ensureAndStep = async () => {
    if (busy) return;
    setBusy(true);
    try {
      let currentRun = run;
      if (!currentRun) {
        const started = await craftApi.startWorkflowRun({
          workspaceId,
          workflowCode,
          mode,
        });
        currentRun = started.run;
      }
      if (currentRun.status === 'completed') {
        setPlaying(false);
        return;
      }
      const stepped = await craftApi.stepWorkflowRun(currentRun.id);
      setRun(stepped.run);
      onActiveStepChange(stepped.run.currentStepIndex);

      if (stepped.committedEventSummary) {
        setStatusMessage(stepped.committedEventSummary);
      } else {
        const prevStep = stepped.run.steps[Math.max(0, stepped.run.currentStepIndex - 1)];
        setStatusMessage(
          prevStep
            ? `Previewed Step ${prevStep.stepOrder}: ${prevStep.worldName}`
            : `Stepped WF-${workflowCode}`
        );
      }

      if (mode === 'live') {
        void queryClient.invalidateQueries({ queryKey: craftQueryKeys.nexus.all });
        void queryClient.invalidateQueries({ queryKey: craftQueryKeys.workItems.all });
        void queryClient.invalidateQueries({ queryKey: craftQueryKeys.notifications.all });
      }

      if (stepped.run.status === 'completed') {
        setPlaying(false);
      }
    } catch (err) {
      setPlaying(false);
      setStatusMessage(err instanceof Error ? err.message : 'Simulator step failed');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      void ensureAndStep();
    }, 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, run?.currentStepIndex, run?.status]);

  const handleReset = async () => {
    setPlaying(false);
    if (!run) {
      onActiveStepChange(0);
      setStatusMessage(null);
      return;
    }
    setBusy(true);
    try {
      const res = await craftApi.resetWorkflowRun(run.id);
      setRun(res.run);
      onActiveStepChange(0);
      setStatusMessage('Reset to Step 1');
    } finally {
      setBusy(false);
    }
  };

  if (!wf) return null;

  const stepIndex = run?.currentStepIndex ?? 0;
  const isCompleted = run?.status === 'completed';
  const activeStep = wf.steps[Math.min(stepIndex, wf.steps.length - 1)];
  const activeWorld = activeStep ? getWorldBySlug(activeStep.worldSlug) : null;

  return (
    <div
      data-testid="workflow-simulator-bar"
      className="pointer-events-auto absolute bottom-14 left-1/2 -translate-x-1/2 z-20 max-w-[94vw] bg-ink/95 text-warm border-2 border-acid px-3 py-2 shadow-[5px_5px_0_var(--craft-shadow)] flex items-center gap-3 flex-wrap"
    >
      <div className="flex items-center gap-2">
        <span className="px-1.5 py-0.5 bg-acid text-ink font-mono text-[10px] font-extrabold uppercase">
          WF-{wf.code}
        </span>
        <div className="leading-tight">
          <div className="font-display text-xs font-extrabold uppercase tracking-wide text-warm">
            {wf.name}
          </div>
          <div className="font-mono text-[10px] text-steel max-w-[300px] truncate">
            {isCompleted
              ? `Completed ${wf.steps.length}/${wf.steps.length} steps${mode === 'live' ? ' · Committed to SQLite' : ''}`
              : activeStep && activeWorld
                ? `Step ${activeStep.order}/${wf.steps.length}: ${activeWorld.number} ${activeWorld.name} — ${activeStep.action}`
                : statusMessage ?? 'Ready to simulate'}
          </div>
        </div>
      </div>

      {/* Mode Switch: Preview vs Live SQLite Commit */}
      <div className="flex items-center border border-steel/40 font-mono text-[10px] font-bold">
        <button
          type="button"
          onClick={() => setMode('preview')}
          className={`px-2 py-1 cursor-pointer ${
            mode === 'preview' ? 'bg-bone text-ink' : 'text-steel hover:text-warm'
          }`}
        >
          Preview
        </button>
        <button
          type="button"
          onClick={() => setMode('live')}
          className={`px-2 py-1 inline-flex items-center gap-1 cursor-pointer ${
            mode === 'live' ? 'bg-signal text-ink' : 'text-steel hover:text-warm'
          }`}
        >
          <Zap className="w-3 h-3" aria-hidden="true" />
          <span>Live DB</span>
        </button>
      </div>

      {/* Transport Controls */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          disabled={isCompleted || busy}
          aria-label={playing ? 'Pause workflow simulation' : 'Play workflow simulation'}
          className="px-2 py-1 bg-acid hover:bg-warm disabled:opacity-45 text-ink font-mono text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
        >
          {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <span>{playing ? 'Pause' : 'Play'}</span>
        </button>
        <button
          type="button"
          onClick={() => void ensureAndStep()}
          disabled={isCompleted || busy}
          aria-label="Step workflow forward"
          className="px-2 py-1 bg-charcoal hover:bg-signal hover:text-ink disabled:opacity-45 text-warm border border-steel/45 font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
        >
          <SkipForward className="w-3 h-3" />
          <span>Step</span>
        </button>
        <button
          type="button"
          onClick={() => void handleReset()}
          disabled={busy}
          aria-label="Reset workflow run"
          className="p-1.5 bg-charcoal hover:bg-charcoal/80 text-warm border border-steel/45 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
        {activeWorld && (
          <button
            type="button"
            onClick={() => onJumpWorld(activeWorld.slug)}
            className="px-2 py-1 bg-charcoal hover:bg-acid hover:text-ink text-acid border border-acid/50 font-mono text-[10px] font-bold cursor-pointer"
          >
            Enter {activeWorld.number} →
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close workflow simulator"
          className="p-1.5 text-steel hover:text-signal cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
