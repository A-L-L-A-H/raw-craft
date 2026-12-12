import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import {
  buildUniverseCommandEntries,
  filterUniverseCommandEntries,
  getWorldBySlug,
  type ContinentId,
  type UniverseCommandEntry,
} from '../universeRegistry';
import { BELLUM_EXPANSION_WORLDS, getAnyBellumWorldBySlug } from '../bellumRegistry';
import type { WorkItemRecord } from '../../../kernel/types';

interface CommandPaletteProps {
  open: boolean;
  workItems?: WorkItemRecord[];
  onClose: () => void;
  onNavigateUniverse: () => void;
  onNavigateContinent: (continentId: ContinentId) => void;
  onNavigateWorld: (slug: string) => void;
  onTraceWorkflow: (workflowCode: string) => void;
  onOpenNexus: () => void;
  onOpenAtlas: () => void;
  onOpenQuickCreate: () => void;
  onOpenInbox: () => void;
  onOpenSystem: () => void;
  onToggleFocus: () => void;
}

type CommandGroupName = UniverseCommandEntry['group'] | '99 Bellum Expansion Worlds';

interface ExtendedCommandEntry extends Omit<UniverseCommandEntry, 'group' | 'worldSlug'> {
  group: CommandGroupName;
  worldSlug?: string;
}

const GROUPS: ReadonlyArray<CommandGroupName> = [
  'Live Work Items (SQLite)',
  'Continents',
  'Worlds',
  '99 Bellum Expansion Worlds',
  'Workflows (A–J)',
  'Universe & Actions',
];

export function CommandPalette({
  open,
  workItems = [],
  onClose,
  onNavigateUniverse,
  onNavigateContinent,
  onNavigateWorld,
  onTraceWorkflow,
  onOpenNexus,
  onOpenAtlas,
  onOpenQuickCreate,
  onOpenInbox,
  onOpenSystem,
  onToggleFocus,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const staticEntries = useMemo<ExtendedCommandEntry[]>(() => {
    const base = buildUniverseCommandEntries() as ExtendedCommandEntry[];
    const expansionEntries: ExtendedCommandEntry[] = BELLUM_EXPANSION_WORLDS.map((sub) => {
      const parent = getWorldBySlug(sub.parentWorldSlug);
      return {
        id: `bellum-${sub.slug}`,
        group: '99 Bellum Expansion Worlds',
        label: `${sub.number} ${sub.name}`,
        subtitle: `${sub.category} · Parent: ${parent ? `${parent.number} ${parent.name}` : sub.parentWorldSlug}`,
        keywords: [
          sub.number,
          sub.name,
          sub.slug,
          sub.category,
          sub.enterpriseDiscipline,
          parent?.name ?? '',
          ...sub.ownedEntities,
          ...sub.referenceEcosystems,
        ]
          .join(' ')
          .toLowerCase(),
        actionType: 'navigate-world',
        worldSlug: sub.slug,
      };
    });
    return [...base, ...expansionEntries];
  }, []);

  const workItemEntries = useMemo<ExtendedCommandEntry[]>(
    () =>
      workItems.map((item) => {
        const ownerWorld = getAnyBellumWorldBySlug(item.destinationSlug);
        const worldLabel = ownerWorld
          ? `${ownerWorld.number} ${ownerWorld.name}`
          : item.destinationSlug;
        return {
          id: `work-item-${item.id}`,
          group: 'Live Work Items (SQLite)',
          label: item.title,
          subtitle: `${item.kind.replace('_', ' ')} · ${item.status.replace('_', ' ')} · ${item.priority} · ${worldLabel}`,
          keywords: [
            item.title,
            item.kind,
            item.status,
            item.priority,
            item.assignee,
            item.destinationSlug,
            worldLabel,
          ]
            .join(' ')
            .toLowerCase(),
          actionType: 'navigate-world',
          worldSlug: ownerWorld?.slug ?? 'mission-yard',
        };
      }),
    [workItems]
  );

  const filtered = useMemo<ExtendedCommandEntry[]>(() => {
    const trimmed = query.trim();
    const matchedStatic = trimmed
      ? (filterUniverseCommandEntries(staticEntries as UniverseCommandEntry[], trimmed) as ExtendedCommandEntry[])
      : [
          ...staticEntries.filter((e) => e.group !== '99 Bellum Expansion Worlds'),
          ...staticEntries.filter((e) => e.group === '99 Bellum Expansion Worlds').slice(0, 8),
        ];
    const matchedWorkItems = trimmed
      ? (filterUniverseCommandEntries(workItemEntries as UniverseCommandEntry[], trimmed) as ExtendedCommandEntry[])
      : workItemEntries.slice(0, 4);
    return [...matchedWorkItems, ...matchedStatic];
  }, [query, staticEntries, workItemEntries]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 15);
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const executeEntry = (entry: ExtendedCommandEntry) => {
    onClose();
    switch (entry.actionType) {
      case 'navigate-universe':
        onNavigateUniverse();
        break;
      case 'navigate-continent':
        if (entry.continentId) onNavigateContinent(entry.continentId);
        break;
      case 'navigate-world':
        if (entry.worldSlug) onNavigateWorld(entry.worldSlug);
        break;
      case 'trace-workflow':
        if (entry.workflowCode) onTraceWorkflow(entry.workflowCode);
        break;
      case 'open-nexus':
        onOpenNexus();
        break;
      case 'open-atlas':
        onOpenAtlas();
        break;
      case 'open-quick-create':
        onOpenQuickCreate();
        break;
      case 'open-inbox':
        onOpenInbox();
        break;
      case 'open-system':
        onOpenSystem();
        break;
      case 'toggle-focus':
        onToggleFocus();
        break;
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-[#17191E]/78 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="CRAFT 27-World Command Palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#F1EEE6] text-[#17191E] border-[2px] border-[#17191E] craft-ink-shadow overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 bg-[#17191E] text-[#FAF8F2] border-b-[2px] border-[#17191E]">
          <Search className="w-4 h-4 text-[#FF6A24] shrink-0" aria-hidden="true" />
          <label htmlFor="craft-command-search" className="sr-only">
            Search 27 CRAFT Worlds, live SQLite work items, 3 Continents, Workflows A–J, and actions
          </label>
          <input
            ref={inputRef}
            id="craft-command-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  filtered.length > 0 ? (prev + 1) % filtered.length : 0
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
                );
              } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                e.preventDefault();
                executeEntry(filtered[selectedIndex]);
              }
            }}
            placeholder="Search all 99 Bellum Worlds (01–99), live work items, ERP/GRC/AIOps domains, Workflows A–J…"
            className="w-full bg-transparent text-sm text-[#FAF8F2] placeholder:text-[#81858D] focus:outline-none"
          />
          <kbd className="font-mono text-[11px] text-[#81858D] border border-[#81858D]/40 px-1.5 py-0.5 shrink-0">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#17191E]/12">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#20232A]/75">
              No CRAFT World, live work item, Continent, Workflow, or action matched &ldquo;{query}&rdquo;.
            </div>
          ) : (
            GROUPS.map((group) => {
              const items = filtered.filter((e) => e.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group} className="py-2">
                  <div className="px-4 py-1 font-mono text-[11px] font-semibold text-[#81858D]">
                    {group} ({items.length})
                  </div>
                  {items.map((entry) => {
                    const flatIdx = filtered.indexOf(entry);
                    const isSelected = flatIdx === selectedIndex;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => executeEntry(entry)}
                        onMouseEnter={() => setSelectedIndex(flatIdx)}
                        className={`w-full px-4 py-2 text-left flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                          isSelected
                            ? group === 'Workflows (A–J)' || group === 'Universe & Actions'
                              ? 'bg-[#D9F04A] text-[#17191E]'
                              : 'bg-[#FF6A24] text-[#17191E]'
                            : 'hover:bg-[#FAF8F2] text-[#17191E]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-display font-bold text-sm truncate">
                            {entry.label}
                          </div>
                          <div
                            className={`text-xs truncate ${
                              isSelected ? 'text-[#17191E]/85' : 'text-[#20232A]/70'
                            }`}
                          >
                            {entry.subtitle}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {entry.shortcut ? (
                            <kbd
                              className={`font-mono text-[11px] px-1.5 py-0.5 border ${
                                isSelected
                                  ? 'border-[#17191E] bg-[#FAF8F2] text-[#17191E]'
                                  : 'border-[#17191E]/25 text-[#20232A]/75'
                              }`}
                            >
                              {entry.shortcut}
                            </kbd>
                          ) : null}
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-[#FAF8F2] border-t border-[#17191E]/15 flex items-center justify-between text-[11px] font-mono text-[#20232A]/70">
          <span>↑↓ Navigate · Enter Open</span>
          <span>CRAFT 99-Bellum Command · 27 Primary + 72 Expansion = 99 Worlds</span>
        </div>
      </div>
    </div>
  );
}
