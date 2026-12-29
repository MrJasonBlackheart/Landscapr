import type { View } from '../model/plan';
import { gridLevel } from './viewport';

export interface GridColors {
  bg: string;
  minor: string;
  major: string;
}

/** Draws in device pixels with 1-device-px lines snapped to pixel centers for crisp output. */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dpr: number,
  view: View,
  baseMeters: number,
  colors: GridColors,
  underlay?: () => void,
): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, w * dpr, h * dpr);
  underlay?.();
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  const { step, majorEvery, minorAlpha } = gridLevel(baseMeters, view.zoom);
  const stepPx = step * view.zoom;
  // Index space (i * step) avoids accumulating float error far from the origin.
  const i0x = Math.ceil(-view.x / view.zoom / step);
  const i1x = Math.floor((w - view.x) / view.zoom / step);
  const i0y = Math.ceil(-view.y / view.zoom / step);
  const i1y = Math.floor((h - view.y) / view.zoom / step);
  if (stepPx <= 0 || !isFinite(stepPx)) return;

  const minor = new Path2D();
  const major = new Path2D();
  const snap = (v: number) => Math.round(v * dpr) + 0.5;
  const W = w * dpr;
  const H = h * dpr;

  for (let i = i0x; i <= i1x; i++) {
    const x = snap(i * step * view.zoom + view.x);
    (i % majorEvery === 0 ? major : minor).moveTo(x, 0);
    (i % majorEvery === 0 ? major : minor).lineTo(x, H);
  }
  for (let i = i0y; i <= i1y; i++) {
    const y = snap(i * step * view.zoom + view.y);
    (i % majorEvery === 0 ? major : minor).moveTo(0, y);
    (i % majorEvery === 0 ? major : minor).lineTo(W, y);
  }

  ctx.lineWidth = 1;
  ctx.globalAlpha = minorAlpha;
  ctx.strokeStyle = colors.minor;
  ctx.stroke(minor);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = colors.major;
  ctx.stroke(major);
}
