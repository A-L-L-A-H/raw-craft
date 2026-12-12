import React, { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import {
  CAMERA_MAX_ZOOM,
  CAMERA_MIN_ZOOM,
  CAMERA_STEP,
  DEFAULT_CAMERA,
  buildCameraTransform,
  focusCameraOn,
  formatZoomPercent,
  panCameraBy,
  zoomCameraBy,
  type CameraFocusTarget,
  type CameraState,
} from './cameraEngine';

export interface SevenLayerSceneCanvasProps {
  sceneId: string;
  ariaLabel: string;
  viewBox?: string;
  focusMode?: boolean;
  enableCamera?: boolean;
  cameraTarget?: CameraFocusTarget | null;
  onCameraZoomChange?: (zoom: number) => void;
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
 * Pixel-Locked 7-Layer CRAFT World Scene Engine with Smooth Spatial Camera.
 * Synchronizes SVG Layers 01–06 (1600×960, 5:3) and HTML Layer 07 hotspots inside
 * ONE aspect-locked container-query stage (`0px` mathematical drift at any resolution),
 * with bounded pan/zoom camera transitions and motion-safe Focus Mode compliance.
 */
export function SevenLayerSceneCanvas({
  sceneId,
  ariaLabel,
  viewBox = '0 0 1600 960',
  focusMode = false,
  enableCamera = false,
  cameraTarget = null,
  onCameraZoomChange,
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
  const [camera, setCamera] = useState<CameraState>(DEFAULT_CAMERA);
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!enableCamera) return;
    if (cameraTarget) {
      setCamera(focusCameraOn(cameraTarget));
    } else {
      setCamera(DEFAULT_CAMERA);
    }
  }, [enableCamera, cameraTarget]);

  useEffect(() => {
    onCameraZoomChange?.(camera.zoom);
  }, [camera.zoom, onCameraZoomChange]);

  const handleZoomIn = useCallback(() => {
    setCamera((prev) => zoomCameraBy(prev, CAMERA_STEP));
  }, []);

  const handleZoomOut = useCallback(() => {
    setCamera((prev) => zoomCameraBy(prev, -CAMERA_STEP));
  }, []);

  const handleReset = useCallback(() => {
    setCamera(DEFAULT_CAMERA);
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (!enableCamera) return;
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? CAMERA_STEP * 0.6 : -CAMERA_STEP * 0.6;
      setCamera((prev) => zoomCameraBy(prev, delta));
    },
    [enableCamera]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!enableCamera || camera.zoom <= 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input, select, [role="button"]')) return;
      dragOriginRef.current = { x: e.clientX, y: e.clientY };
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [enableCamera, camera.zoom]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragging || !dragOriginRef.current || !stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dxPct = ((e.clientX - dragOriginRef.current.x) / rect.width) * 100;
      const dyPct = ((e.clientY - dragOriginRef.current.y) / rect.height) * 100;
      dragOriginRef.current = { x: e.clientX, y: e.clientY };
      setCamera((prev) => panCameraBy(prev, dxPct, dyPct));
    },
    [dragging]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    dragOriginRef.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const transformCss = enableCamera ? buildCameraTransform(camera) : 'none';
  const canPan = enableCamera && camera.zoom > 1;

  return (
    <div
      data-testid={sceneId}
      data-focus-mode={focusMode ? 'true' : 'false'}
      data-camera-zoom={camera.zoom.toFixed(2)}
      onWheel={handleWheel}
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
        ref={stageRef}
        data-stage="pixel-locked-5-3"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative shrink-0 ${
          canPan ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
        style={{
          width: 'min(100cqw, calc(100cqh * 1600 / 960))',
          height: 'min(100cqh, calc(100cqw * 960 / 1600))',
          transform: transformCss,
          transformOrigin: '50% 50%',
          transition:
            dragging || focusMode
              ? 'none'
              : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: enableCamera ? 'transform' : undefined,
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
          {layer06Foreground && (
            <g data-layer="06-foreground" style={{ pointerEvents: 'none' }}>
              {layer06Foreground}
            </g>
          )}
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

      {/* Compact Diegetic Spatial Camera Controls (Bottom-Right above HUD shelf) */}
      {enableCamera && (
        <div
          role="group"
          aria-label="Scene camera zoom controls"
          className="absolute bottom-14 right-4 z-30 flex items-center bg-[#17191E]/95 border-[1.5px] border-[#F1EEE6]/45 shadow-[3px_3px_0_#0D0E12] text-[#FAF8F2]"
        >
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={camera.zoom <= CAMERA_MIN_ZOOM}
            aria-label="Zoom out scene"
            title="Zoom out"
            className="px-2 py-1.5 hover:bg-[#262A34] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="px-2 py-1 font-mono text-[10.5px] font-bold text-[#D9F04A] border-x border-[#343844] tabular-nums min-w-[46px] text-center">
            {formatZoomPercent(camera.zoom)}
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={camera.zoom >= CAMERA_MAX_ZOOM}
            aria-label="Zoom in scene"
            title="Zoom in"
            className="px-2 py-1.5 hover:bg-[#262A34] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          {camera.zoom > 1 && (
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset scene camera"
              title="Reset camera to 100%"
              className="px-2 py-1.5 border-l border-[#343844] text-[#FF6A24] hover:bg-[#FF6A24] hover:text-[#17191E] transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Viewport-anchored Editorial HUD Overlays */}
      {overlays}
    </div>
  );
}
