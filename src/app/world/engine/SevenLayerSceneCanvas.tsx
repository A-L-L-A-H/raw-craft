import type { ReactNode } from 'react';

export interface SevenLayerSceneCanvasProps {
  sceneId: string;
  ariaLabel: string;
  viewBox?: string;
  focusMode?: boolean;
  defs?: ReactNode;
  layer01Sky: ReactNode;
  layer02Backdrop: ReactNode;
  layer03Landmarks: ReactNode;
  layer04Architecture: ReactNode;
  layer05Signals?: ReactNode;
  layer06Foreground?: ReactNode;
  layer07Hotspots?: ReactNode;
  overlays?: ReactNode;
  className?: string;
}

/**
 * Pixel-Locked 7-Layer CRAFT World Scene Engine.
 * Synchronizes SVG Layers 01–06 (1600×960, 5:3) and HTML Layer 07 hotspots inside
 * ONE aspect-locked container-query stage (`0px` mathematical drift at any resolution),
 * surrounded by a seamless `#17191E` halftone atmospheric bleed.
 */
export function SevenLayerSceneCanvas({
  sceneId,
  ariaLabel,
  viewBox = '0 0 1600 960',
  focusMode = false,
  defs,
  layer01Sky,
  layer02Backdrop,
  layer03Landmarks,
  layer04Architecture,
  layer05Signals,
  layer06Foreground,
  layer07Hotspots,
  overlays,
  className = '',
}: SevenLayerSceneCanvasProps) {
  return (
    <div
      data-testid={sceneId}
      data-focus-mode={focusMode ? 'true' : 'false'}
      style={{ containerType: 'size' }}
      className={`relative w-full h-full overflow-hidden bg-[#17191E] flex items-center justify-center select-none ${className}`}
    >
      {/* Seamless outer dark halftone bleed for ultra-wide or tall viewports */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-30"
        style={{
          backgroundImage: 'radial-gradient(#FAF8F2 0.75px, transparent 0.75px)',
          backgroundSize: '18px 18px',
        }}
      />

      {/* Pixel-Locked 5:3 Coordinate Stage shared by SVG (01–06) AND HTML Hotspots (07) */}
      <div
        data-stage="pixel-locked-5-3"
        className="relative shrink-0"
        style={{
          width: 'min(100cqw, calc(100cqh * 1600 / 960))',
          height: 'min(100cqh, calc(100cqw * 960 / 1600))',
        }}
      >
        <svg
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={ariaLabel}
          className="absolute inset-0 w-full h-full block"
        >
          {defs}
          <g data-layer="01-sky">{layer01Sky}</g>
          <g data-layer="02-backdrop">{layer02Backdrop}</g>
          <g data-layer="03-landmarks">{layer03Landmarks}</g>
          <g data-layer="04-architecture">{layer04Architecture}</g>
          {layer05Signals && <g data-layer="05-signals">{layer05Signals}</g>}
          {layer06Foreground && <g data-layer="06-foreground">{layer06Foreground}</g>}
        </svg>

        {layer07Hotspots && (
          <div
            data-layer="07-hotspots"
            className="absolute inset-0 pointer-events-none z-10"
          >
            {layer07Hotspots}
          </div>
        )}
      </div>

      {/* Viewport-anchored Editorial HUD Overlays */}
      {overlays}
    </div>
  );
}
