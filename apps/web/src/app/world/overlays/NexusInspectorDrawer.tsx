import { useState } from 'react';
import { ArrowRight, GitBranch, Layers, Sparkles } from 'lucide-react';
import {
  NEXUS_CAPABILITIES,
} from '@craft/kernel';
import { getAnyBellumWorldBySlug } from '@craft/kernel';
import type { NexusEventRecord } from '@craft/kernel';
import { CraftDrawer, CraftButton } from '@craft/ui';

interface NexusInspectorDrawerProps {
  open: boolean;
  nexusEvents: NexusEventRecord[];
  onClose: () => void;
  onNavigateWorld: (slug: string) => void;
  onTraceWorkflow: (workflowCode: string) => void;
}

export function NexusInspectorDrawer({
  open,
  nexusEvents,
  onClose,
  onNavigateWorld,
  onTraceWorkflow,
}: NexusInspectorDrawerProps) {
  const [tab, setTab] = useState<'services' | 'events'>('services');

  return (
    <CraftDrawer
      open={open}
      onClose={onClose}
      title="The Nexus — Shared Platform Foundation"
      subtitle="10 cross-cutting shared services connecting all 99 Worlds (27 Primary + 72 Expansion)"
    >
      <div className="space-y-4">
        <div className="inline-flex items-center border-[1.5px] border-ink bg-warm p-0.5 w-full">
          <button
            type="button"
            onClick={() => setTab('services')}
            className={`flex-1 py-1.5 px-3 font-mono text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'services'
                ? 'bg-ink text-acid'
                : 'text-ink hover:bg-bone'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>10 Shared Services</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('events')}
            className={`flex-1 py-1.5 px-3 font-mono text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'events'
                ? 'bg-ink text-acid'
                : 'text-ink hover:bg-bone'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Live Transit Feed ({nexusEvents.length})</span>
          </button>
        </div>

        {tab === 'services' ? (
          <div className="space-y-2.5">
            {NEXUS_CAPABILITIES.map((cap) => (
              <article
                key={cap.id}
                className="p-3.5 bg-warm border-[1.5px] border-ink space-y-1.5"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-display font-extrabold text-sm text-ink">
                    <span className="font-mono text-xs text-rust mr-1.5">{cap.number}</span>
                    {cap.name}
                  </div>
                </div>
                <p className="text-xs text-charcoal/85 leading-relaxed">{cap.summary}</p>
                <div className="pt-1.5 border-t border-ink/12 font-mono text-[10.5px] text-charcoal/75">
                  <strong className="text-ink">Anti-duplication:</strong> {cap.antiDuplicationRule}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {nexusEvents.length === 0 ? (
              <p className="text-sm text-charcoal/75 text-center py-6">
                No Nexus transit events recorded yet. Dispatch a work item or emit a handoff from any World.
              </p>
            ) : (
              nexusEvents.map((ev) => {
                const fromWorld = getAnyBellumWorldBySlug(ev.fromWorldSlug);
                const toWorld = getAnyBellumWorldBySlug(ev.toWorldSlug);
                return (
                  <div
                    key={ev.id}
                    className="p-3.5 bg-warm border-[1.5px] border-ink craft-ink-shadow-sm space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="font-extrabold text-rust">
                        WF-{ev.workflowCode} · {ev.eventType}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onTraceWorkflow(ev.workflowCode);
                        }}
                        className="inline-flex items-center gap-1 text-ink hover:text-signal font-bold cursor-pointer"
                      >
                        <GitBranch className="w-3 h-3" aria-hidden="true" />
                        <span>Trace</span>
                      </button>
                    </div>
                    <p className="text-xs font-medium text-ink leading-relaxed">
                      {ev.summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-ink/12 font-mono text-[10.5px]">
                      {fromWorld && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigateWorld(fromWorld.slug);
                          }}
                          className="px-2 py-0.5 bg-ink text-warm hover:bg-signal hover:text-ink cursor-pointer"
                        >
                          {fromWorld.number} {fromWorld.name.replace('The ', '')}
                        </button>
                      )}
                      <ArrowRight className="w-3 h-3 text-rust" aria-hidden="true" />
                      {toWorld && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigateWorld(toWorld.slug);
                          }}
                          className="px-2 py-0.5 bg-acid text-ink border border-ink hover:bg-signal cursor-pointer font-bold"
                        >
                          {toWorld.number} {toWorld.name.replace('The ', '')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        <div className="pt-2">
          <CraftButton
            variant="ink"
            className="w-full"
            onClick={() => {
              onClose();
              onTraceWorkflow('A');
            }}
          >
            <GitBranch className="w-4 h-4 text-acid" aria-hidden="true" />
            <span>Open Full Workflow Tracer (A–J)</span>
          </CraftButton>
        </div>
      </div>
    </CraftDrawer>
  );
}
