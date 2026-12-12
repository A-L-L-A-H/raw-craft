/**
 * Pure spatial camera math & 7-layer scene contract for CRAFT Living Universe.
 * Decoupled from DOM/React for deterministic unit testing via node:test.
 */

export interface CameraState {
  /** Scale factor clamped between MIN_ZOOM (1.0) and MAX_ZOOM (2.2) */
  zoom: number;
  /** Horizontal pan offset in percentage of stage width (centered at 0) */
  panX: number;
  /** Vertical pan offset in percentage of stage height (centered at 0) */
  panY: number;
}

export interface CameraFocusTarget {
  xPct: number;
  yPct: number;
  zoom?: number;
}

export const CAMERA_MIN_ZOOM = 1;
export const CAMERA_MAX_ZOOM = 2.2;
export const CAMERA_STEP = 0.25;

export const DEFAULT_CAMERA: CameraState = {
  zoom: 1,
  panX: 0,
  panY: 0,
};

/** Official ordered 7-layer modular scene architecture (Prompt 03 §6) */
export const SEVEN_LAYER_ORDER = [
  '01-sky',
  '02-backdrop',
  '03-landmarks',
  '04-architecture',
  '05-signals',
  '06-foreground',
  '07-hotspots',
] as const;

export type SceneLayerId = (typeof SEVEN_LAYER_ORDER)[number];

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return CAMERA_MIN_ZOOM;
  return Math.round(Math.min(CAMERA_MAX_ZOOM, Math.max(CAMERA_MIN_ZOOM, zoom)) * 100) / 100;
}

/**
 * Maximum safe pan percentage so the 1600x960 stage never reveals blank void
 * outside its boundaries when transformed with `scale(z) translate(panX%, panY%)`.
 */
export function maxPanPctForZoom(zoom: number): number {
  const z = clampZoom(zoom);
  if (z <= 1) return 0;
  return Math.round(50 * (1 - 1 / z) * 100) / 100;
}

export function clampCamera(state: CameraState): CameraState {
  const zoom = clampZoom(state.zoom);
  const maxPan = maxPanPctForZoom(zoom);
  const clampAxis = (v: number) => {
    if (!Number.isFinite(v) || maxPan === 0) return 0;
    return Math.round(Math.min(maxPan, Math.max(-maxPan, v)) * 100) / 100;
  };
  return {
    zoom,
    panX: clampAxis(state.panX),
    panY: clampAxis(state.panY),
  };
}

export function zoomCameraBy(state: CameraState, delta: number): CameraState {
  return clampCamera({
    ...state,
    zoom: state.zoom + delta,
  });
}

export function panCameraBy(state: CameraState, dxPct: number, dyPct: number): CameraState {
  if (state.zoom <= 1) return DEFAULT_CAMERA;
  return clampCamera({
    zoom: state.zoom,
    panX: state.panX + dxPct / state.zoom,
    panY: state.panY + dyPct / state.zoom,
  });
}

/**
 * Focus the camera smoothly on a target coordinate (xPct, yPct in 0..100 stage space).
 */
export function focusCameraOn(target: CameraFocusTarget): CameraState {
  const zoom = clampZoom(target.zoom ?? 1.55);
  return clampCamera({
    zoom,
    panX: 50 - target.xPct,
    panY: 50 - target.yPct,
  });
}

export function buildCameraTransform(state: CameraState): string {
  const safe = clampCamera(state);
  if (safe.zoom === 1 && safe.panX === 0 && safe.panY === 0) {
    return 'none';
  }
  return `scale(${safe.zoom}) translate(${safe.panX}%, ${safe.panY}%)`;
}

export function formatZoomPercent(zoom: number): string {
  return `${Math.round(clampZoom(zoom) * 100)}%`;
}

/**
 * Resolve progressive detail rendering level based on camera zoom & world activation.
 * Distant worlds at L0 stay crisp and lightweight; zoomed/active worlds elevate visual weight.
 */
export function resolveDetailTier(zoom: number, isActive: boolean, isPilotHero?: boolean): 'silhouette' | 'standard' | 'hero' {
  if (!isActive) return 'silhouette';
  if (isPilotHero || zoom >= 1.45) return 'hero';
  return 'standard';
}
