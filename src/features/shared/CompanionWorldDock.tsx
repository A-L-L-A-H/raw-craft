import React, { useMemo, useState } from 'react';
import { ArrowRight, Columns2, Radio, Send, X } from 'lucide-react';
import {
  getWorldBySlug,
  type UniverseWorldMeta,
  type WorldSlug,
} from '../../app/world/universeRegistry';
import {
  describeWorldBridge,
  listCompanionCandidates,
} from '../../app/shell/layoutEngine';
import type { NexusEventRecord, WorkItemRecord } from '../../kernel/types';
import { DestinationVignette } from '../../design/illustration/CraftBrandMarks';
import { CraftButton } from '../../components/primitives/CraftPrimitives';

interface CompanionWorldDockProps {
  primaryWorld: UniverseWorldMeta;
  companionWorld: UniverseWorldMeta;
  allWorkItems: WorkItemRecord[];
  nexusEvents: NexusEventRecord[];
  onSelectCompanion: (slug: WorldSlug) => void;
  onNavigateWorld: (slug: WorldSlug) => void;
  onEmitBridgePulse?: (payload: {
    fromWorldSlug: WorldSlug;
    toWorldSlug: WorldSlug;
    workflowCode?: string;
    eventType: string;
    summary: string;
  }) => Promise<void>;
  onClose: () => void;
}

/**
 * Dual-World Split Companion Dock.
 * Lets operators pin a second interconnected World live alongside their active World
 * to monitor its SQLite queue and emit direct cross-world handoff pulses.
 */
export function CompanionWorldDock({
  primaryWorld,
  companionWorld,
  allWorkItems,
  nexusEvents,
  onSelectCompanion,
  onNavigateWorld,
  onEmitBridgePulse,
  onClose,
}: CompanionWorldDockProps) {
  const [sending, setSending] = useState(false);

  const candidates = useMemo(
    () => listCompanionCandidates(primaryWorld.slug),
    [primaryWorld.slug]
  );

  const companionItems = useMemo(
    () => allWorkItems.filter((i) => i.destinationSlug === companionWorld.slug),
    [allWorkItems, companionWorld.slug]
  );

  const companionPulses = useMemo(
    () =>
      nexusEvents.filter(
        (ev) =>
          ev.fromWorldSlug === companionWorld.slug || ev.toWorldSlug === companionWorld.slug
      ),
    [nexusEvents, companionWorld.slug]
  );

  const bridgeLabel = describeWorldBridge(primaryWorld.slug, companionWorld.slug);

  const handleBridgePulse = async () => {
    if (!onEmitBridgePulse || sending) return;
    setSending(true);
    try {
      await onEmitBridgePulse({
        fromWorldSlug: primaryWorld.slug,
        toWorldSlug: companionWorld.slug,
        workflowCode: 'B',
        eventType: 'companion.split_handoff',
        summary: `Dual-World Handoff: ${primaryWorld.name} → ${companionWorld.name} synced from Split Dock`,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <aside
      aria-label={`Companion World Dock: ${companionWorld.name}`}
      className="w-full xl:w-[312px] xl:shrink-0 bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-t-[2px] xl:border-t-0 xl:border-l-[2px] border-[var(--craft-border)] flex flex-col"
    >
      {/* Dock Header */}
      <div className="px-4 py-3 bg-[#17191E] text-[#FAF8F2] border-b-[2px] border-[var(--craft-border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Columns2 className="w-4 h-4 text-[#D9F04A] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-bold text-[#D9F04A] truncate">
              Dual-World Companion · {bridgeLabel}
            </div>
            <div className="font-display text-sm font-extrabold truncate">
              {companionWorld.number} {companionWorld.name}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Companion World Dock"
          className="w-7 h-7 inline-flex items-center justify-center text-[#FAF8F2] hover:bg-[#FF6A24] hover:text-[#17191E] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Quick Switch Companion World Strip */}
      <div className="px-4 py-2.5 border-b border-[var(--craft-border)]/25 bg-[var(--craft-surface)]">
        <label
          htmlFor="companion-world-select"
          className="block font-mono text-[10px] font-bold text-[var(--craft-muted)] mb-1.5"
        >
          Switch Pinned World
        </label>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {candidates.slice(0, 5).map((cand) => {
            const active = cand.slug === companionWorld.slug;
            return (
              <button
                key={cand.slug}
                type="button"
                onClick={() => onSelectCompanion(cand.slug)}
                className={`px-2 py-1 font-mono text-[10.5px] font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#FF6A24] text-[#17191E] border-[#17191E]'
                    : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/35 hover:border-[#FF6A24]'
                }`}
              >
                {cand.number} {cand.name.replace(/^The\s+/i, '')}
              </button>
            );
          })}
        </div>
      </div>

      {/* Companion Identity + Jump Action */}
      <div className="p-4 border-b border-[var(--craft-border)]/25 space-y-3">
        <div className="flex items-start gap-3">
          <DestinationVignette slug={companionWorld.slug} className="w-12 h-12 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[10.5px] text-[#C94D2B] dark:text-[#D9F04A] font-bold">
              {companionWorld.category}
            </div>
            <p className="text-xs text-[var(--craft-muted)] leading-relaxed mt-0.5">
              {companionWorld.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onEmitBridgePulse ? (
            <CraftButton
              variant="acid"
              size="sm"
              disabled={sending}
              onClick={handleBridgePulse}
              className="flex-1"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="truncate">Sync Pulse →</span>
            </CraftButton>
          ) : null}
          <CraftButton
            variant="paper"
            size="sm"
            onClick={() => onNavigateWorld(companionWorld.slug)}
          >
            <span>Open Full</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </CraftButton>
        </div>
      </div>

      {/* Live SQLite Queue of the Companion World */}
      <div className="p-4 border-b border-[var(--craft-border)]/25 space-y-2.5">
        <div className="flex items-center justify-between font-mono text-[11px]">
          <span className="font-bold text-[var(--craft-text)]">Companion Live Queue</span>
          <span className="text-[var(--craft-muted)] tabular-nums">{companionItems.length}</span>
        </div>
        {companionItems.length === 0 ? (
          <p className="text-xs text-[var(--craft-muted)]">
            No active queue items in {companionWorld.name} yet.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--craft-border)]/20">
            {companionItems.slice(0, 5).map((item) => (
              <li key={item.id} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                <div className="text-xs font-semibold text-[var(--craft-text)] truncate">
                  {item.title}
                </div>
                <div className="font-mono text-[10px] text-[var(--craft-muted)] flex items-center justify-between gap-2">
                  <span>
                    {item.kind} · {item.priority}
                  </span>
                  <span className="font-bold text-[#C94D2B] dark:text-[#D9F04A]">
                    {item.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Live Pulses touching Companion World */}
      <div className="p-4 space-y-2.5 flex-1">
        <div className="flex items-center justify-between font-mono text-[11px]">
          <span className="font-bold flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
            <span>Bridge Pulses</span>
          </span>
          <span className="text-[var(--craft-muted)] tabular-nums">{companionPulses.length}</span>
        </div>
        {companionPulses.length === 0 ? (
          <p className="text-xs text-[var(--craft-muted)]">
            Emit a sync pulse above to link {primaryWorld.name} with {companionWorld.name}.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--craft-border)]/20">
            {companionPulses.slice(0, 4).map((ev) => {
              const target = getWorldBySlug(ev.toWorldSlug);
              return (
                <li key={ev.id} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                  <div className="font-mono text-[10px] font-bold text-[#C94D2B] dark:text-[#D9F04A]">
                    WF-{ev.workflowCode} · → {target?.name ?? ev.toWorldSlug}
                  </div>
                  <p className="text-xs text-[var(--craft-text)] leading-snug">{ev.summary}</p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
