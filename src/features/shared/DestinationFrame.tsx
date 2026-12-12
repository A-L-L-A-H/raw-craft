import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Columns2,
  Eye,
  EyeOff,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  INDUSTRY_PACKS,
  getContinentById,
  getWorldBySlug,
  getWorldsByContinent,
  type ContinentId,
  type UniverseWorldMeta,
  type WorldSlug,
} from '../../app/world/universeRegistry';
import { getSubWorldsForParent } from '../../app/world/bellumRegistry';
import { resolveDefaultCompanionWorld } from '../../app/shell/layoutEngine';
import type { NexusEventRecord, WorkItemRecord } from '../../kernel/types';
import { CraftButton } from '@craft/ui';
import { WorldHeroBanner, type WorldHeroWing } from '../../app/world/scenes/WorldHeroBanner';
import { CompanionWorldDock } from './CompanionWorldDock';

interface DestinationFrameProps {
  world: UniverseWorldMeta;
  workspaceName: string;
  liveDataLabel?: string;
  isWorldActive: boolean;
  enabledWorlds?: readonly string[];
  focusMode: boolean;
  activeWing?: string;
  dynamicWings?: readonly WorldHeroWing[];
  allWorkItems?: WorkItemRecord[];
  nexusEvents?: NexusEventRecord[];
  companionOpen?: boolean;
  onToggleCompanion?: (open: boolean) => void;
  onSelectWing?: (wingId: string) => void;
  onToggleWorldActive: (slug: WorldSlug) => void;
  onReturnToContinent: (continentId: ContinentId) => void;
  onReturnToUniverse: () => void;
  onNavigateDestination: (slug: string) => void;
  onEmitNexusEvent?: (payload: {
    fromWorldSlug: WorldSlug;
    toWorldSlug: WorldSlug;
    workflowCode?: string;
    eventType: string;
    summary: string;
  }) => Promise<void>;
  onQuickCreate: () => void;
  children: React.ReactNode;
}

/**
 * Anti-Mainstream CRAFT World Layout:
 * Sticky Left Architectural Anchor (Dark Ink Plate with Diorama, Giant Issue Number, Chapter Rail)
 * + Right Edge-to-Edge Kinetic Broadsheet Workspace + Optional Dual-World Companion Split Dock.
 */
export function DestinationFrame({
  world,
  workspaceName,
  liveDataLabel,
  isWorldActive,
  enabledWorlds = [],
  focusMode,
  activeWing,
  dynamicWings = [],
  allWorkItems = [],
  nexusEvents = [],
  companionOpen: controlledCompanionOpen,
  onToggleCompanion,
  onSelectWing,
  onToggleWorldActive,
  onReturnToContinent,
  onReturnToUniverse,
  onNavigateDestination,
  onEmitNexusEvent,
  onQuickCreate,
  children,
}: DestinationFrameProps) {
  const continent = getContinentById(world.continent);
  const continentSiblings = getWorldsByContinent(world.continent);
  const subWorlds = getSubWorldsForParent(world.slug);
  const connected = world.neighborRelationships
    .map((slug) => getWorldBySlug(slug))
    .filter((w): w is UniverseWorldMeta => Boolean(w));

  const [showDiorama, setShowDiorama] = useState(true);
  const [uncontrolledCompanionOpen, setUncontrolledCompanionOpen] = useState(false);
  const companionOpen = controlledCompanionOpen ?? uncontrolledCompanionOpen;
  const setCompanionOpen = (next: boolean) => {
    setUncontrolledCompanionOpen(next);
    onToggleCompanion?.(next);
  };
  const [companionSlug, setCompanionSlug] = useState<WorldSlug>(
    () => resolveDefaultCompanionWorld(world.slug).slug
  );

  useEffect(() => {
    setCompanionSlug((prev) => resolveDefaultCompanionWorld(world.slug, prev).slug);
  }, [world.slug]);

  const companionWorld = resolveDefaultCompanionWorld(world.slug, companionSlug);
  const recommendingPacks = INDUSTRY_PACKS.filter((p) => p.requiredWorlds.includes(world.slug));

  const heroChar =
    world.slug === 'headquarters' || world.slug === 'mission-yard' || world.slug === 'town-square'
      ? '/assets/illustrations/characters/rocksoul.svg'
      : world.slug === 'workshop' ||
          world.slug === 'garage' ||
          world.slug === 'product-foundry' ||
          world.slug === 'market-square'
        ? '/assets/illustrations/characters/craft-cat.svg'
        : world.slug === 'crew-district' ||
            world.slug === 'cloudworks' ||
            world.slug === 'operations-plant' ||
            world.slug === 'circuit-lab' ||
            world.slug === 'signal-tower'
          ? '/assets/illustrations/characters/craft-bot.svg'
          : world.slug === 'commerce-harbor' ||
              world.slug === 'exchange' ||
              world.slug === 'treasury' ||
              world.slug === 'supply-yard' ||
              world.slug === 'bazaar'
            ? '/assets/illustrations/characters/rocks-mascot.svg'
            : '/assets/illustrations/characters/muthenroshi.svg';

  const stageBg =
    world.continent === 'the-core'
      ? 'from-[#2A1D19] via-[#1C1E26] to-[#12141A]'
      : world.continent === 'the-business'
        ? 'from-[#282124] via-[#1B222C] to-[#12141A]'
        : 'from-[#1B2624] via-[#181D27] to-[#12141A]';

  return (
    <main
      data-focus-mode={focusMode ? 'true' : 'false'}
      className="min-h-[calc(100dvh-50px)] bg-[var(--craft-canvas)] text-[var(--craft-text)] flex flex-col xl:flex-row"
    >
      {/* =================================================================== */}
      {/* LEFT STICKY ARCHITECTURAL ANCHOR PLATE (312px desktop, dark studio) */}
      {/* =================================================================== */}
      <aside
        aria-label={`${world.name} architectural anchor`}
        className="w-full xl:w-[312px] xl:shrink-0 xl:sticky xl:top-[50px] xl:h-[calc(100dvh-50px)] xl:overflow-y-auto bg-[#17191E] text-[#FAF8F2] border-b-[2px] xl:border-b-0 xl:border-r-[2px] border-[var(--craft-border)] flex flex-col justify-between"
      >
        <div>
          {/* Top Continent & Activation Stamp Strip */}
          <div className="px-4 py-3 border-b border-[#FAF8F2]/15 flex items-center justify-between gap-2">
            {continent ? (
              <button
                type="button"
                onClick={() => onReturnToContinent(continent.id)}
                className="font-mono text-[10.5px] font-extrabold uppercase tracking-wider text-[#FAF8F2] hover:text-[#FF6A24] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
                <span>
                  {continent.roman} · {continent.name}
                </span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onToggleWorldActive(world.slug)}
              className={`inline-flex items-center gap-1 px-2 py-1 font-mono text-[10px] font-extrabold uppercase border transition-colors cursor-pointer ${
                isWorldActive
                  ? 'bg-[#20232A] text-[#D9F04A] border-[#D9F04A]/60 hover:border-[#FAF8F2]'
                  : 'bg-[#D9F04A] text-[#17191E] border-[#17191E] hover:bg-[#FAF8F2]'
              }`}
            >
              {isWorldActive ? (
                <>
                  <Check className="w-3 h-3" aria-hidden="true" />
                  <span>Active</span>
                </>
              ) : (
                <>
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>Activate</span>
                </>
              )}
            </button>
          </div>

          {/* Architectural Diorama Stage */}
          <div
            className={`relative h-[140px] xl:h-[192px] bg-gradient-to-b ${stageBg} craft-halftone-dark border-b border-[#FAF8F2]/15 overflow-hidden flex items-center justify-center`}
          >
            {/* Subtle continent horizon line */}
            <div className="absolute inset-x-0 bottom-6 h-px bg-[#FF6A24]/45" aria-hidden="true" />
            <img
              src={world.svgAssetPath}
              alt={`${world.name} architectural landmark`}
              className="relative z-10 w-32 h-32 xl:w-40 xl:h-40 object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.7)]"
            />
            <img
              src={heroChar}
              alt=""
              aria-hidden="true"
              className="absolute bottom-1 left-2.5 w-12 h-12 xl:w-14 xl:h-14 object-contain z-20"
            />
            {world.isPilotHero ? (
              <span className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 bg-[#D9F04A] text-[#17191E] font-mono text-[9.5px] font-extrabold uppercase">
                <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                Pilot Hero
              </span>
            ) : null}
          </div>

          {/* Oversized Zine Issue Number + Title + Description */}
          <div className="p-5 space-y-3 border-b border-[#FAF8F2]/15">
            <div className="flex items-start gap-3">
              <div
                className="font-display text-4xl font-extrabold leading-none tabular-nums px-2 py-1 text-[#17191E] shrink-0"
                style={{ backgroundColor: continent?.accentCue ?? '#FF6A24' }}
              >
                {world.number}
              </div>
              <div className="min-w-0">
                <div className="font-mono text-[11px] font-bold text-[#D9F04A] truncate">
                  {world.category}
                </div>
                <h1 className="font-display text-2xl font-extrabold tracking-tight leading-tight text-[#FAF8F2] craft-headline-balance">
                  {world.name}
                </h1>
              </div>
            </div>

            <p className="text-xs text-[#C8CBD3] leading-relaxed">{world.description}</p>

            {/* Direct Wing Quick-Jump Buttons */}
            {dynamicWings.length > 0 && onSelectWing ? (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {dynamicWings.map((wing) => {
                  const selected = activeWing === wing.id;
                  return (
                    <button
                      key={wing.id}
                      type="button"
                      onClick={() => onSelectWing(wing.id)}
                      className={`px-2.5 py-1 font-mono text-[10.5px] font-bold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#D9F04A] text-[#17191E] border-[#17191E]'
                          : 'bg-[#20232A] text-[#FAF8F2] border-[#343A48] hover:border-[#FF6A24]'
                      }`}
                    >
                      {wing.label}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Connected Neighbor Bridges (Desktop expanded) */}
          <div className="hidden xl:block p-4 border-b border-[#FAF8F2]/15 space-y-2">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#A1A7B5]">
              Direct Bridges from {world.number}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {connected.map((neighbor) => (
                <button
                  key={neighbor.slug}
                  type="button"
                  onClick={() => onNavigateDestination(neighbor.slug)}
                  className="px-2 py-1 bg-[#20232A] hover:bg-[#FF6A24] text-[#FAF8F2] hover:text-[#17191E] border border-[#FAF8F2]/20 font-mono text-[10.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span className="font-extrabold text-[#D9F04A]">{neighbor.number}</span>
                  <span>{neighbor.name.replace(/^The\s+/i, '')}</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Compact Disclosure for Bridges & Chapters (keeps operational data above fold) */}
          <details className="xl:hidden border-t border-[#FAF8F2]/15 bg-[#12141A]">
            <summary className="px-4 py-2.5 font-mono text-[11px] font-bold text-[#D9F04A] cursor-pointer flex items-center justify-between">
              <span>Bridges &amp; {continent?.name ?? 'Continent'} Chapters ({continentSiblings.length})</span>
              <span className="text-[10px] text-[#A1A7B5]">Tap to expand</span>
            </summary>
            <div className="px-4 pb-4 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {connected.map((neighbor) => (
                  <button
                    key={neighbor.slug}
                    type="button"
                    onClick={() => onNavigateDestination(neighbor.slug)}
                    className="px-2 py-1 bg-[#20232A] text-[#FAF8F2] border border-[#FAF8F2]/20 font-mono text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span className="font-extrabold text-[#D9F04A]">{neighbor.number}</span>
                    <span>{neighbor.name.replace(/^The\s+/i, '')}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {continentSiblings.map((sib) => {
                  const isCurrent = sib.slug === world.slug;
                  return (
                    <button
                      key={sib.slug}
                      type="button"
                      onClick={() => onNavigateDestination(sib.slug)}
                      className={`px-2 py-1.5 text-left font-mono text-[10px] border truncate cursor-pointer ${
                        isCurrent
                          ? 'bg-[#FF6A24] text-[#17191E] border-[#FAF8F2] font-extrabold'
                          : 'bg-[#1D2028] text-[#FAF8F2] border-[#343A48]'
                      }`}
                    >
                      <span className={isCurrent ? 'text-[#17191E]' : 'text-[#D9F04A]'}>
                        {sib.number}
                      </span>{' '}
                      {sib.name.replace(/^The\s+/i, '')}
                    </button>
                  );
                })}
              </div>
            </div>
          </details>
        </div>

        {/* Bottom Continent Chapter Index (Desktop sticky footer) */}
        <nav
          aria-label={`${continent?.name ?? 'Continent'} chapter worlds`}
          className="hidden xl:block p-4 bg-[#12141A] space-y-2"
        >
          <div className="flex items-center justify-between font-mono text-[10px] text-[#A1A7B5]">
            <span className="font-bold uppercase tracking-wider">
              {continent ? `${continent.roman} · Chapter Index` : 'Continent Chapters'}
            </span>
            <button
              type="button"
              onClick={onReturnToUniverse}
              className="text-[#FF6A24] hover:text-[#D9F04A] font-bold cursor-pointer"
            >
              Universe ↗
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {continentSiblings.map((sib) => {
              const isCurrent = sib.slug === world.slug;
              const isActive = enabledWorlds.length === 0 || enabledWorlds.includes(sib.slug);
              return (
                <button
                  key={sib.slug}
                  type="button"
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => onNavigateDestination(sib.slug)}
                  className={`px-2 py-1.5 text-left font-mono text-[10px] border transition-colors cursor-pointer truncate ${
                    isCurrent
                      ? 'bg-[#FF6A24] text-[#17191E] border-[#FAF8F2] font-extrabold'
                      : isActive
                        ? 'bg-[#1D2028] text-[#FAF8F2] border-[#343A48] hover:border-[#D9F04A]'
                        : 'bg-[#17191E] text-[#81858D] border-dashed border-[#343A48]/70 hover:text-[#FAF8F2]'
                  }`}
                >
                  <span className={isCurrent ? 'text-[#17191E]' : 'text-[#D9F04A]'}>
                    {sib.number}
                  </span>{' '}
                  {sib.name.replace(/^The\s+/i, '')}
                </button>
              );
            })}
          </div>
        </nav>
      </aside>

      {/* =================================================================== */}
      {/* RIGHT KINETIC BROADSHEET WORKSPACE + OPTIONAL DUAL-WORLD DOCK       */}
      {/* =================================================================== */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Edge-to-Edge Architectural Utility Strip (Breadcrumb + Split Dock + Primary CTA) */}
        <header className="px-4 sm:px-6 py-3 bg-[var(--craft-surface)] border-b-[2px] border-[var(--craft-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap font-mono text-xs text-[var(--craft-muted)] min-w-0">
            <button
              type="button"
              onClick={onReturnToUniverse}
              className="hover:text-[#FF6A24] underline decoration-current/30 cursor-pointer"
            >
              {workspaceName}
            </button>
            <span aria-hidden="true">/</span>
            {continent ? (
              <>
                <button
                  type="button"
                  onClick={() => onReturnToContinent(continent.id)}
                  className="hover:text-[#FF6A24] underline decoration-current/30 cursor-pointer"
                >
                  {continent.name}
                </button>
                <span aria-hidden="true">/</span>
              </>
            ) : null}
            <span className="font-bold text-[var(--craft-text)]">{world.name}</span>
            {liveDataLabel ? (
              <>
                <span className="hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="hidden sm:inline font-semibold text-[#C94D2B] dark:text-[#D9F04A]">
                  {liveDataLabel}
                </span>
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <CraftButton
              variant="paper"
              size="sm"
              aria-pressed={showDiorama}
              onClick={() => setShowDiorama((v) => !v)}
            >
              {showDiorama ? (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{showDiorama ? 'Hide L2 Scene' : 'Show L2 Scene'}</span>
            </CraftButton>

            <CraftButton
              variant={companionOpen ? 'acid' : 'paper'}
              size="sm"
              className="hidden sm:inline-flex"
              aria-pressed={companionOpen}
              onClick={() => setCompanionOpen(!companionOpen)}
            >
              <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{companionOpen ? 'Hide Companion' : 'Pin Companion'}</span>
            </CraftButton>

            <CraftButton variant="primary" size="sm" onClick={onQuickCreate}>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dispatch</span>
            </CraftButton>
          </div>
        </header>

        {/* L2 7-Layer Exterior World Arrival Environment (Pilot A / Pilot B / All 27 Worlds) */}
        {showDiorama ? (
          <WorldHeroBanner
            world={world}
            isWorldActive={isWorldActive}
            focusMode={focusMode}
            activeWing={activeWing}
            dynamicWings={dynamicWings}
            onSelectWing={onSelectWing}
            onToggleWorldActive={onToggleWorldActive}
            onSelectContinent={onReturnToContinent}
          />
        ) : null}

        {/* 99 BELLUM — Specialized Expansion Sub-Worlds belonging to this Parent World */}
        {subWorlds.length > 0 ? (
          <section
            aria-label={`99 Bellum expansion sub-worlds of ${world.name}`}
            data-testid={`bellum-subworlds-strip-${world.slug}`}
            className="px-4 sm:px-6 py-3 bg-[var(--craft-surface-alt)] border-b-[2px] border-[var(--craft-border)] space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--craft-muted)]">
                99 Bellum · Specialized Sub-Worlds of {world.number} {world.name} ({subWorlds.length})
              </div>
              <div className="font-mono text-[10px] text-[var(--craft-muted)]">
                Click any sub-world to open its dedicated operational workspace
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {subWorlds.map((sub) => {
                const subCount = allWorkItems.filter((i) => i.destinationSlug === sub.slug).length;
                return (
                  <button
                    key={sub.slug}
                    type="button"
                    onClick={() => onNavigateDestination(sub.slug)}
                    className="text-left px-3 py-2 bg-[var(--craft-surface)] hover:bg-[#17191E] text-[var(--craft-text)] hover:text-[#FAF8F2] border-[1.5px] border-[var(--craft-border)] transition-colors cursor-pointer group flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] font-extrabold text-[#FF6A24] group-hover:text-[#D9F04A]">
                        {sub.number} · {sub.category}
                      </div>
                      <div className="font-display text-xs font-extrabold truncate">
                        {sub.name}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10.5px] tabular-nums">
                      {subCount > 0 ? (
                        <span className="px-1.5 py-0.5 bg-[#D9F04A] text-[#17191E] font-extrabold">
                          {subCount}
                        </span>
                      ) : null}
                      <ArrowRight className="w-3.5 h-3.5 opacity-70 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* Honest Dormant Blueprint Notice (Prompt 03 §15 Progressive Activation) */}
        {!isWorldActive ? (
          <div
            role="status"
            className="px-4 sm:px-6 py-3 bg-[#17191E] text-[#FAF8F2] border-b-[2px] border-[#FF6A24] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-0.5 min-w-0">
              <div className="font-mono text-[10.5px] font-extrabold uppercase tracking-wider text-[#D9F04A]">
                Dormant Blueprint World · Not Currently Active in Selected Industry Pack
              </div>
              <p className="text-xs text-[#C8CBD3]">
                {world.name} is outside your active Industry Pack
                {recommendingPacks.length > 0
                  ? ` (included in ${recommendingPacks
                      .slice(0, 2)
                      .map((p) => p.name)
                      .join(' & ')})`
                  : ''}
                . Preview its architecture &amp; SQLite schema below, or activate it now to light it up across the Universe.
              </p>
            </div>
            <CraftButton
              variant="acid"
              size="sm"
              onClick={() => onToggleWorldActive(world.slug)}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Activate {world.name}</span>
            </CraftButton>
          </div>
        ) : null}

        {/* Main Operational Sheet + Optional Side-by-Side Companion World Dock */}
        <div className="flex-1 flex flex-col xl:flex-row min-w-0">
          <div className="flex-1 min-w-0 bg-[var(--craft-surface)]">{children}</div>

          {companionOpen ? (
            <CompanionWorldDock
              primaryWorld={world}
              companionWorld={companionWorld}
              allWorkItems={allWorkItems}
              nexusEvents={nexusEvents}
              onSelectCompanion={setCompanionSlug}
              onNavigateWorld={onNavigateDestination}
              onEmitBridgePulse={onEmitNexusEvent}
              onClose={() => setCompanionOpen(false)}
            />
          ) : null}
        </div>
      </div>
    </main>
  );
}
