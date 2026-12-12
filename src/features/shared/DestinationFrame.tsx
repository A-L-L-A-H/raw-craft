import React from 'react';
import { ArrowLeft, ArrowRight, Plus } from 'lucide-react';
import {
  getContinentById,
  getWorldBySlug,
  getWorldsByContinent,
  type ContinentId,
  type UniverseWorldMeta,
  type WorldSlug,
} from '../../app/world/universeRegistry';
import { DestinationVignette } from '../../design/illustration/CraftBrandMarks';
import { CraftButton, PageHeading } from '../../components/primitives/CraftPrimitives';
import {
  WorldHeroBanner,
  type WorldHeroWing,
} from '../../app/world/scenes/WorldHeroBanner';

interface DestinationFrameProps {
  world: UniverseWorldMeta;
  workspaceName: string;
  liveDataLabel?: string;
  isWorldActive: boolean;
  enabledWorlds?: readonly string[];
  focusMode: boolean;
  activeWing?: string;
  dynamicWings?: readonly WorldHeroWing[];
  onSelectWing?: (wingId: string) => void;
  onToggleWorldActive: (slug: WorldSlug) => void;
  onReturnToContinent: (continentId: ContinentId) => void;
  onReturnToUniverse: () => void;
  onNavigateDestination: (slug: WorldSlug) => void;
  onQuickCreate: () => void;
  children: React.ReactNode;
}

export function DestinationFrame({
  world,
  workspaceName,
  liveDataLabel,
  isWorldActive,
  enabledWorlds = [],
  focusMode,
  activeWing,
  dynamicWings,
  onSelectWing,
  onToggleWorldActive,
  onReturnToContinent,
  onReturnToUniverse,
  onNavigateDestination,
  onQuickCreate,
  children,
}: DestinationFrameProps) {
  const continent = getContinentById(world.continent);
  const continentSiblings = getWorldsByContinent(world.continent);
  const connected = world.neighborRelationships
    .map((slug) => getWorldBySlug(slug))
    .filter((w): w is UniverseWorldMeta => Boolean(w));

  return (
    <main className="min-h-[calc(100dvh-3.5rem)] bg-[var(--craft-canvas)] text-[var(--craft-text)] pt-5 pb-12 px-3 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* L2 Exterior Architectural Arrival Diorama */}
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

        {/* Continent Sibling Quick-Hopper Strip (01–09 / 10–18 / 19–27) */}
        <nav
          aria-label={`${continent?.name ?? 'Continent'} sibling worlds`}
          className="bg-[var(--craft-surface)] border-[1.5px] border-[var(--craft-border)] px-2 py-1.5 flex items-center gap-1 overflow-x-auto"
        >
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--craft-muted)] px-1.5 whitespace-nowrap shrink-0">
            {continent ? `${continent.roman}` : 'Worlds'}
          </span>
          {continentSiblings.map((sib) => {
            const isCurrent = sib.slug === world.slug;
            const isActive = enabledWorlds.length === 0 || enabledWorlds.includes(sib.slug);
            return (
              <button
                key={sib.slug}
                type="button"
                aria-current={isCurrent ? 'page' : undefined}
                onClick={() => onNavigateDestination(sib.slug)}
                className={`px-2 py-1 text-[10.5px] font-mono whitespace-nowrap shrink-0 border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  isCurrent
                    ? 'bg-[#FF6A24] text-[#17191E] border-[#17191E] font-extrabold'
                    : isActive
                      ? 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/40 hover:border-[#FF6A24]'
                      : 'bg-[var(--craft-surface-alt)]/50 text-[var(--craft-muted)] border-dashed border-[var(--craft-border)]/35 hover:border-[#FF6A24]'
                }`}
              >
                <span className={isCurrent ? 'text-[#17191E]' : 'text-[#C94D2B] dark:text-[#D9F04A]'}>
                  {sib.number}
                </span>
                <span>{sib.name.replace(/^The\s+/i, '')}</span>
              </button>
            );
          })}
        </nav>

        {/* L3 Operational Workspace Card (Dual-Theme Editorial Sheet) */}
        <div className="bg-[var(--craft-surface)] text-[var(--craft-text)] border-[2px] border-[var(--craft-border)] craft-ink-shadow">
          <div className="p-5 sm:p-7 space-y-5">
            {/* Spatial Breadcrumb + Key Owned Capabilities */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[var(--craft-muted)]">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={onReturnToUniverse}
                  className="hover:text-[#FF6A24] underline decoration-current/30 cursor-pointer"
                >
                  {workspaceName}
                </button>
                <span aria-hidden="true">/</span>
                {continent && (
                  <>
                    <button
                      type="button"
                      onClick={() => onReturnToContinent(continent.id)}
                      className="hover:text-[#FF6A24] underline decoration-current/30 cursor-pointer"
                    >
                      Continent {continent.roman} · {continent.name}
                    </button>
                    <span aria-hidden="true">/</span>
                  </>
                )}
                <span className="font-semibold text-[var(--craft-text)]">{world.name}</span>
                {liveDataLabel ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#C94D2B] dark:text-[#D9F04A]">
                      {liveDataLabel}
                    </span>
                  </>
                ) : null}
              </div>

              <div className="hidden md:flex items-center gap-2">
                {world.ownedEntities.slice(0, 4).map((entity, idx) => (
                  <React.Fragment key={entity}>
                    {idx > 0 ? <span aria-hidden="true">·</span> : null}
                    <span>{entity}</span>
                  </React.Fragment>
                ))}
              </div>
            </div>

            <div className="flex items-start gap-4">
              <DestinationVignette
                slug={world.slug}
                className="w-14 h-14 hidden sm:block shrink-0 mt-1"
              />
              <div className="flex-1 min-w-0">
                <PageHeading
                  number={world.number}
                  title={world.name}
                  osLabel={world.category}
                  description={world.description}
                  actions={
                    <>
                      <CraftButton
                        variant="paper"
                        size="sm"
                        onClick={() => onReturnToContinent(world.continent)}
                      >
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{continent?.name ?? 'Continent'}</span>
                      </CraftButton>
                      <CraftButton variant="primary" size="sm" onClick={onQuickCreate}>
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Dispatch</span>
                      </CraftButton>
                    </>
                  }
                />
              </div>
            </div>

            {/* Destination Workspace Body */}
            <div className="pt-2">{children}</div>
          </div>

          {/* Connected Cross-Continent & Adjacent World Pathways Footer */}
          <footer className="px-5 sm:px-7 py-4 bg-[#17191E] text-[#FAF8F2] border-t-[2px] border-[var(--craft-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="font-mono text-xs text-[#A1A7B5]">
              Connected World Paths from {world.name}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {connected.map((neighbor) => (
                <button
                  key={neighbor.slug}
                  type="button"
                  onClick={() => onNavigateDestination(neighbor.slug)}
                  className="px-2.5 py-1.5 bg-[#20232A] hover:bg-[#FF6A24] text-[#FAF8F2] hover:text-[#17191E] border border-[#FAF8F2]/20 text-xs font-mono inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span className="font-bold text-[#D9F04A]">{neighbor.number}</span>
                  <span>{neighbor.name}</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              ))}
            </div>
          </footer>
        </div>
      </div>
    </main>
  );
}
