export interface Cut {
  t: number;
  w: number;
  sill: number;
  height: number;
}

export interface Piece {
  t0: number;
  t1: number;
  y0: number;
  y1: number;
}

/** Splits a wall of the given length and height into solid boxes around its openings (no CSG needed). */
export function wallPieces(len: number, H: number, cuts: Cut[]): Piece[] {
  const out: Piece[] = [];
  const add = (t0: number, t1: number, y0: number, y1: number) => {
    if (t1 - t0 > 1e-3 && y1 - y0 > 1e-3) out.push({ t0, t1, y0, y1 });
  };
  let at = 0;
  for (const c of [...cuts].sort((a, b) => a.t - b.t)) {
    const w = Math.min(c.w, len);
    const t0 = Math.max(at, Math.min(Math.max(c.t, w / 2), len - w / 2) - w / 2);
    const t1 = Math.min(len, t0 + w);
    const sill = Math.min(Math.max(c.sill, 0), H);
    const head = Math.min(sill + c.height, H);
    add(at, t0, 0, H);
    add(t0, t1, 0, sill);
    add(t0, t1, head, H);
    at = Math.max(at, t1);
  }
  add(at, len, 0, H);
  return out;
}

const DEFAULTS = { door: { w: 0.91, height: 2.03, sill: 0 }, window: { w: 1.2, height: 1.2, sill: 0.9 }, gate: { w: 1, height: 1.2, sill: 0 } };
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** The one size an opening is cut and filled at, clamped to the wall and with missing or invalid values defaulted. */
export function openingSize(o: { kind: keyof typeof DEFAULTS; w: number; height: number; sill: number }, len: number, H: number) {
  const d = DEFAULTS[o.kind] ?? DEFAULTS.gate;
  const w = Math.min(Math.max(num(o.w, d.w), 0.05), len);
  const sill = Math.min(Math.max(num(o.sill, d.sill), 0), H);
  const height = Math.max(Math.min(Math.max(num(o.height, d.height), 0.05), H - sill), 0);
  return { w, sill, height };
}
