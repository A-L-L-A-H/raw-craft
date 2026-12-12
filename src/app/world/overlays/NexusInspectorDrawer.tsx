import React, { useState } from 'react';
import { ArrowRight, GitBranch, Layers, Sparkles } from 'lucide-react';
import {
  NEXUS_CAPABILITIES,
} from '../universeRegistry';
import { getAnyBellumWorldBySlug } from '../bellumRegistry';
import type { NexusEventRecord } from '../../../kernel/types';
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
        <div className="inline-flex items-center border-[1.5px] border-[#17191E] bg-[#FAF8F2] p-0.5 w-full">
          <button
            type="button"
            onClick={() => setTab('services')}
            className={`flex-1 py-1.5 px-3 font-mono text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'services'
                ? 'bg-[#17191E] text-[#D9F04A]'
                : 'text-[#17191E] hover:bg-[#F1EEE6]'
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
                ? 'bg-[#17191E] text-[#D9F04A]'
                : 'text-[#17191E] hover:bg-[#F1EEE6]'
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
                className="p-3.5 bg-[#FAF8F2] border-[1.5px] border-[#17191E] space-y-1.5"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-display font-extrabold text-sm text-[#17191E]">
                    <span className="font-mono text-xs text-[#C94D2B] mr-1.5">{cap.number}</span>
                    {cap.name}
                  </div>
                </div>
                <p className="text-xs text-[#20232A]/85 leading-relaxed">{cap.summary}</p>
                <div className="pt-1.5 border-t border-[#17191E]/12 font-mono text-[10.5px] text-[#20232A]/75">
                  <strong className="text-[#17191E]">Anti-duplication:</strong> {cap.antiDuplicationRule}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {nexusEvents.length === 0 ? (
              <p className="text-sm text-[#20232A]/75 text-center py-6">
                No Nexus transit events recorded yet. Dispatch a work item or emit a handoff from any World.
              </p>
            ) : (
              nexusEvents.map((ev) => {
                const fromWorld = getAnyBellumWorldBySlug(ev.fromWorldSlug);
                const toWorld = getAnyBellumWorldBySlug(ev.toWorldSlug);
                return (
                  <div
                    key={ev.id}
                    className="p-3.5 bg-[#FAF8F2] border-[1.5px] border-[#17191E] craft-ink-shadow-sm space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="font-extrabold text-[#C94D2B]">
                        WF-{ev.workflowCode} · {ev.eventType}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onTraceWorkflow(ev.workflowCode);
                        }}
                        className="inline-flex items-center gap-1 text-[#17191E] hover:text-[#FF6A24] font-bold cursor-pointer"
                      >
                        <GitBranch className="w-3 h-3" aria-hidden="true" />
                        <span>Trace</span>
                      </button>
                    </div>
                    <p className="text-xs font-medium text-[#17191E] leading-relaxed">
                      {ev.summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#17191E]/12 font-mono text-[10.5px]">
                      {fromWorld && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigateWorld(fromWorld.slug);
                          }}
                          className="px-2 py-0.5 bg-[#17191E] text-[#FAF8F2] hover:bg-[#FF6A24] hover:text-[#17191E] cursor-pointer"
                        >
                          {fromWorld.number} {fromWorld.name.replace('The ', '')}
                        </button>
                      )}
                      <ArrowRight className="w-3 h-3 text-[#C94D2B]" aria-hidden="true" />
                      {toWorld && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigateWorld(toWorld.slug);
                          }}
                          className="px-2 py-0.5 bg-[#D9F04A] text-[#17191E] border border-[#17191E] hover:bg-[#FF6A24] cursor-pointer font-bold"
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
            <GitBranch className="w-4 h-4 text-[#D9F04A]" aria-hidden="true" />
            <span>Open Full Workflow Tracer (A–J)</span>
          </CraftButton>
        </div>
      </div>
    </CraftDrawer>
  );
}
