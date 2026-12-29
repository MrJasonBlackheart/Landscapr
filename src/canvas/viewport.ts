import type { View } from '../model/plan';

// Wide but finite so float math stays well-behaved ("infinite" for any practical use).
export const MIN_ZOOM = 1e-4;
export const MAX_ZOOM = 1e6;

export const clampZoom = (z: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

export const worldToScreen = (v: View, wx: number, wy: number) => ({
  x: wx * v.zoom + v.x,
  y: wy * v.zoom + v.y,
});

export const screenToWorld = (v: View, sx: number, sy: number) => ({
  x: (sx - v.x) / v.zoom,
  y: (sy - v.y) / v.zoom,
});

/** Zoom to `newZoom` keeping the world point under screen point (sx, sy) fixed. */
export function zoomAt(v: View, sx: number, sy: number, newZoom: number): View {
  const zoom = clampZoom(newZoom);
  const k = zoom / v.zoom;
  return { zoom, x: sx - (sx - v.x) * k, y: sy - (sy - v.y) * k };
}

export const panBy = (v: View, dx: number, dy: number): View => ({ ...v, x: v.x + dx, y: v.y + dy });

export interface GridLevel {
  /** Minor line spacing in meters. */
  step: number;
  /** Every Nth minor line is a major line. */
  majorEvery: number;
  /** 0..1 fade for minor lines so level changes are smooth. */
  minorAlpha: number;
}

const MIN_PX = 10;
const FADE_PX = 22;

/**
 * Pick the grid spacing for the current zoom. The user's square size is the
 * finest level; when squares get too dense on screen we step up by decades.
 */
export function gridLevel(baseMeters: number, zoom: number): GridLevel {
  const px = baseMeters * zoom;
  const k = px >= MIN_PX ? 0 : Math.ceil(Math.log10(MIN_PX / px));
  const step = baseMeters * Math.pow(10, k);
  const stepPx = step * zoom;
  const minorAlpha = Math.min(1, Math.max(0, (stepPx - MIN_PX) / (FADE_PX - MIN_PX)));
  return { step, majorEvery: 5, minorAlpha };
}
