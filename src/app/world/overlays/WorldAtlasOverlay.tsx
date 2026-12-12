import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  GitBranch,
  Layers,
  Map as MapIcon,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CONTINENTS,
  INDUSTRY_PACKS,
  UNIVERSE_WORKFLOWS,
  getIndustryPackBySlug,
  getWorkflowByCode,
  getWorldBySlug,
  type ContinentId,
  type WorldSlug,
} from '../universeRegistry';
import {
  getSubWorldsForParent,
  searchAll99Worlds,
} from '../bellumRegistry';
import { CraftDialog, CraftButton, DestinationVignette } from '@craft/ui';

interface WorldAtlasOverlayProps {
  open: boolean;
  currentSlug: WorldSlug | null;
  activeContinentId: ContinentId | null;
  enabledWorlds: string[];
  industryPackSlug: string;
  initialWorkflowCode?: string | null;
  onClose: () => void;
  onSelectDestination: (slug: string) => void;
  onSelectContinent: (continentId: ContinentId) => void;
  onSelectIndustryPack: (packSlug: string) => void;
  onReturnToUniverse: () => void;
}

const VECTOR_BLUEPRINT_MAPS = [
  {
    id: 'universe-map',
    label: 'Universe Master',
    src: '/assets/universe-maps/universe-map.svg',
    caption: 'Complete 3-Continent, 99-Bellum (27 Primary + 72 Expansion) & Nexus spatial schematic.',
  },
  {
    id: 'the-core-map',
    label: 'I · The Core',
    src: '/assets/universe-maps/the-core-map.svg',
    caption: 'Primary Worlds 01–09 + 24 Expansion Worlds on the Central Citadel Axis.',
  },
  {
    id: 'the-business-map',
    label: 'II · The Business',
    src: '/assets/universe-maps/the-business-map.svg',
    caption: 'Primary Worlds 10–18 + 26 Expansion Worlds along Commercial Boulevard & Harbor.',
  },
  {
    id: 'the-frontier-map',
    label: 'III · The Frontier',
    src: '/assets/universe-maps/the-frontier-map.svg',
    caption: 'Primary Worlds 19–27 + 22 Expansion Worlds across Governance Ridge & Outer Gate.',
  },
  {
    id: 'nexus-architecture',
    label: 'Nexus Foundation',
    src: '/assets/universe-maps/nexus-architecture.svg',
    caption: '10 shared cross-cutting services operating beneath all 99 Worlds.',
  },
  {
    id: 'transit-network-map',
    label: 'Transit Network',
    src: '/assets/universe-maps/transit-network-map.svg',
    caption: 'Inter-continent Sky Bridge, Signal Pier & Freight Viaduct corridors.',
  },
  {
    id: 'world-relationships',
    label: 'World Relationships',
    src: '/assets/universe-maps/world-relationships.svg',
    caption: 'Canonical data & workflow ownership graph across all 99 Worlds.',
  },
] as const;

type VectorMapId = (typeof VECTOR_BLUEPRINT_MAPS)[number]['id'];

export function WorldAtlasOverlay({
  open,
  currentSlug,
  activeContinentId,
  enabledWorlds,
  industryPackSlug,
  initialWorkflowCode,
  onClose,
  onSelectDestination,
  onSelectContinent,
  onSelectIndustryPack,
  onReturnToUniverse,
}: WorldAtlasOverlayProps) {
  const [viewMode, setViewMode] = useState<'directory' | 'blueprints'>('directory');
  const [tierFilter, setTierFilter] = useState<'all' | 'primary' | 'expansion'>('all');
  const [continentTab, setContinentTab] = useState<'all' | ContinentId>('all');
  const [traceCode, setTraceCode] = useState<string | null>(initialWorkflowCode ?? null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMapId, setSelectedMapId] = useState<VectorMapId>('universe-map');

  useEffect(() => {
    if (!open) return;
    setSearchQuery('');
    if (initialWorkflowCode) {
      setTraceCode(initialWorkflowCode);
      setContinentTab('all');
      setViewMode('directory');
    } else if (activeContinentId) {
      setContinentTab(activeContinentId);
      setSelectedMapId(
        activeContinentId === 'the-core'
          ? 'the-core-map'
          : activeContinentId === 'the-business'
            ? 'the-business-map'
            : 'the-frontier-map'
      );
    }
  }, [open, initialWorkflowCode, activeContinentId]);

  const enabledSet = useMemo(() => new Set(enabledWorlds), [enabledWorlds]);
  const activePack = getIndustryPackBySlug(industryPackSlug) ?? INDUSTRY_PACKS[0];
  const activeWorkflow = traceCode ? getWorkflowByCode(traceCode) ?? null : null;
  const currentWorld = currentSlug ? getWorldBySlug(currentSlug) ?? null : null;

  const stepByWorld = useMemo(() => {
    const map = new Map<WorldSlug, number>();
    if (activeWorkflow) {
      for (const step of activeWorkflow.steps) {
        if (!map.has(step.worldSlug)) {
          map.set(step.worldSlug, step.order);
        }
      }
    }
    return map;
  }, [activeWorkflow]);

  const visibleWorlds = useMemo(() => {
    const matched = searchAll99Worlds(searchQuery, {
      tier: activeWorkflow ? 'primary' : tierFilter,
      continent: continentTab,
    });

    if (!activeWorkflow) return matched;

    return [...matched].sort((a, b) => {
      const stepA = stepByWorld.get(a.slug as WorldSlug) ?? 999;
      const stepB = stepByWorld.get(b.slug as WorldSlug) ?? 999;
      if (stepA !== stepB) return stepA - stepB;
      return Number(a.number) - Number(b.number);
    });
  }, [searchQuery, tierFilter, continentTab, activeWorkflow, stepByWorld]);

  const activeVectorMap =
    VECTOR_BLUEPRINT_MAPS.find((m) => m.id === selectedMapId) ?? VECTOR_BLUEPRINT_MAPS[0];

  return (
    <CraftDialog
      open={open}
      onClose={onClose}
      title="CRAFT 99-Bellum Atlas & Workflow Tracer"
      subtitle="3 Continents · 27 Primary + 72 Expansion = 99 Operating Worlds · Workflows A–J"
      maxWidth="max-w-6xl"
    >
      <div className="space-y-4">
        {/* Top Row: View Switcher + Tier Filter + Continent Filter Tabs + Universe Return */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Directory vs Vector Blueprint Maps toggle */}
            <div className="inline-flex border-[1.5px] border-[#17191E] bg-[#17191E] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('directory')}
                aria-pressed={viewMode === 'directory'}
                className={`px-2.5 py-1.5 text-xs font-mono font-extrabold cursor-pointer transition-colors ${
                  viewMode === 'directory'
                    ? 'bg-[#FF6A24] text-[#17191E]'
                    : 'text-[#FAF8F2] hover:text-[#D9F04A]'
                }`}
              >
                99-World Directory
              </button>
              <button
                type="button"
                onClick={() => setViewMode('blueprints')}
                aria-pressed={viewMode === 'blueprints'}
                className={`px-2.5 py-1.5 text-xs font-mono font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewMode === 'blueprints'
                    ? 'bg-[#D9F04A] text-[#17191E]'
                    : 'text-[#FAF8F2] hover:text-[#D9F04A]'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Vector Maps (7)</span>
              </button>
            </div>

            {viewMode === 'directory' && (
              <>
                <div className="inline-flex items-center border-[1.5px] border-[#17191E] bg-[#FAF8F2] p-0.5">
                  {(
                    [
                      { id: 'all', label: 'All 99' },
                      { id: 'primary', label: '27 Primary' },
                      { id: 'expansion', label: '72 Expansion' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setTierFilter(tab.id);
                        if (tab.id !== 'primary') setTraceCode(null);
                      }}
                      className={`px-2 py-1.5 text-xs font-mono font-bold cursor-pointer transition-colors ${
                        tierFilter === tab.id
                          ? 'bg-[#FF6A24] text-[#17191E]'
                          : 'text-[#17191E] hover:bg-[#F1EEE6]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex flex-wrap items-center border-[1.5px] border-[#17191E] bg-[#FAF8F2] p-0.5">
                  <button
                    type="button"
                    onClick={() => setContinentTab('all')}
                    className={`px-2.5 py-1.5 text-xs font-mono font-bold cursor-pointer transition-colors ${
                      continentTab === 'all'
                        ? 'bg-[#17191E] text-[#D9F04A]'
                        : 'text-[#17191E] hover:bg-[#F1EEE6]'
                    }`}
                  >
                    All Continents
                  </button>
                  {CONTINENTS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setContinentTab(c.id)}
                      className={`px-2.5 py-1.5 text-xs font-mono font-bold cursor-pointer transition-colors ${
                        continentTab === c.id
                          ? 'bg-[#17191E] text-[#D9F04A]'
                          : 'text-[#17191E] hover:bg-[#F1EEE6]'
                      }`}
                    >
                      {c.roman} · {c.name.replace('The ', '')}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {viewMode === 'directory' && continentTab !== 'all' && (
              <CraftButton
                variant="paper"
                size="sm"
                onClick={() => {
                  onClose();
                  onSelectContinent(continentTab);
                }}
              >
                <span>Open Continent Scene</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </CraftButton>
            )}
            <CraftButton
              variant="ink"
              size="sm"
              onClick={() => {
                onClose();
                onReturnToUniverse();
              }}
            >
              <Compass className="w-3.5 h-3.5 text-[#D9F04A]" aria-hidden="true" />
              <span>Universe Panorama</span>
            </CraftButton>
          </div>
        </div>

        {/* ================================================================= */}
        {/* VIEW MODE A: TRUE CRAFT VECTOR SCHEMATIC MAPS (7 Official SVGs)   */}
        {/* ================================================================= */}
        {viewMode === 'blueprints' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {VECTOR_BLUEPRINT_MAPS.map((m) => {
                const selected = m.id === activeVectorMap.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMapId(m.id)}
                    className={`px-2.5 py-1.5 font-mono text-[11px] font-extrabold border-[1.5px] cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#17191E] text-[#D9F04A] border-[#17191E]'
                        : 'bg-[#FAF8F2] text-[#17191E] border-[#17191E]/35 hover:border-[#FF6A24]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div className="bg-[#17191E] border-[2px] border-[#17191E] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#FAF8F2]">
                <span className="font-extrabold text-[#D9F04A] uppercase">
                  {activeVectorMap.label} — Official CRAFT Vector Blueprint
                </span>
                <span className="text-[#A5A9B3]">{activeVectorMap.caption}</span>
              </div>
              <div className="w-full max-h-[54vh] overflow-auto bg-[#12141A] border border-[#343844] p-2 flex items-center justify-center">
                <img
                  src={activeVectorMap.src}
                  alt={`${activeVectorMap.label} CRAFT vector schematic map`}
                  className="w-full h-auto max-h-[50vh] object-contain"
                />
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Workflow Trace Mode (A–J) Selector Bar */}
            <div className="p-3 bg-[#17191E] text-[#FAF8F2] border-[1.5px] border-[#17191E] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#D9F04A]">
                  <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>WORKFLOW TRACE MODE (A–J)</span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setTraceCode(null)}
                    className={`px-2 py-1 font-mono text-[11px] font-bold border cursor-pointer transition-colors ${
                      traceCode === null
                        ? 'bg-[#FF6A24] text-[#17191E] border-[#FF6A24]'
                        : 'bg-[#20232A] text-[#A5A9B3] border-[#343844] hover:text-[#FAF8F2]'
                    }`}
                  >
                    Off
                  </button>
                  {UNIVERSE_WORKFLOWS.map((wf) => {
                    const selected = traceCode === wf.code;
                    return (
                      <button
                        key={wf.code}
                        type="button"
                        aria-label={`Trace Workflow ${wf.code}: ${wf.name}`}
                        onClick={() => {
                          setTraceCode(wf.code);
                          setContinentTab('all');
                        }}
                        className={`px-2 py-1 font-mono text-[11px] font-extrabold border cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#D9F04A] text-[#17191E] border-[#D9F04A]'
                            : 'bg-[#20232A] text-[#FAF8F2] border-[#343844] hover:border-[#FF6A24]'
                        }`}
                      >
                        {wf.code}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeWorkflow && (
                <div className="pt-2 border-t border-[#FAF8F2]/15 space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-extrabold text-[#FF6A24] mr-2">
                        WF-{activeWorkflow.code}
                      </span>
                      <span className="font-display text-sm font-extrabold text-[#FAF8F2]">
                        {activeWorkflow.name}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[#A5A9B3]">
                      Trigger: {activeWorkflow.initiatingEvent}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                    {activeWorkflow.steps.map((step, idx) => (
                      <React.Fragment key={`${activeWorkflow.code}-${step.order}`}>
                        {idx > 0 && <ArrowRight className="w-3 h-3 text-[#FF6A24]" aria-hidden="true" />}
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectDestination(step.worldSlug);
                          }}
                          title={`${step.action} — ${step.dataExchanged}`}
                          className="px-2 py-0.5 bg-[#20232A] hover:bg-[#D9F04A] text-[#FAF8F2] hover:text-[#17191E] border border-[#D9F04A]/60 cursor-pointer transition-colors"
                        >
                          <strong className="text-[#D9F04A] hover:text-[#17191E] mr-1">
                            {step.order}.
                          </strong>
                          {step.worldName.replace('The ', '')}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                  <div className="font-mono text-[11px] text-[#F1EEE6]/75">
                    Outcome: {activeWorkflow.expectedOutcome}
                  </div>
                </div>
              )}
            </div>

            {/* Main Split: Live World Search + 27-World Grid (Left 8 cols) + Industry Packs & Vector Mini-Map (Right 4 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 space-y-3">
                {/* Live World Search Input */}
                <div className="relative flex items-center">
                  <Search
                    className="w-4 h-4 text-[#C94D2B] absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <label htmlFor="atlas-world-search" className="sr-only">
                    Search all 99 Bellum Worlds by name, number, parent domain, or enterprise discipline
                  </label>
                  <input
                    id="atlas-world-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter 99 Worlds by number (01–99), name, parent, or discipline (ERP, PLM, GRC, AIOps, CPQ)…"
                    className="w-full pl-9 pr-9 py-2 bg-[#FAF8F2] text-[#17191E] placeholder:text-[#17191E]/50 border-[1.5px] border-[#17191E] font-mono text-xs focus:outline-2 focus:outline-[#FF6A24]"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear world search"
                      className="absolute right-2.5 p-1 text-[#17191E]/60 hover:text-[#17191E] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                {visibleWorlds.length === 0 ? (
                  <div className="p-8 text-center border-[1.5px] border-dashed border-[#17191E]/35 bg-[#FAF8F2] font-mono text-xs text-[#17191E]/70">
                    No Worlds match &ldquo;{searchQuery}&rdquo;. Try searching a World number (01–99) or discipline.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-[44vh] overflow-y-auto pr-1">
                    {visibleWorlds.map((world) => {
                      const isPrimary = world.tier === 'primary';
                      const parentSlug = (world.parentWorldSlug ?? world.slug) as WorldSlug;
                      const parentMeta = world.parentWorldSlug ? getWorldBySlug(world.parentWorldSlug) : null;
                      const isCurrent = currentSlug === world.slug;
                      const isEnabled = enabledSet.has(parentSlug);
                      const traceStep = isPrimary ? stepByWorld.get(world.slug as WorldSlug) : undefined;
                      const isDimmedByTrace = Boolean(activeWorkflow && !traceStep);
                      const childCount = isPrimary ? getSubWorldsForParent(world.slug as WorldSlug).length : 0;

                      return (
                        <button
                          key={world.slug}
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectDestination(world.slug);
                          }}
                          className={`text-left p-2.5 border-[1.5px] border-[#17191E] transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                            traceStep
                              ? 'bg-[#D9F04A] text-[#17191E] craft-ink-shadow-sm'
                              : isCurrent
                                ? 'bg-[#FF6A24] text-[#17191E] craft-ink-shadow-sm'
                                : isEnabled
                                  ? 'bg-[#FAF8F2] text-[#17191E] hover:bg-[#D9F04A]'
                                  : 'bg-[#E8E4DA] text-[#17191E]/75 hover:bg-[#FAF8F2]'
                          } ${isDimmedByTrace ? 'opacity-35' : ''}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <DestinationVignette slug={parentSlug} className="w-8 h-8 shrink-0" />
                            <div className="flex items-center gap-1">
                              {traceStep && (
                                <span className="px-1.5 py-0.5 bg-[#17191E] text-[#D9F04A] font-mono text-[10px] font-extrabold">
                                  STEP {traceStep}
                                </span>
                              )}
                              <span className="font-mono text-xs font-extrabold tabular-nums">
                                {world.number}
                              </span>
                            </div>
                          </div>

                          <div>
                            <div className="font-display font-extrabold text-sm leading-tight flex items-center gap-1">
                              <span className="truncate">{world.name}</span>
                              {!isPrimary && (
                                <Sparkles className="w-3 h-3 text-[#C94D2B] shrink-0" aria-hidden="true" />
                              )}
                            </div>
                            <div className="font-mono text-[10.5px] opacity-80 mt-0.5 truncate">
                              {world.category}
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[10px] font-mono pt-1 border-t border-[#17191E]/15">
                            <span className="truncate">
                              {isPrimary
                                ? `${isEnabled ? 'Active' : 'Blueprint'} · +${childCount} sub`
                                : `↳ ${parentMeta ? `${parentMeta.number} ${parentMeta.name.replace(/^The\s+/i, '')}` : parentSlug}`}
                            </span>
                            <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Panel: Industry Pack Selector + Current World Relationships + Vector Map Preview */}
              <aside className="lg:col-span-4 space-y-3">
                <div className="p-3.5 bg-[#FAF8F2] border-[1.5px] border-[#17191E] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-mono text-xs font-extrabold text-[#C94D2B]">
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>INDUSTRY PACKS (10)</span>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-[#17191E]">
                      {enabledWorlds.length}/27 active
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 max-h-[180px] overflow-y-auto pr-0.5">
                    {INDUSTRY_PACKS.map((pack) => {
                      const selected = pack.slug === activePack.slug;
                      return (
                        <button
                          key={pack.slug}
                          type="button"
                          onClick={() => onSelectIndustryPack(pack.slug)}
                          className={`text-left px-2.5 py-1.5 border text-xs transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#17191E] text-[#FAF8F2] border-[#17191E]'
                              : 'bg-[#F1EEE6] hover:bg-[#D9F04A] text-[#17191E] border-[#17191E]/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold truncate">{pack.name}</span>
                            <span
                              className={`font-mono text-[10px] shrink-0 ${
                                selected ? 'text-[#D9F04A]' : 'text-[#C94D2B]'
                              }`}
                            >
                              {pack.requiredWorlds.length} Worlds
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Current World Neighbor Relationships (when inside a World) OR Quick Vector Map Card */}
                {currentWorld ? (
                  <div className="p-3 bg-[#17191E] text-[#FAF8F2] border-[2px] border-[#17191E] space-y-2">
                    <div className="font-mono text-[10px] font-extrabold text-[#D9F04A] uppercase tracking-wider">
                      Connected Neighbors of {currentWorld.number} {currentWorld.name}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {currentWorld.neighborRelationships.map((nSlug) => {
                        const neighbor = getWorldBySlug(nSlug);
                        if (!neighbor) return null;
                        return (
                          <button
                            key={neighbor.slug}
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectDestination(neighbor.slug);
                            }}
                            className="px-2 py-1 bg-[#20232A] hover:bg-[#FF6A24] text-[#FAF8F2] hover:text-[#17191E] border border-[#343844] font-mono text-[10px] font-bold cursor-pointer transition-colors"
                          >
                            {neighbor.number} {neighbor.name.replace(/^The\s+/i, '')}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {/* Clickable CRAFT Vector Blueprint Card */}
                <button
                  type="button"
                  onClick={() => setViewMode('blueprints')}
                  className="w-full text-left p-3 bg-[#17191E] hover:bg-[#20232A] text-[#FAF8F2] border-[2px] border-[#17191E] flex items-center gap-3 cursor-pointer transition-colors"
                >
                  <img
                    src="/assets/universe-maps/universe-map.svg"
                    alt="CRAFT Universe Vector Blueprint thumbnail"
                    className="w-20 h-14 shrink-0 border border-[#FAF8F2]/25 bg-[#12141A] object-contain p-0.5"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-mono text-[10px] font-extrabold text-[#FF6A24] uppercase tracking-wider">
                      Official Vector Blueprints
                    </div>
                    <div className="font-display text-sm font-extrabold leading-tight">
                      Inspect 7 Schematic Maps →
                    </div>
                    <div className="font-mono text-[10px] text-[#A5A9B3]">
                      Universe · 3 Continents · Nexus · Transit
                    </div>
                  </div>
                </button>
              </aside>
            </div>
          </>
        )}
      </div>
    </CraftDialog>
  );
}
