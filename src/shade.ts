import { pointInShape } from './model/geometry';
import { basesOf, boundsOf, canopyOf, heightOf, raisedOf, type LineObject, type PlanObject, type ShapeObject } from './model/plan';
import { sunAt, type SunSettings } from './sun';

/** Things shorter than this (beds, paving, lawn) don't cast shade that matters. */
const MIN_HEIGHT = 0.5;
const MAX_CELLS = 160;
const MAX_REACH = 120;
/** The map only covers ground within this distance (m) of an object, so far-apart objects don't paint empty space between them. */
const MARGIN = 2;

export interface ShadeMap {
  x0: number;
  y0: number;
  cell: number;
  nx: number;
  ny: number;
  /** Hours of direct sun per cell, row-major; -1 where the cell is too far from any object to be mapped. */
  hours: Float32Array;
  /** Obstacle heights and the mapped-area mask, kept so the shadow at one moment can be found. */
  hm: Float32Array;
  near: Uint8Array;
  /** Underside and top of any roof or other floating cover over each cell; `hi` is 0 where there is none. */
  lo: Float32Array;
  hi: Float32Array;
  tallest: number;
}

/** A sun position in plan space: `azimuth` is degrees clockwise from the top of the plan. */
export interface SunSample {
  azimuth: number;
  altitude: number;
}

/** Samples through the day (every `stepMin`), rotated so azimuth 0 is the top of the plan. */
export function sunSamples(cfg: SunSettings, north: number, stepMin = 10): SunSample[] {
  const out: SunSample[] = [];
  for (let m = 0; m < 1440; m += stepMin) {
    const p = sunAt(cfg, m);
    if (p.altitude > 0.5) out.push({ azimuth: p.azimuth + north, altitude: p.altitude });
  }
  return out;
}

const casts = (o: PlanObject): boolean =>
  o.type === 'shape' ? o.surface !== 'water' && !canopyOf(o) && heightOf(o) >= MIN_HEIGHT : (o.height ?? 0) >= MIN_HEIGHT;

/** Direct-sun hours across the plan's area, with objects taller than ~0.5 m casting shadows. Null when the plan has nothing to measure. */
export function computeShade(all: PlanObject[], samples: SunSample[], stepMin = 10): ShadeMap | null {
  const objects = all.filter((o): o is LineObject | ShapeObject => o.type !== 'opening');
  if (!objects.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const o of objects) {
    const pts = o.type === 'shape' ? (({ x0, y0, x1, y1 }) => [{ x: x0, y: y0 }, { x: x1, y: y1 }])(boundsOf(o)) : [o.a, o.b];
    for (const p of pts) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
  }
  const pad = MARGIN;
  minX -= pad; minY -= pad; maxX += pad; maxY += pad;
  const cell = Math.max(0.25, Math.max(maxX - minX, maxY - minY) / MAX_CELLS);
  const nx = Math.ceil((maxX - minX) / cell);
  const ny = Math.ceil((maxY - minY) / cell);
  const hm = new Float32Array(nx * ny);
  const near = new Uint8Array(nx * ny);
  const lo = new Float32Array(nx * ny);
  const hi = new Float32Array(nx * ny);
  const bases = basesOf(objects.filter((o): o is ShapeObject => o.type === 'shape'));
  let tallest = 0;
  const raise = (i: number, j: number, h: number) => {
    if (i < 0 || j < 0 || i >= nx || j >= ny) return;
    const k = j * nx + i;
    if (h > hm[k]) hm[k] = h;
    if (h > tallest) tallest = h;
  };
  const markShape = (s: ShapeObject) => {
    const bb = boundsOf(s);
    const i0 = Math.max(0, Math.floor((bb.x0 - minX) / cell));
    const i1 = Math.min(nx - 1, Math.ceil((bb.x1 - minX) / cell));
    const j0 = Math.max(0, Math.floor((bb.y0 - minY) / cell));
    const j1 = Math.min(ny - 1, Math.ceil((bb.y1 - minY) / cell));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++)
        if (pointInShape({ x: minX + (i + 0.5) * cell, y: minY + (j + 0.5) * cell }, s)) near[j * nx + i] = 1;
  };
  const markLine = (l: LineObject) => {
    const n = Math.max(1, Math.ceil(Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y) / (cell / 2)));
    for (let t = 0; t <= n; t++) {
      const i = Math.floor((l.a.x + ((l.b.x - l.a.x) * t) / n - minX) / cell);
      const j = Math.floor((l.a.y + ((l.b.y - l.a.y) * t) / n - minY) / cell);
      if (i >= 0 && j >= 0 && i < nx && j < ny) near[j * nx + i] = 1;
    }
  };
  for (const o of objects) o.type === 'shape' ? markShape(o) : markLine(o);
  // Grow the marked footprint by MARGIN (box dilation, one axis at a time).
  const r = Math.ceil(MARGIN / cell);
  const grow = (horizontal: boolean) => {
    const src = near.slice();
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        if (!src[j * nx + i]) continue;
        for (let d = -r; d <= r; d++) {
          const ii = horizontal ? i + d : i;
          const jj = horizontal ? j : j + d;
          if (ii >= 0 && jj >= 0 && ii < nx && jj < ny) near[jj * nx + ii] = 1;
        }
      }
  };
  grow(true);
  grow(false);
  for (const o of objects) {
    const c0 = o.type === 'shape' ? canopyOf(o) : null;
    // An unraised roof follows the buildings beneath it.
    const shift = o.type === 'shape' && c0 && raisedOf(o) > 0 ? (bases.get(o.id) ?? raisedOf(o)) - raisedOf(o) : 0;
    const cover = c0 && { lo: c0.lo + shift, hi: c0.hi + shift };
    if (!casts(o) && !cover) continue;
    if (o.type === 'shape') {
      const s: ShapeObject = o;
      const h = heightOf(s) + (cover ? 0 : bases.get(s.id) ?? 0);
      const bb = boundsOf(s);
      const i0 = Math.max(0, Math.floor((bb.x0 - minX) / cell));
      const i1 = Math.min(nx - 1, Math.ceil((bb.x1 - minX) / cell));
      const j0 = Math.max(0, Math.floor((bb.y0 - minY) / cell));
      const j1 = Math.min(ny - 1, Math.ceil((bb.y1 - minY) / cell));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          if (!pointInShape({ x: minX + (i + 0.5) * cell, y: minY + (j + 0.5) * cell }, s)) continue;
          if (!cover) raise(i, j, h);
          else if (cover.hi > hi[j * nx + i]) {
            lo[j * nx + i] = cover.lo;
            hi[j * nx + i] = cover.hi;
            if (cover.hi > tallest) tallest = cover.hi;
          }
        }
    } else {
      const l: LineObject = o;
      const len = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);
      const n = Math.max(1, Math.ceil(len / (cell / 2)));
      for (let t = 0; t <= n; t++) {
        const x = l.a.x + ((l.b.x - l.a.x) * t) / n;
        const y = l.a.y + ((l.b.y - l.a.y) * t) / n;
        raise(Math.floor((x - minX) / cell), Math.floor((y - minY) / cell), l.height!);
      }
    }
  }

  const hours = new Float32Array(nx * ny);
  const per = stepMin / 60;
  if (tallest === 0) {
    for (let k = 0; k < hours.length; k++) hours[k] = near[k] ? samples.length * per : -1;
    return { x0: minX, y0: minY, cell, nx, ny, hours, hm, near, lo, hi, tallest };
  }
  const map: ShadeMap = { x0: minX, y0: minY, cell, nx, ny, hours, hm, near, lo, hi, tallest };
  const lit = new Uint8Array(nx * ny);
  for (const s of samples) {
    litMask(map, s, lit);
    for (let k = 0; k < lit.length; k++) if (lit[k]) hours[k] += per;
  }
  for (let k = 0; k < hours.length; k++) if (!near[k]) hours[k] = -1;
  return map;
}

function rayOf(m: ShadeMap, s: SunSample) {
  const a = (s.azimuth * Math.PI) / 180;
  const tan = Math.tan((s.altitude * Math.PI) / 180);
  const reach = Math.min(MAX_REACH, m.tallest / tan);
  return { dx: Math.sin(a), dy: -Math.cos(a), tan, steps: Math.ceil(reach / m.cell) };
}

/** Whether nothing taller blocks the line from cell (i, j) toward the sun. */
function cellLit(m: ShadeMap, i: number, j: number, dx: number, dy: number, tan: number, steps: number): boolean {
  const { nx, ny, cell, hm, lo, hi } = m;
  const own = hm[j * nx + i];
  for (let n = 0; n <= steps; n++) {
    const d = n * cell;
    const ci = Math.floor(i + 0.5 + (dx * d) / cell);
    const cj = Math.floor(j + 0.5 + (dy * d) / cell);
    if (ci < 0 || cj < 0 || ci >= nx || cj >= ny) break;
    const k = cj * nx + ci;
    if (n > 0 && hm[k] > own + d * tan) return false;
    // The ray crosses a roof's slab somewhere within this cell.
    if (hi[k] > 0 && own + (d + cell / 2) * tan >= lo[k] && own + Math.max(0, d - cell / 2) * tan <= hi[k]) return false;
  }
  return true;
}

/** Marks (1) the mapped cells in direct sun for one sun position; `out` is reused between calls. A sun at or below the horizon lights nothing. */
export function litMask(m: ShadeMap, s: SunSample | null, out: Uint8Array): Uint8Array {
  const { nx, ny, near, tallest } = m;
  out.fill(0);
  if (!s || s.altitude <= 0) return out;
  if (tallest === 0) {
    for (let k = 0; k < out.length; k++) out[k] = near[k];
    return out;
  }
  const { dx, dy, tan, steps } = rayOf(m, s);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (near[k] && cellLit(m, i, j, dx, dy, tan, steps)) out[k] = 1;
    }
  return out;
}

/** Gardening sun categories by hours of direct sun. */
export const SUN_BANDS = [
  { min: 6, label: 'Full sun 6h+', color: [255, 200, 60] },
  { min: 4, label: 'Part sun 4–6h', color: [186, 214, 90] },
  { min: 2, label: 'Part shade 2–4h', color: [92, 172, 150] },
  { min: 0, label: 'Shade <2h', color: [70, 100, 160] },
] as const;

export const bandOf = (hours: number) => SUN_BANDS.find((b) => hours >= b.min)!;

/** Renders the map to a small canvas (one pixel per cell) so panning only scales a bitmap. */
/** With `lit`, cells in shadow at that moment are drawn dimmed so the shadows show. */
export function shadeImage(m: ShadeMap, lit?: Uint8Array): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = m.nx;
  c.height = m.ny;
  const g = c.getContext('2d')!;
  const img = g.createImageData(m.nx, m.ny);
  for (let k = 0; k < m.hours.length; k++) {
    if (m.hours[k] < 0) continue;
    const [r, gg, b] = bandOf(m.hours[k]).color;
    img.data.set(lit && !lit[k] ? [r * 0.35, gg * 0.35, b * 0.5, 255] : [r, gg, b, 255], k * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function hoursAt(m: ShadeMap, x: number, y: number): number | null {
  const i = Math.floor((x - m.x0) / m.cell);
  const j = Math.floor((y - m.y0) / m.cell);
  if (i < 0 || j < 0 || i >= m.nx || j >= m.ny) return null;
  const h = m.hours[j * m.nx + i];
  return h < 0 ? null : h;
}

/** Heat-map ramp (cool to hot) for `t` in 0..1. */
export const HEAT_STOPS: [number, number, number][] = [
  [38, 40, 120],
  [110, 50, 150],
  [200, 70, 110],
  [245, 140, 50],
  [255, 225, 80],
];
export function heatColor(t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t)) * (HEAT_STOPS.length - 1);
  const i = Math.min(HEAT_STOPS.length - 2, Math.floor(x));
  const f = x - i;
  const a = HEAT_STOPS[i];
  const b = HEAT_STOPS[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** The most direct-sun hours any mapped cell gets (the top of the heat scale). */
export const maxHours = (m: ShadeMap): number => m.hours.reduce((a, b) => (b > a ? b : a), 0);

/** Static heat map of the day's direct sun, scaled from none to the sunniest spot on the plan. */
export function heatImage(m: ShadeMap): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = m.nx;
  c.height = m.ny;
  const g = c.getContext('2d')!;
  const img = g.createImageData(m.nx, m.ny);
  const top = maxHours(m) || 1;
  for (let k = 0; k < m.hours.length; k++) {
    if (m.hours[k] < 0) continue;
    img.data.set([...heatColor(m.hours[k] / top), 255], k * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Average daily direct-sun hours at a point for each month (Jan..Dec), using the 15th of each month; null if the point isn't mapped. */
export function monthlySun(m: ShadeMap, x: number, y: number, cfg: SunSettings, north: number): number[] | null {
  const i = Math.floor((x - m.x0) / m.cell);
  const j = Math.floor((y - m.y0) / m.cell);
  if (i < 0 || j < 0 || i >= m.nx || j >= m.ny || !m.near[j * m.nx + i]) return null;
  const year = cfg.date.slice(0, 4);
  return Array.from({ length: 12 }, (_, mo) => {
    const samples = sunSamples({ ...cfg, date: `${year}-${String(mo + 1).padStart(2, '0')}-15` }, north);
    let lit = 0;
    for (const s of samples) {
      if (m.tallest === 0) lit++;
      else {
        const r = rayOf(m, s);
        if (cellLit(m, i, j, r.dx, r.dy, r.tan, r.steps)) lit++;
      }
    }
    return (lit * 10) / 60;
  });
}

/** The most direct sun a spot could get on any month's 15th (no obstructions): the one shared top of every monthly bar chart. */
export function monthlyTop(cfg: SunSettings, north: number): number {
  const year = cfg.date.slice(0, 4);
  let best = 0;
  for (let mo = 1; mo <= 12; mo++) best = Math.max(best, sunSamples({ ...cfg, date: `${year}-${String(mo).padStart(2, '0')}-15` }, north).length);
  return Math.max(1, (best * 10) / 60);
}

/** Position 0..1 of `hours` on the shared monthly scale; drives both bar height and heat color. */
export const monthlyFraction = (hours: number, top: number): number => Math.min(1, Math.max(0, hours / top));

/** Blocky overlay of where a plant's sun range is met: solid inside it, lighter within an hour of it. */
export function fitImage(m: ShadeMap, range: [number, number]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = m.nx;
  c.height = m.ny;
  const g = c.getContext('2d')!;
  const img = g.createImageData(m.nx, m.ny);
  for (let k = 0; k < m.hours.length; k++) {
    const h = m.hours[k];
    if (h < 0) continue;
    if (h >= range[0] && h <= range[1]) img.data.set([46, 160, 90, 255], k * 4);
    else if (h >= range[0] - 1 && h <= range[1] + 1) img.data.set([170, 215, 150, 160], k * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}
