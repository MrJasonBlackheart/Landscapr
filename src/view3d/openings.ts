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
