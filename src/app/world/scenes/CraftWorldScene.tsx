import React, { useEffect, useState } from 'react';
import { ArrowRight, Compass, Keyboard, Map } from 'lucide-react';
import {
  WORLD_DESTINATIONS,
  getDestinationBySlug,
  getNeighborDestination,
  type DestinationSlug,
  type WorldDestination,
} from '../destinations';
import { CRAFT_IDENTITY } from '../../../design/tokens/craftTokens';
import { CraftCrownMark, DestinationVignette } from '../../../design/illustration/CraftBrandMarks';
import { WorldSkyAndTerrain } from './WorldSkyAndTerrain';
import { WorldDistrictBuildings } from './WorldDistrictBuildings';

interface CraftWorldSceneProps {
  onEnterDestination: (slug: DestinationSlug) => void;
  onOpenAtlas: () => void;
  onOpenCommand: () => void;
  backendHealthy: boolean | null;
  activeWorkspaceName: string;
}

export function CraftWorldScene({
  onEnterDestination,
  onOpenAtlas,
  onOpenCommand,
  backendHealthy,
  activeWorkspaceName,
}: CraftWorldSceneProps) {
  const [hoveredSlug, setHoveredSlug] = useState<DestinationSlug | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<DestinationSlug>('headquarters');
  const [enteringSlug, setEnteringSlug] = useState<DestinationSlug | null>(null);

  const activeSlug = hoveredSlug ?? selectedSlug;
  const activeDest: WorldDestination =
    getDestinationBySlug(activeSlug) ?? WORLD_DESTINATIONS[0];

  const handleEnter = (slug: DestinationSlug) => {
    setSelectedSlug(slug);
    setEnteringSlug(slug);
    window.setTimeout(() => {
      onEnterDestination(slug);
      setEnteringSlug(null);
    }, 140);
  };

  // Spatial arrow-key exploration on the World canvas
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = getNeighborDestination(selectedSlug, 'next');
        setSelectedSlug(next.slug);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = getNeighborDestination(selectedSlug, 'prev');
        setSelectedSlug(prev.slug);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedSlug]);

  return (
    <div className="relative w-full min-h-[100dvh] bg-[#14161B] text-[#F1EEE6] overflow-x-hidden">
      {/* ================================================================= */}
      {/* DESKTOP & TABLET FULL-VIEWPORT ILLUSTRATED CRAFT WORLD            */}
      {/* ================================================================= */}
      <div
        data-testid="craft-world-desktop"
        className="hidden md:flex relative w-full h-[100dvh] items-center justify-center overflow-hidden bg-[#14161B]"
      >
        {/* Synchronized 16:10 Stage Box so SVG landmarks & HTML signposts stay locked */}
        <div
          className={`relative w-full h-full max-w-[calc(100dvh*1.6)] max-h-[calc(100vw*0.625)] transition-transform duration-200 ease-out ${
            enteringSlug ? 'scale-[1.035] opacity-90' : 'scale-100 opacity-100'
          }`}
          style={{ aspectRatio: '16 / 10' }}
        >
          <svg
            viewBox="0 0 1440 900"
            className="w-full h-full block select-none"
            role="img"
            aria-label="Interactive CRAFT illustrated underground creative city featuring nine districts"
          >
            <WorldSkyAndTerrain activeSlug={activeSlug} />
            <WorldDistrictBuildings
              activeSlug={activeSlug}
              onHover={(slug) => {
                setHoveredSlug(slug);
                if (slug) setSelectedSlug(slug);
              }}
              onSelect={handleEnter}
            />
          </svg>

          {/* Center Sky Graphic-Novel Title Stamp (Blended into sky above Headquarters) */}
          <div className="pointer-events-none absolute top-[1.2%] left-1/2 -translate-x-1/2 z-10 flex flex-col items-center text-center">
            <div className="flex items-center gap-2">
              <CraftCrownMark className="w-6 h-5 -rotate-6" fill="#FF6A24" stroke="#17191E" />
              <h1 className="font-display text-3xl lg:text-[42px] font-extrabold tracking-tight leading-none text-[#FAF8F2] drop-shadow-[3px_3px_0px_#17191E]">
                CRAFT
              </h1>
            </div>
            <div className="mt-0.5 px-3 py-0.5 bg-[#FF6A24] text-[#17191E] font-display text-xs font-extrabold tracking-wide craft-tape-tilt border-[1.5px] border-[#17191E] craft-ink-shadow-sm">
              {CRAFT_IDENTITY.tagline}
            </div>
            <p className="mt-1 px-2.5 py-0.5 bg-[#FAF8F2] text-[#17191E] font-mono text-[10px] font-semibold tracking-wide border border-[#17191E]">
              {CRAFT_IDENTITY.vision}
            </p>
          </div>

          {/* 9 Accessible Interactive Signpost Hotspots Locked to Buildings */}
          <nav aria-label="CRAFT World Destinations" className="absolute inset-0 z-20 pointer-events-none">
            {WORLD_DESTINATIONS.map((dest) => {
              const isActive = activeSlug === dest.slug;
              return (
                <button
                  key={dest.slug}
                  type="button"
                  onClick={() => handleEnter(dest.slug)}
                  onMouseEnter={() => {
                    setHoveredSlug(dest.slug);
                    setSelectedSlug(dest.slug);
                  }}
                  onMouseLeave={() => setHoveredSlug(null)}
                  onFocus={() => setSelectedSlug(dest.slug)}
                  aria-label={`${dest.number} ${dest.name} — ${dest.osLabel}`}
                  aria-current={isActive ? 'true' : undefined}
                  style={{
                    left: `${dest.hotspot.x}%`,
                    top: `${dest.hotspot.y}%`,
                    transform: `translate(-50%, -50%) rotate(${isActive ? 0 : dest.hotspot.tiltDeg}deg) scale(${
                      isActive ? 1.07 : 1
                    })`,
                  }}
                  className="pointer-events-auto group absolute cursor-pointer transition-transform duration-150 ease-out focus-visible:outline-none"
                >
                  <span
                    className={`flex flex-col items-start text-left transition-colors ${
                      isActive
                        ? 'ring-2 ring-[#D9F04A] ring-offset-2 ring-offset-[#17191E]'
                        : ''
                    }`}
                  >
                    {/* Cut-Paper Black Ink Signboard */}
                    <span
                      className={`inline-flex items-baseline gap-1.5 px-2.5 py-1 border-[2px] whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-[#FAF8F2] text-[#17191E] border-[#17191E] shadow-[3px_3px_0px_#FF6A24]'
                          : 'bg-[#17191E]/95 text-[#FAF8F2] border-[#FAF8F2]/30 shadow-[3px_3px_0px_#17191E] group-hover:border-[#FF6A24]'
                      }`}
                    >
                      <span
                        className={`font-mono text-[11px] font-bold ${
                          isActive ? 'text-[#C94D2B]' : 'text-[#D9F04A]'
                        }`}
                      >
                        {dest.number}
                      </span>
                      <span className="font-display text-xs lg:text-[13px] font-extrabold tracking-tight uppercase">
                        {dest.name}
                      </span>
                    </span>

                    {/* Torn Signal Orange OS Tape Strip */}
                    <span className="mt-0.5 ml-2 inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#FF6A24] text-[#17191E] border-[1.5px] border-[#17191E] font-mono text-[10px] font-bold tracking-wider uppercase whitespace-nowrap">
                      <span>{dest.osLabel}</span>
                      {isActive ? <ArrowRight className="w-3 h-3" aria-hidden="true" /> : null}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Contextual District Inspector & Manifesto Strip */}
        <div className="absolute bottom-3 left-4 right-4 z-30 flex items-end justify-between gap-4 pointer-events-none">
          {/* Active District Preview Plate */}
          <div className="pointer-events-auto max-w-xl bg-[#F1EEE6] text-[#17191E] border-[2px] border-[#17191E] craft-ink-shadow px-4 py-2.5 flex items-center gap-3.5">
            <DestinationVignette slug={activeDest.slug} className="w-11 h-11 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-mono text-[11px] text-[#20232A]/80">
                <span className="font-bold text-[#17191E]">{activeDest.number}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#C94D2B]">{activeDest.osLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{activeWorkspaceName}</span>
              </div>
              <div className="font-display text-sm font-extrabold text-[#17191E] truncate">
                {activeDest.name} — <span className="font-sans font-normal text-[#20232A]/85">{activeDest.shortDescription}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleEnter(activeDest.slug)}
              className="px-3.5 py-2 bg-[#FF6A24] text-[#17191E] border-[1.5px] border-[#17191E] font-display text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-[#ff7d40] craft-ink-shadow-sm cursor-pointer inline-flex items-center gap-1.5"
            >
              <span>Enter</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Right Quiet Navigation Hints + Live Backend Connection */}
          <div className="pointer-events-auto hidden lg:flex items-center gap-3 bg-[#17191E]/92 border-[1.5px] border-[#F1EEE6]/20 px-3.5 py-2 text-xs text-[#F1EEE6]/85">
            <button
              type="button"
              onClick={onOpenAtlas}
              className="inline-flex items-center gap-1.5 hover:text-[#D9F04A] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Map className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
              <span>Atlas (M)</span>
            </button>
            <span aria-hidden="true" className="text-[#81858D]">·</span>
            <button
              type="button"
              onClick={onOpenCommand}
              className="inline-flex items-center gap-1.5 hover:text-[#D9F04A] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Keyboard className="w-3.5 h-3.5 text-[#D9F04A]" aria-hidden="true" />
              <span>1–9 Jump · ⌘K</span>
            </button>
            <span aria-hidden="true" className="text-[#81858D]">·</span>
            <span className="font-mono text-[11px] whitespace-nowrap">
              {backendHealthy === true
                ? 'API Connected'
                : backendHealthy === false
                ? 'API Offline'
                : 'Connecting…'}
            </span>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* MOBILE RECOMPOSED ILLUSTRATED DIORAMA + 9-DISTRICT LAUNCHER       */}
      {/* ================================================================= */}
      <div data-testid="craft-world-mobile" className="md:hidden pt-16 pb-8 px-4 space-y-5">
        {/* Compact Hand-Illustrated Skyline Header Diorama */}
        <section className="relative border-[2px] border-[#FAF8F2]/25 bg-[#20232A] overflow-hidden">
          <svg
            viewBox="0 0 720 340"
            className="w-full h-44 object-cover block"
            role="img"
            aria-label="CRAFT underground skyline diorama"
          >
            <defs>
              <pattern id="mob-halftone" width="8" height="8" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1" fill="#F1EEE6" fillOpacity="0.08" />
              </pattern>
            </defs>
            <rect width="720" height="340" fill="#17191E" />
            <rect width="720" height="340" fill="url(#mob-halftone)" />
            {/* Moon with craters */}
            <circle cx="628" cy="68" r="34" fill="#F1EEE6" stroke="#17191E" strokeWidth="2.5" />
            <circle cx="618" cy="58" r="7" fill="#D5D0C3" />
            <circle cx="638" cy="78" r="8" fill="#D5D0C3" />
            {/* Signal Tower Silhouette Left */}
            <path d="M58 245 L78 102 L98 245 Z" fill="#2A2F3A" stroke="#17191E" strokeWidth="2.5" />
            <ellipse cx="78" cy="112" rx="34" ry="10" fill="none" stroke="#D9F04A" strokeWidth="2" />
            <circle cx="78" cy="96" r="4" fill="#FF6A24" />
            {/* Airship */}
            <g transform="translate(185, 76)">
              <ellipse cx="0" cy="0" rx="38" ry="15" fill="#FF6A24" stroke="#17191E" strokeWidth="2.4" />
              <path d="M-36 0 H36" stroke="#17191E" strokeWidth="1.8" />
              <rect x="-12" y="14" width="22" height="7" fill="#20232A" stroke="#17191E" strokeWidth="1.6" />
              <rect x="-6" y="16" width="5" height="3" fill="#D9F04A" />
            </g>
            {/* Archive Dome Right */}
            <path d="M565 245 V165 C565 135 595 118 632 118 C669 118 698 135 698 165 V245 Z" fill="#343A46" stroke="#17191E" strokeWidth="2.5" />
            <path d="M590 212 V176 C590 156 608 148 632 148 C656 148 674 156 674 176 V212 Z" fill="#FFB257" stroke="#17191E" strokeWidth="2" />
            {/* Headquarters Dome Silhouette */}
            <path d="M220 260 V148 C220 96 285 68 360 68 C435 68 500 96 500 148 V260 Z" fill="#2D323D" stroke="#17191E" strokeWidth="3" />
            <path d="M242 132 C264 88 310 68 360 68 C410 68 456 88 478 132 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="2.5" />
            <path d="M312 260 V192 C312 162 332 152 360 152 C388 152 408 162 408 192 V260 Z" fill="#FFB35C" stroke="#17191E" strokeWidth="2.5" />
            {/* Orange Crown Flag */}
            <path d="M506 96 L544 100 L538 162 L522 152 L506 164 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="2.4" />
            <path d="M514 134 L517 120 L523 128 L527 118 L531 128 L537 120 L539 134 Z" fill="#FAF8F2" />
            {/* Portal Arch Foreground */}
            <path d="M0 245 H720 V340 H0 Z" fill="#2A2F3A" stroke="#17191E" strokeWidth="3" />
            <path d="M285 340 V268 C285 224 318 198 360 198 C402 198 435 224 435 268 V340" fill="none" stroke="#F1EEE6" strokeWidth="14" />
            <circle cx="360" cy="274" r="46" fill="#FF6A24" />
            <path d="M360 244 C382 244 394 260 390 280 C386 296 368 306 350 300 C336 296 330 280 338 266" fill="none" stroke="#FAF8F2" strokeWidth="4" strokeLinecap="round" />
            {/* Three Travelers */}
            <g fill="#17191E">
              <circle cx="360" cy="284" r="5" /><path d="M352 322 L355 290 H365 L368 322 Z" />
              <circle cx="338" cy="292" r="4" /><path d="M332 322 L334 297 H342 L344 322 Z" />
              <circle cx="382" cy="292" r="4" /><path d="M376 322 L378 297 H386 L388 322 Z" />
            </g>
          </svg>

          <div className="p-4 bg-[#17191E] border-t-[2px] border-[#FF6A24] space-y-1.5">
            <div className="flex items-center gap-2">
              <CraftCrownMark className="w-5 h-4" fill="#FF6A24" stroke="#FAF8F2" />
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#FAF8F2]">
                CRAFT
              </h1>
              <span className="ml-auto font-mono text-[11px] text-[#D9F04A]">
                {backendHealthy ? 'API Connected' : 'Offline'}
              </span>
            </div>
            <p className="font-display text-sm font-bold text-[#FF6A24]">
              {CRAFT_IDENTITY.tagline}
            </p>
            <p className="text-xs text-[#F1EEE6]/80 leading-relaxed">
              {CRAFT_IDENTITY.vision}
            </p>
          </div>
        </section>

        {/* Mobile Quick Atlas & Command Strip */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenCommand}
            className="min-h-[44px] px-3 py-2 bg-[#FAF8F2] text-[#17191E] border-[1.5px] border-[#17191E] craft-ink-shadow-sm font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Compass className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
            <span>Command Search</span>
          </button>
          <button
            type="button"
            onClick={onOpenAtlas}
            className="min-h-[44px] px-3 py-2 bg-[#20232A] text-[#FAF8F2] border-[1.5px] border-[#FAF8F2]/25 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Map className="w-4 h-4 text-[#D9F04A]" aria-hidden="true" />
            <span>World Poster</span>
          </button>
        </div>

        {/* Mobile 9-Destination Compact Launcher */}
        <nav aria-label="CRAFT Mobile Districts" className="space-y-2.5">
          <div className="flex items-center justify-between text-xs font-mono text-[#81858D] px-0.5">
            <span>Nine Districts</span>
            <span>{activeWorkspaceName}</span>
          </div>
          {WORLD_DESTINATIONS.map((dest) => (
            <button
              key={dest.slug}
              type="button"
              onClick={() => handleEnter(dest.slug)}
              className="w-full min-h-[68px] text-left bg-[#F1EEE6] text-[#17191E] border-[2px] border-[#17191E] craft-ink-shadow-sm p-3 flex items-center gap-3 active:translate-y-[1px] cursor-pointer"
            >
              <DestinationVignette slug={dest.slug} className="w-12 h-12 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="font-bold text-[#17191E]">{dest.number}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#C94D2B]">{dest.osLabel}</span>
                </div>
                <div className="font-display text-base font-extrabold text-[#17191E] truncate">
                  {dest.name}
                </div>
                <p className="text-xs text-[#20232A]/75 line-clamp-1">{dest.shortDescription}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-[#17191E] shrink-0" aria-hidden="true" />
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
