import React from 'react';
import { ArrowLeft, ArrowRight, Plus } from 'lucide-react';
import {
  getDestinationBySlug,
  type DestinationSlug,
  type WorldDestination,
} from '../../app/world/destinations';
import { DestinationVignette } from '../../design/illustration/CraftBrandMarks';
import { CraftButton, PageHeading } from '../../components/primitives/CraftPrimitives';

interface DestinationFrameProps {
  destination: WorldDestination;
  workspaceName: string;
  liveDataLabel?: string;
  onReturnToWorld: () => void;
  onNavigateDestination: (slug: DestinationSlug) => void;
  onQuickCreate: () => void;
  children: React.ReactNode;
}

export function DestinationFrame({
  destination,
  workspaceName,
  liveDataLabel,
  onReturnToWorld,
  onNavigateDestination,
  onQuickCreate,
  children,
}: DestinationFrameProps) {
  const connected = destination.connections
    .map((slug) => getDestinationBySlug(slug))
    .filter((d): d is WorldDestination => Boolean(d));

  return (
    <main className="min-h-[100dvh] bg-[#17191E] craft-halftone-dark pt-16 pb-12 px-3 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto craft-paper-grain text-[#17191E] border-[2px] border-[#17191E] craft-ink-shadow">
        {/* Top District Header Band */}
        <div className="p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#20232A]/80">
            <div className="flex items-center gap-2 flex-wrap">
              <span>{workspaceName}</span>
              <span aria-hidden="true">·</span>
              <span>{destination.concept}</span>
              {liveDataLabel ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#C94D2B]">{liveDataLabel}</span>
                </>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              {destination.functions.slice(0, 4).map((fn, idx) => (
                <React.Fragment key={fn}>
                  {idx > 0 ? <span aria-hidden="true">·</span> : null}
                  <span>{fn}</span>
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-4">
            <DestinationVignette slug={destination.slug} className="w-14 h-14 hidden sm:block shrink-0 mt-1" />
            <div className="flex-1 min-w-0">
              <PageHeading
                number={destination.number}
                title={destination.name}
                osLabel={destination.osLabel}
                description={destination.shortDescription}
                actions={
                  <>
                    <CraftButton variant="paper" size="sm" onClick={onReturnToWorld}>
                      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Return to World</span>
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

        {/* Connected Pathways Footer Strip */}
        <footer className="px-5 sm:px-7 py-4 bg-[#17191E] text-[#FAF8F2] border-t-[2px] border-[#17191E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="font-mono text-xs text-[#81858D]">
            Connected Paths from {destination.name}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {connected.map((neighbor) => (
              <button
                key={neighbor.slug}
                type="button"
                onClick={() => onNavigateDestination(neighbor.slug)}
                className="px-2.5 py-1.5 bg-[#20232A] hover:bg-[#FF6A24] text-[#FAF8F2] hover:text-[#17191E] border border-[#FAF8F2]/20 text-xs font-mono inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span className="font-bold">{neighbor.number}</span>
                <span>{neighbor.name}</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            ))}
          </div>
        </footer>
      </div>
    </main>
  );
}
