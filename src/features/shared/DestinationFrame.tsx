import React from 'react';
import { ArrowLeft, ArrowRight, Plus } from 'lucide-react';
import {
  getContinentById,
  getWorldBySlug,
  type ContinentId,
  type UniverseWorldMeta,
  type WorldSlug,
} from '../../app/world/universeRegistry';
import { DestinationVignette } from '../../design/illustration/CraftBrandMarks';
import { CraftButton, PageHeading } from '../../components/primitives/CraftPrimitives';
import { WorldHeroBanner } from '../../app/world/scenes/WorldHeroBanner';

interface DestinationFrameProps {
  world: UniverseWorldMeta;
  workspaceName: string;
  liveDataLabel?: string;
  isWorldActive: boolean;
  focusMode: boolean;
  activeWing?: string;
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
  focusMode,
  activeWing,
  onSelectWing,
  onToggleWorldActive,
  onReturnToContinent,
  onReturnToUniverse,
  onNavigateDestination,
  onQuickCreate,
  children,
}: DestinationFrameProps) {
  const continent = getContinentById(world.continent);
  const connected = world.neighborRelationships
    .map((slug) => getWorldBySlug(slug))
    .filter((w): w is UniverseWorldMeta => Boolean(w));

  return (
    <main className="min-h-[100dvh] bg-[#17191E] craft-halftone-dark pt-16 pb-12 px-3 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* L2 Exterior Architectural Arrival Diorama */}
        <WorldHeroBanner
          world={world}
          isWorldActive={isWorldActive}
          focusMode={focusMode}
          activeWing={activeWing}
          onSelectWing={onSelectWing}
          onToggleWorldActive={onToggleWorldActive}
          onSelectContinent={onReturnToContinent}
        />

        {/* L3 Operational Workspace Card (Bone Paper Zine Sheet) */}
        <div className="craft-paper-grain text-[#17191E] border-[2px] border-[#17191E] craft-ink-shadow">
          <div className="p-5 sm:p-7 space-y-5">
            {/* Spatial Breadcrumb + Key Owned Capabilities */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#20232A]/80">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={onReturnToUniverse}
                  className="hover:text-[#FF6A24] underline decoration-[#17191E]/30 cursor-pointer"
                >
                  {workspaceName}
                </button>
                <span aria-hidden="true">/</span>
                {continent && (
                  <>
                    <button
                      type="button"
                      onClick={() => onReturnToContinent(continent.id)}
                      className="hover:text-[#FF6A24] underline decoration-[#17191E]/30 cursor-pointer"
                    >
                      Continent {continent.roman} · {continent.name}
                    </button>
                    <span aria-hidden="true">/</span>
                  </>
                )}
                <span className="font-semibold text-[#17191E]">{world.name}</span>
                {liveDataLabel ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#C94D2B]">{liveDataLabel}</span>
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
          <footer className="px-5 sm:px-7 py-4 bg-[#17191E] text-[#FAF8F2] border-t-[2px] border-[#17191E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="font-mono text-xs text-[#81858D]">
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
