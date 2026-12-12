import React, { useEffect, useState } from 'react';
import { ArrowRight, Compass, GitBranch, Layers, Sparkles } from 'lucide-react';
import {
  CONTINENTS,
  INDUSTRY_PACKS,
  UNIVERSE_WORKFLOWS,
  UNIVERSE_WORLDS,
  getIndustryPackBySlug,
  getWorkflowByCode,
  type ContinentId,
  type WorldSlug,
} from '../universeRegistry';
import { CraftDialog, CraftButton } from '../../../components/primitives/CraftPrimitives';
import { DestinationVignette } from '../../../design/illustration/CraftBrandMarks';

interface WorldAtlasOverlayProps {
  open: boolean;
  currentSlug: WorldSlug | null;
  activeContinentId: ContinentId | null;
  enabledWorlds: string[];
  industryPackSlug: string;
  initialWorkflowCode?: string | null;
  onClose: () => void;
  onSelectDestination: (slug: WorldSlug) => void;
  onSelectContinent: (continentId: ContinentId) => void;
  onSelectIndustryPack: (packSlug: string) => void;
  onReturnToUniverse: () => void;
}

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
  const [continentTab, setContinentTab] = useState<'all' | ContinentId>('all');
  const [traceCode, setTraceCode] = useState<string | null>(initialWorkflowCode ?? null);

  useEffect(() => {
    if (!open) return;
    if (initialWorkflowCode) {
      setTraceCode(initialWorkflowCode);
      setContinentTab('all');
    } else if (activeContinentId) {
      setContinentTab(activeContinentId);
    }
  }, [open, initialWorkflowCode, activeContinentId]);

  const enabledSet = new Set(enabledWorlds);
  const activePack = getIndustryPackBySlug(industryPackSlug) ?? INDUSTRY_PACKS[0];
  const activeWorkflow = traceCode ? getWorkflowByCode(traceCode) ?? null : null;

  const stepByWorld = new Map<WorldSlug, number>();
  if (activeWorkflow) {
    for (const step of activeWorkflow.steps) {
      if (!stepByWorld.has(step.worldSlug)) {
        stepByWorld.set(step.worldSlug, step.order);
      }
    }
  }

  const baseWorlds =
    continentTab === 'all'
      ? [...UNIVERSE_WORLDS]
      : UNIVERSE_WORLDS.filter((w) => w.continent === continentTab);

  const visibleWorlds = activeWorkflow
    ? [...baseWorlds].sort((a, b) => {
        const stepA = stepByWorld.get(a.slug) ?? 999;
        const stepB = stepByWorld.get(b.slug) ?? 999;
        if (stepA !== stepB) return stepA - stepB;
        return Number(a.number) - Number(b.number);
      })
    : baseWorlds;

  return (
    <CraftDialog
      open={open}
      onClose={onClose}
      title="CRAFT 27-World Atlas & Workflow Tracer"
      subtitle="3 Continents · 27 Operating Worlds · 10 Canonical Cross-World Workflows (A–J)"
      maxWidth="max-w-6xl"
    >
      <div className="space-y-4">
        {/* Top Row: Continent Filter Tabs + Universe Return */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center border-[1.5px] border-[#17191E] bg-[#FAF8F2] p-0.5">
            <button
              type="button"
              onClick={() => setContinentTab('all')}
              className={`px-3 py-1.5 text-xs font-mono font-bold cursor-pointer transition-colors ${
                continentTab === 'all'
                  ? 'bg-[#17191E] text-[#D9F04A]'
                  : 'text-[#17191E] hover:bg-[#F1EEE6]'
              }`}
            >
              All 27 Worlds
            </button>
            {CONTINENTS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setContinentTab(c.id)}
                className={`px-3 py-1.5 text-xs font-mono font-bold cursor-pointer transition-colors ${
                  continentTab === c.id
                    ? 'bg-[#17191E] text-[#D9F04A]'
                    : 'text-[#17191E] hover:bg-[#F1EEE6]'
                }`}
              >
                {c.roman} · {c.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {continentTab !== 'all' && (
              <CraftButton
                variant="paper"
                size="sm"
                onClick={() => {
                  onClose();
                  onSelectContinent(continentTab);
                }}
              >
                <span>Open Continent Map</span>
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

        {/* Main Split: 27-World Grid (Left 8 cols) + Industry Pack & Rocksoul Charter (Right 4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-[48vh] overflow-y-auto pr-1">
              {visibleWorlds.map((world) => {
                const isCurrent = currentSlug === world.slug;
                const isEnabled = enabledSet.has(world.slug);
                const traceStep = stepByWorld.get(world.slug);
                const isDimmedByTrace = Boolean(activeWorkflow && !traceStep);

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
                      <DestinationVignette slug={world.slug} className="w-9 h-9 shrink-0" />
                      <div className="flex items-center gap-1">
                        {traceStep && (
                          <span className="px-1.5 py-0.5 bg-[#17191E] text-[#D9F04A] font-mono text-[10px] font-extrabold">
                            STEP {traceStep}
                          </span>
                        )}
                        <span className="font-mono text-xs font-extrabold">{world.number}</span>
                      </div>
                    </div>

                    <div>
                      <div className="font-display font-extrabold text-sm leading-tight flex items-center gap-1">
                        <span className="truncate">{world.name}</span>
                        {world.isPilotHero && (
                          <Sparkles className="w-3 h-3 text-[#C94D2B] shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <div className="font-mono text-[10.5px] opacity-80 mt-0.5 truncate">
                        {world.category}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[10px] font-mono pt-1 border-t border-[#17191E]/15">
                      <span>{isEnabled ? 'Active' : 'Blueprint'}</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Industry Pack Selector + Vector Rocksoul Operator Charter */}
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

              <div className="grid grid-cols-1 gap-1.5 max-h-[210px] overflow-y-auto pr-0.5">
                {INDUSTRY_PACKS.map((pack) => {
                  const selected = pack.slug === activePack.slug;
                  return (
                    <button
                      key={pack.slug}
                      type="button"
                      onClick={() => onSelectIndustryPack(pack.slug)}
                      className={`text-left px-2.5 py-2 border text-xs transition-colors cursor-pointer ${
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

            {/* Clean Vector Rocksoul Operator Charter Card (No legacy raster!) */}
            <div className="p-3.5 bg-[#17191E] text-[#FAF8F2] border-[2px] border-[#17191E] flex items-center gap-3">
              <img
                src="/assets/illustrations/characters/rocksoul.svg"
                alt="Rocksoul CRAFT Operator"
                referrerPolicy="no-referrer"
                className="w-16 h-16 shrink-0 border border-[#FAF8F2]/20 bg-[#20232A] object-contain"
              />
              <div className="min-w-0 space-y-1">
                <div className="font-mono text-[10px] font-extrabold text-[#FF6A24] uppercase tracking-wider">
                  CRAFT Universe Charter
                </div>
                <div className="font-display text-sm font-extrabold leading-tight">
                  One workspace. Humans &amp; agents.
                </div>
                <div className="font-mono text-[10px] text-[#A5A9B3]">
                  27 modular vector Worlds · Zero overlap
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </CraftDialog>
  );
}
