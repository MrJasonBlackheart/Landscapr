import { UNITS, type LineObject, type Pt, type Unit } from './plan';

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
