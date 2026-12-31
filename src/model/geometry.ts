import { UNITS, boundsOf, type Background, type LineObject, type OpeningObject, type PlanObject, type Preset, type Pt, type ShapeObject, type Unit } from './plan';

export const snap = (v: number, step: number): number => Math.round(v / step) * step;
export const snapPt = (p: Pt, step: number): Pt => ({ x: snap(p.x, step), y: snap(p.y, step) });
export const samePt = (a: Pt, b: Pt, eps = 1e-9): boolean =>
  Math.abs(a.x - b.x) < eps && Math.abs(a.y - b.y) < eps;
export const dist = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);

/** Distance from p to segment ab. */
export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** True if segment ab touches the axis-aligned rect spanned by corners p and q (Liang-Barsky). */
export function segmentTouchesRect(a: Pt, b: Pt, p: Pt, q: Pt): boolean {
  const x0 = Math.min(p.x, q.x);
  const x1 = Math.max(p.x, q.x);
  const y0 = Math.min(p.y, q.y);
  const y1 = Math.max(p.y, q.y);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  for (const [pk, qk] of [
    [-dx, a.x - x0],
    [dx, x1 - a.x],
    [-dy, a.y - y0],
    [dy, y1 - a.y],
  ]) {
    if (pk === 0) {
      if (qk < 0) return false;
    } else {
      const r = qk / pk;
      if (pk < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return false;
    }
  }
  return true;
}

const trim = (n: number): string => String(parseFloat(n.toFixed(2)));

export const formatLength = (meters: number, unit: Unit): string =>
  `${trim(meters / UNITS[unit].meters)} ${unit}`;

export const formatArea = (sqMeters: number, unit: Unit): string =>
  `${trim(sqMeters / UNITS[unit].meters ** 2)} ${unit}²`;

export interface ClosedShape {
  points: Pt[];
  /** Square meters. */
  area: number;
  centroid: Pt;
}

/**
 * Chains whose segments run end-to-start and return to the start (3+ segments)
 * are shapes. Derived from the lines, so deleting/moving a segment removes it.
 */
export function closedShapes(lines: LineObject[]): ClosedShape[] {
  const chains = new Map<string, LineObject[]>();
  for (const l of lines) chains.set(l.chain, [...(chains.get(l.chain) ?? []), l]);
  const shapes: ClosedShape[] = [];
  for (const segs of chains.values()) {
    const n = segs.length;
    if (n < 3 || !segs.every((s, i) => samePt(s.b, segs[(i + 1) % n].a))) continue;
    const points = segs.map((s) => s.a);
    let twice = 0;
    let cx = 0;
    let cy = 0;
    points.forEach((p, i) => {
      const q = points[(i + 1) % n];
      twice += p.x * q.y - q.x * p.y;
      cx += p.x;
      cy += p.y;
    });
    shapes.push({ points, area: Math.abs(twice) / 2, centroid: { x: cx / n, y: cy / n } });
  }
  return shapes;
}

/** Move every endpoint at `from` to `to`; returns null if any affected line is locked. */
export function moveVertex(lines: LineObject[], from: Pt, to: Pt): LineObject[] | null {
  const touches = (l: LineObject) => samePt(l.a, from) || samePt(l.b, from);
  if (lines.some((l) => touches(l) && l.locked)) return null;
  return lines.map((l) =>
    touches(l)
      ? { ...l, a: samePt(l.a, from) ? to : l.a, b: samePt(l.b, from) ? to : l.b }
      : l,
  );
}

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

const rad = (s: ShapeObject) => ((s.rot ?? 0) * Math.PI) / 180;
const centerOf = (s: ShapeObject): Pt => ({ x: s.x + s.w / 2, y: s.y + s.h / 2 });

/** Rotate p about c by `a` radians (clockwise on the plan, since y points down). */
export function rotateAbout(p: Pt, c: Pt, a: number): Pt {
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
}

export function handlePos(s: ShapeObject, h: Handle): Pt {
  const x = h.includes('w') ? s.x : h.includes('e') ? s.x + s.w : s.x + s.w / 2;
  const y = h.includes('n') ? s.y : h.includes('s') ? s.y + s.h : s.y + s.h / 2;
  return rotateAbout({ x, y }, centerOf(s), rad(s));
}

/** Screen pixels between the top edge and the rotate handle. */
export const ROTATE_GAP_PX = 26;

/** Where the rotate handle sits: `gap` meters beyond the middle of the top edge. */
export function rotateHandlePos(s: ShapeObject, gap: number): Pt {
  return rotateAbout({ x: s.x + s.w / 2, y: s.y - gap }, centerOf(s), rad(s));
}

/** Angle in degrees (0-360, clockwise from "up") of the rotate handle when dragged to `to`. */
export function angleToward(s: ShapeObject, to: Pt): number {
  const c = centerOf(s);
  const deg = (Math.atan2(to.x - c.x, c.y - to.y) * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}

export function pointInShape(p: Pt, s: ShapeObject): boolean {
  if (s.rot) p = rotateAbout(p, centerOf(s), -rad(s));
  if (s.kind === 'rect') return p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h;
  const rx = s.w / 2;
  const ry = s.h / 2;
  return ((p.x - s.x - rx) / rx) ** 2 + ((p.y - s.y - ry) / ry) ** 2 <= 1;
}

export function shapeTouchesRect(s: ShapeObject, p: Pt, q: Pt): boolean {
  const b = boundsOf(s);
  return b.x0 <= Math.max(p.x, q.x) && b.x1 >= Math.min(p.x, q.x) && b.y0 <= Math.max(p.y, q.y) && b.y1 >= Math.min(p.y, q.y);
}

/** Drag `handle` to the (snapped) point `to`; the opposite edges stay put and the box keeps at least one `step`. */
/** Smallest shape side in meters (1 mm): sizes follow the grid step the pointer snaps to, not a minimum square. */
export const MIN_SIZE = 0.001;

export function resizeShape(s: ShapeObject, handle: Handle, to: Pt, step: number): ShapeObject {
  if (s.rot) {
    const c = centerOf(s);
    const local = resizeShape({ ...s, rot: 0 }, handle, rotateAbout(to, c, -rad(s)), step);
    const moved = rotateAbout(centerOf(local), c, rad(s));
    return { ...local, rot: s.rot, x: moved.x - local.w / 2, y: moved.y - local.h / 2 };
  }
  let x0 = s.x;
  let y0 = s.y;
  let x1 = s.x + s.w;
  let y1 = s.y + s.h;
  if (handle.includes('w')) x0 = Math.min(to.x, x1 - MIN_SIZE);
  if (handle.includes('e')) x1 = Math.max(to.x, x0 + MIN_SIZE);
  if (handle.includes('n')) y0 = Math.min(to.y, y1 - MIN_SIZE);
  if (handle.includes('s')) y1 = Math.max(to.y, y0 + MIN_SIZE);
  return { ...s, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function translate(o: PlanObject, dx: number, dy: number): PlanObject {
  if (o.type === 'opening') return o;
  return o.type === 'line'
    ? { ...o, a: { x: o.a.x + dx, y: o.a.y + dy }, b: { x: o.b.x + dx, y: o.b.y + dy } }
    : { ...o, x: o.x + dx, y: o.y + dy };
}

/** Preset size rounded to the grid, never smaller than one square. */
export const fitToGrid = (meters: number, step: number): number => Math.max(step, snap(meters, step));

/** Rescale the photo so the distance p0..p1 (on screen/world) equals `real` meters, keeping p0 fixed. */
export function calibrateBackground(bg: Background, p0: Pt, p1: Pt, real: number): Background {
  const k = real / dist(p0, p1);
  return { ...bg, width: bg.width * k, x: p0.x + (bg.x - p0.x) * k, y: p0.y + (bg.y - p0.y) * k };
}

/** A new shape for `preset`, centered on `at`, with its box snapped to the grid. */
export function placeShape(preset: Preset, at: Pt, step: number, id: string): ShapeObject {
  const w = fitToGrid(preset.w * UNITS.ft.meters, step);
  const h = fitToGrid(preset.h * UNITS.ft.meters, step);
  return {
    id,
    type: 'shape',
    kind: preset.kind,
    x: snap(at.x - w / 2, step),
    y: snap(at.y - h / 2, step),
    w,
    h,
    label: preset.named ? preset.label : '',
    surface: preset.surface,
    height: preset.height * UNITS.ft.meters,
    locked: false,
  };
}

/** The host edge an opening sits on: start/end points and the outward-facing unit normal. */
export interface HostEdge {
  a: Pt;
  b: Pt;
  dir: Pt;
  n: Pt;
  len: number;
}

const edgeOf = (a: Pt, b: Pt): HostEdge => {
  const len = dist(a, b) || 1e-9;
  const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  return { a, b, dir, n: { x: dir.y, y: -dir.x }, len };
};

/** Edge `e` (0 top, 1 right, 2 bottom, 3 left, clockwise on the plan) of a rectangle, with its rotation applied. */
export function shapeEdge(s: ShapeObject, e: number): HostEdge {
  const corners = [handlePos(s, 'nw'), handlePos(s, 'ne'), handlePos(s, 'se'), handlePos(s, 'sw')];
  return edgeOf(corners[e % 4], corners[(e + 1) % 4]);
}

export const isHostShape = (o: PlanObject): o is ShapeObject => o.type === 'shape' && o.kind === 'rect';

export function hostEdge(o: OpeningObject, objects: PlanObject[]): HostEdge | null {
  const h = objects.find((x) => x.id === o.host);
  if (!h) return null;
  if (h.type === 'line') return edgeOf(h.a, h.b);
  return isHostShape(h) ? shapeEdge(h, o.edge) : null;
}

/** An opening's placed geometry: its two jamb points and center, with `t` kept inside the host. */
export function openingFrame(o: OpeningObject, objects: PlanObject[]) {
  const e = hostEdge(o, objects);
  if (!e) return null;
  const w = Math.min(o.w, e.len);
  const t = Math.min(Math.max(o.t, w / 2), e.len - w / 2);
  const at = (d: number): Pt => ({ x: e.a.x + e.dir.x * d, y: e.a.y + e.dir.y * d });
  return { ...e, t, w, p0: at(t - w / 2), p1: at(t + w / 2), c: at(t) };
}

/** Nearest host edge to p within tol: where an opening would be placed, sliding along it at position t. */
export function nearestHost(p: Pt, objects: PlanObject[], tol: number): { host: string; edge: number; t: number } | null {
  let best: { host: string; edge: number; t: number } | null = null;
  let bestD = tol;
  const test = (id: string, edge: number, e: HostEdge) => {
    const d = distToSegment(p, e.a, e.b);
    if (d > bestD) return;
    bestD = d;
    best = { host: id, edge, t: Math.min(Math.max((p.x - e.a.x) * e.dir.x + (p.y - e.a.y) * e.dir.y, 0), e.len) };
  };
  for (const o of objects) {
    if (o.type === 'line') test(o.id, 0, edgeOf(o.a, o.b));
    else if (isHostShape(o) && o.surface !== 'water') for (let i = 0; i < 4; i++) test(o.id, i, shapeEdge(o, i));
  }
  return best;
}

/** Position along a specific host edge for the pointer p (used when sliding an opening). */
export function slideT(o: OpeningObject, objects: PlanObject[], p: Pt): number | null {
  const e = hostEdge(o, objects);
  return e ? Math.min(Math.max((p.x - e.a.x) * e.dir.x + (p.y - e.a.y) * e.dir.y, 0), e.len) : null;
}
