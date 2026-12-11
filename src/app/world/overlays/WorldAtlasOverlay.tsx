import React, { useState } from 'react';
import { ArrowRight, Compass } from 'lucide-react';
import { WORLD_DESTINATIONS, type DestinationSlug } from '../destinations';
import { CraftDialog, CraftButton } from '../../../components/primitives/CraftPrimitives';
import { DestinationVignette } from '../../../design/illustration/CraftBrandMarks';

interface WorldAtlasOverlayProps {
  open: boolean;
  currentSlug: DestinationSlug | null;
  onClose: () => void;
  onSelectDestination: (slug: DestinationSlug) => void;
  onReturnToWorld: () => void;
}

export function WorldAtlasOverlay({
  open,
  currentSlug,
  onClose,
  onSelectDestination,
  onReturnToWorld,
}: WorldAtlasOverlayProps) {
  const [posterFailed, setPosterFailed] = useState(false);

  return (
    <CraftDialog
      open={open}
      onClose={onClose}
      title="CRAFT World Atlas"
      subtitle="Spatial directory across all nine operating districts"
      maxWidth="max-w-5xl"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 9-District Quick-Jump Atlas */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-mono text-[#20232A]/75">
              Select any district to transition directly · Keys 1–9
            </p>
            {currentSlug ? (
              <CraftButton
                variant="ink"
                size="sm"
                onClick={() => {
                  onClose();
                  onReturnToWorld();
                }}
              >
                <Compass className="w-3.5 h-3.5 text-[#D9F04A]" aria-hidden="true" />
                <span>Return to World</span>
              </CraftButton>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {WORLD_DESTINATIONS.map((dest) => {
              const isCurrent = currentSlug === dest.slug;
              return (
                <button
                  key={dest.slug}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectDestination(dest.slug);
                  }}
                  className={`text-left p-3 border-[1.5px] border-[#17191E] transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                    isCurrent
                      ? 'bg-[#FF6A24] text-[#17191E] craft-ink-shadow-sm'
                      : 'bg-[#FAF8F2] text-[#17191E] hover:bg-[#D9F04A]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <DestinationVignette slug={dest.slug} className="w-10 h-10 shrink-0" />
                    <span className="font-mono text-xs font-bold">{dest.number}</span>
                  </div>
                  <div>
                    <div className="font-display font-extrabold text-sm leading-tight">
                      {dest.name}
                    </div>
                    <div className="font-mono text-[11px] opacity-80 mt-0.5">{dest.osLabel}</div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-[#17191E]/15">
                    <span>{dest.functions.length} modules</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Attached CRAFT Universe Art Print / Poster Reference */}
        <div className="lg:col-span-4 border-[2px] border-[#17191E] bg-[#17191E] text-[#FAF8F2] p-2.5 space-y-2">
          {!posterFailed ? (
            <img
              src="/assets/aistudio/image_962984cc.png"
              alt="CRAFT illustrated underground creative world poster"
              referrerPolicy="no-referrer"
              onError={() => setPosterFailed(true)}
              className="w-full h-auto block border border-[#FAF8F2]/15"
            />
          ) : (
            <div className="aspect-[2/3] bg-[#20232A] flex items-center justify-center p-4 text-center font-display text-sm">
              CRAFT — MAKE WORK MOVE.
            </div>
          )}
          <div className="px-1 flex items-center justify-between font-mono text-[11px] text-[#F1EEE6]/80">
            <span>World Charter Print</span>
            <span className="text-[#FF6A24]">01–09</span>
          </div>
        </div>
      </div>
    </CraftDialog>
  );
}
